import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

// Tiruan minimal skema bawaan Supabase.
const stubs = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
  grant usage on schema auth to authenticated;
  create schema storage; create table storage.buckets (id text primary key, name text, public boolean);
`;
const db = new PGlite();

beforeAll(async () => {
  await db.exec(stubs);
  for (const f of ["0001_init", "0002_admin", "0003_unlimited", "0004_rename", "0005_reclaim", "0006_public_stats", "0007_folders"]) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, "utf8"));
  await db.exec(`insert into domains (name,status,is_active,is_default) values ('mail.example.com','verified',true,true)`);
});

const count = async (t: string) => (await db.query<{ n: number }>(`select count(*)::int n from ${t}`)).rows[0].n;
const box = (local: string, expires: string) => db.query<{ id: string }>(
  `insert into temporary_mailboxes (domain_id,local_part,expires_at) select id,$1,now()+$2::interval from domains returning id`, [local, expires]);

describe("migration", () => {
  it("menolak domain aktif yang belum terverifikasi", async () => {
    await expect(db.exec(`insert into domains (name,is_active) values ('x.example.com',true)`)).rejects.toThrow();
  });

  it("menolak alamat ganda", async () => {
    await box("alice", "1 hour");
    await expect(box("alice", "1 hour")).rejects.toThrow();
  });

  it("membatasi rate", async () => {
    const hit = async () => (await db.query<{ ok: boolean }>(`select hit_rate_limit('k',2,3600) ok`)).rows[0].ok;
    expect([await hit(), await hit(), await hit()]).toEqual([true, true, false]);
  });

  it("purge menghapus email kedaluwarsa, mengantre file, dan menahan alamatnya", async () => {
    const id = (await box("expired", "-1 hour")).rows[0].id;
    const mail = (await db.query<{ id: string }>(
      `insert into received_emails (mailbox_id,dedupe_key,sender_address,size_bytes) values ($1,'d','a@b.co',1) returning id`, [id])).rows[0].id;
    await db.query(`insert into email_attachments (email_id,filename,content_type,size_bytes,storage_path) values ($1,'f','t',1,'p/1')`, [mail]);
    await db.exec(`select purge_expired()`);
    expect(await count("received_emails")).toBe(0);
    expect(await count("storage_deletions")).toBe(1);
    await expect(box("expired", "1 hour")).rejects.toThrow();
  });

  it("admin_stats menghitung dari email_events", async () => {
    await db.exec(`insert into email_events (type) values ('mailbox_created'),('email_received'),('email_received')`);
    const s = (await db.query<{ s: Record<string, number> }>(`select admin_stats() s`)).rows[0].s;
    expect([s.mailboxes_created, s.emails_received, s.domains]).toEqual([1, 2, 1]);
  });

  it("mailbox tanpa batas waktu dan retensi 0 tidak ikut dihapus", async () => {
    const id = (await db.query<{ id: string }>(
      `insert into temporary_mailboxes (domain_id,local_part,expires_at) select id,'forever',null from domains returning id`)).rows[0].id;
    await db.query(`insert into received_emails (mailbox_id,dedupe_key,sender_address,size_bytes,received_at) values ($1,'old','a@b.co',1,now() - interval '400 days')`, [id]);
    await db.exec(`select purge_expired()`);
    expect(await count("received_emails")).toBe(1);
    expect(await count("temporary_mailboxes")).toBeGreaterThan(0);
  });

  it("ganti alamat menjaga email, menahan alamat lama, dan menolak alamat terpakai", async () => {
    const id = (await box("oldname", "1 hour")).rows[0].id;
    await db.query(`insert into received_emails (mailbox_id,dedupe_key,sender_address,size_bytes) values ($1,'r1','a@b.co',1)`, [id]);
    const dom = (await db.query<{ id: string }>(`select id from domains limit 1`)).rows[0].id;
    await db.query(`select rename_mailbox($1,'newname',$2)`, [id, dom]);
    const row = (await db.query<{ local_part: string }>(`select local_part from temporary_mailboxes where id=$1`, [id])).rows[0];
    expect(row.local_part).toBe("newname");
    expect((await db.query(`select 1 from received_emails where mailbox_id=$1`, [id])).rows.length).toBe(1);
    await expect(box("oldname", "1 hour")).rejects.toThrow();
    await expect(db.query(`select rename_mailbox($1,'alice',$2)`, [id, dom])).rejects.toThrow();
  });

  it("pemilik bisa kembali ke alamat lamanya, orang lain tidak", async () => {
    const dom = (await db.query<{ id: string }>(`select id from domains limit 1`)).rows[0].id;
    const a = (await box("rec-a", "1 hour")).rows[0].id;
    const b = (await box("rec-b", "1 hour")).rows[0].id;
    await db.query(`insert into received_emails (mailbox_id,dedupe_key,sender_address,size_bytes) values ($1,'rec1','a@b.co',1)`, [a]);
    await db.query(`select rename_mailbox($1,'rec-a2',$2)`, [a, dom]);
    await expect(db.query(`select rename_mailbox($1,'rec-a',$2)`, [b, dom])).rejects.toThrow();
    await db.query(`select rename_mailbox($1,'rec-a',$2)`, [a, dom]);
    expect((await db.query<{ local_part: string }>(`select local_part from temporary_mailboxes where id=$1`, [a])).rows[0].local_part).toBe("rec-a");
    expect((await db.query(`select 1 from received_emails where mailbox_id=$1 and dedupe_key='rec1'`, [a])).rows.length).toBe(1);
  });

  it("public_stats hanya angka agregat, inbox tanpa batas dihitung aktif, anon ditolak", async () => {
    const s = (await db.query<{ s: Record<string, unknown> }>(`select public_stats() s`)).rows[0].s;
    expect(Object.keys(s).sort()).toEqual(["active_mailboxes", "daily", "domains", "emails_24h", "emails_received", "mailboxes_24h", "mailboxes_created", "daily"].sort().filter((k, i, a) => a.indexOf(k) === i));
    expect(Number(s.active_mailboxes)).toBeGreaterThan(0);
    await db.exec(`set role anon`);
    await expect(db.query(`select public_stats()`)).rejects.toThrow();
    await db.exec(`reset role`);
  });

  it("kolom folder: bintang dan spam default false, bisa diubah", async () => {
    const id = (await box("folder-test", "1 hour")).rows[0].id;
    await db.query(`insert into received_emails (mailbox_id,dedupe_key,sender_address,size_bytes) values ($1,'f1','a@b.co',1)`, [id]);
    const r = (await db.query<{ starred: boolean; is_spam: boolean }>(`select starred,is_spam from received_emails where dedupe_key='f1'`)).rows[0];
    expect([r.starred, r.is_spam]).toEqual([false, false]);
    await db.exec(`update received_emails set is_spam = true, spam_reason = 'x', starred = true where dedupe_key='f1'`);
    expect((await db.query(`select 1 from received_emails where dedupe_key='f1' and is_spam and starred`)).rows.length).toBe(1);
  });

  it("RLS: anon ditolak, user hanya melihat profilnya", async () => {
    const a = "11111111-1111-1111-1111-111111111111";
    await db.exec(`insert into auth.users values ('${a}'), ('22222222-2222-2222-2222-222222222222')`);
    await db.exec(`set role anon`);
    await expect(db.query(`select * from received_emails`)).rejects.toThrow();
    await expect(db.query(`select purge_expired()`)).rejects.toThrow();
    await expect(db.query(`select admin_stats()`)).rejects.toThrow();
    await db.exec(`reset role; set test.uid = '${a}'; set role authenticated`);
    expect(await count("profiles")).toBe(1);
    await expect(db.exec(`update profiles set role_id = 1`)).rejects.toThrow();
    await db.exec(`reset role`);
  });
});
