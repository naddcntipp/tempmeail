"use client";
import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const supabase = url && pub ? createClient(url, pub) : null;

type Rec = { id: string; type: string; purpose: string; host: string; expected_value: string; status: string };
type Dom = { id: string; name: string; status: string; is_active: boolean; is_default: boolean; email_providers: { kind: string } | null; domain_dns_records: Rec[] };
type Stats = { mailboxes_created: number; emails_received: number; active_mailboxes: number; domains: number; users: number; daily: { day: string; mailboxes: number; emails: number }[]; monthly: { month: string; mailboxes: number; emails: number }[]; webhook_24h: Record<string, number> };
type User = { id: string; email: string | null; role: number; suspended: boolean };
const ROLES: Record<number, string> = { 1: "Super Admin", 2: "Admin", 3: "Moderator", 4: "User" };
const TABS = ["Statistik", "Domain", "Pengaturan", "Pengguna", "Blokir", "Log"] as const;
const SETTING_LABELS: Record<string, string> = {
  mailbox_ttl_minutes: "Masa aktif email (menit, 0 = tanpa batas)", mailbox_max_lifetime_minutes: "Maks. umur total (menit)",
  email_retention_hours: "Retensi email (jam, 0 = simpan selamanya)", address_reuse_cooldown_days: "Cooldown alamat (hari)",
  max_emails_per_mailbox: "Maks. email per inbox", create_limit_per_hour: "Batas pembuatan/jam per IP",
  max_attachment_bytes: "Maks. ukuran lampiran (byte)",
  allow_extend: "Izinkan perpanjangan", attachments_enabled: "Aktifkan lampiran", maintenance_mode: "Mode maintenance",
};

export function AdminPanel() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Statistik");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!supabase) return setSignedIn(false);
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    return () => data.subscription.unsubscribe();
  }, []);

  const call = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const { data } = await supabase!.auth.getSession(); // token disegarkan otomatis
    return api<T>(`/admin${path}`, data.session?.access_token, init);
  }, []);
  const say = (e: unknown) => setMsg(e instanceof Error ? e.message : "Terjadi kesalahan");

  if (signedIn === null) return <p className="p-8 text-center text-slate-600 dark:text-slate-300">Memuat…</p>;
  if (!signedIn) return <Login onError={say} msg={msg} />;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">Admin Temp<span className="text-sky-600">Mail</span></h1>
        <button className="btn" onClick={() => supabase!.auth.signOut()}>Keluar</button>
      </header>
      <nav className="mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((t) => <button key={t} className={`btn ${t === tab ? "btn-primary" : ""}`} onClick={() => { setTab(t); setMsg(""); }}>{t}</button>)}
      </nav>
      {msg && <p role="alert" className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{msg}</p>}
      {tab === "Statistik" && <StatsTab call={call} say={say} />}
      {tab === "Domain" && <DomainsTab call={call} say={say} />}
      {tab === "Pengaturan" && <SettingsTab call={call} say={say} setMsg={setMsg} />}
      {tab === "Pengguna" && <UsersTab call={call} say={say} />}
      {tab === "Blokir" && <BlockedTab call={call} say={say} />}
      {tab === "Log" && <LogsTab call={call} say={say} />}
    </div>
  );
}

type Tab = { call: <T>(path: string, init?: RequestInit) => Promise<T>; say: (e: unknown) => void };
const post = (body: unknown, method = "POST"): RequestInit => ({ method, body: JSON.stringify(body) });

function Login({ onError, msg }: { onError: (e: unknown) => void; msg: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form className="card mx-auto mt-24 max-w-sm space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const { error } = (await supabase?.auth.signInWithPassword({ email, password })) ?? { error: new Error("Supabase belum dikonfigurasi") };
      if (error) onError(error);
    }}>
      <h1 className="text-lg font-bold">Login admin</h1>
      <input className="field w-full" type="email" placeholder="Email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="field w-full" type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {msg && <p className="text-sm text-rose-500">{msg}</p>}
      <button className="btn btn-primary w-full">Masuk</button>
    </form>
  );
}

function StatsTab({ call, say }: Tab) {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { call<Stats>("/stats").then(setS, say); }, [call, say]);
  if (!s) return <p className="text-slate-600 dark:text-slate-300">Memuat…</p>;
  const cards: [string, number][] = [["Email dibuat", s.mailboxes_created], ["Email diterima", s.emails_received], ["Inbox aktif", s.active_mailboxes], ["Domain", s.domains], ["Pengguna", s.users]];
  const max = Math.max(1, ...s.daily.map((d) => d.emails + d.mailboxes));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {cards.map(([t, n]) => <div key={t} className="card"><p className="text-sm text-slate-600 dark:text-slate-300">{t}</p><p className="text-2xl font-bold">{n}</p></div>)}
      </div>
      <div className="card">
        <h2 className="mb-3 font-semibold">Aktivitas 14 hari <span className="text-xs font-normal text-slate-600 dark:text-slate-300">(biru: inbox dibuat, hijau: email diterima)</span></h2>
        {s.daily.length === 0 ? <p className="text-slate-600 dark:text-slate-300">Belum ada aktivitas.</p> : (
          <div className="flex h-40 items-end gap-1">
            {s.daily.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col justify-end" title={`${d.day}: ${d.mailboxes} dibuat, ${d.emails} diterima`}>
                <div className="bg-emerald-500" style={{ height: `${(d.emails / max) * 100}%` }} />
                <div className="bg-sky-500" style={{ height: `${(d.mailboxes / max) * 100}%` }} />
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card text-sm">
        <h2 className="mb-2 font-semibold">Bulanan</h2>
        {s.monthly.map((m) => <p key={m.month}>{m.month}: {m.mailboxes} inbox, {m.emails} email</p>)}
        <h2 className="mt-3 mb-1 font-semibold">Webhook 24 jam terakhir</h2>
        <p>{Object.keys(s.webhook_24h).length ? Object.entries(s.webhook_24h).map(([k, v]) => `${k}: ${v}`).join(" · ") : "Belum ada permintaan"}</p>
      </div>
    </div>
  );
}

function DomainsTab({ call, say }: Tab) {
  const [list, setList] = useState<Dom[] | null>(null);
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("cloudflare");
  const load = useCallback(() => call<Dom[]>("/domains").then(setList, say), [call, say]);
  useEffect(() => { void load(); }, [load]);
  const act = (fn: () => Promise<unknown>) => fn().then(load, say);

  return (
    <div className="space-y-4">
      <form className="card flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void act(async () => { await call("/domains", post({ name, provider })); setName(""); }); }}>
        <input className="field flex-1" placeholder="mail.contoh.com" value={name} onChange={(e) => setName(e.target.value)} required />
        <select className="field" value={provider} onChange={(e) => setProvider(e.target.value)}><option value="cloudflare">Cloudflare</option><option value="mailgun">Mailgun</option></select>
        <button className="btn btn-primary">Tambah domain</button>
      </form>
      {list?.length === 0 && <p className="text-slate-600 dark:text-slate-300">Belum ada domain.</p>}
      {list?.map((d) => (
        <div key={d.id} className="card space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="mr-auto">{d.name}</strong>
            <span className="text-xs text-slate-600 dark:text-slate-300">{d.email_providers?.kind} · {d.status}{d.is_default && " · default"}</span>
            <button className="btn" onClick={() => act(async () => {
              const r = await call<{ verified: boolean }>(`/domains/${d.id}/verify`, { method: "POST" });
              if (!r.verified) say(new Error("Belum lolos: pastikan record ownership dan MX sudah terpasang, lalu tunggu propagasi DNS."));
            })}>Cek DNS</button>
            <button className="btn" onClick={() => act(() => call(`/domains/${d.id}`, post({ isActive: !d.is_active }, "PATCH")))}>{d.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
            {d.is_active && !d.is_default && <button className="btn" onClick={() => act(() => call(`/domains/${d.id}`, post({ isDefault: true }, "PATCH")))}>Jadikan default</button>}
            <button className="btn" onClick={() => confirm(`Hapus ${d.name} beserta semua inbox-nya?`) && act(() => call(`/domains/${d.id}`, { method: "DELETE" }))}>Hapus</button>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs">
            <thead><tr><th>Tipe</th><th>Host</th><th>Nilai</th><th>Status</th></tr></thead>
            <tbody>{d.domain_dns_records.map((r) => (
              <tr key={r.id} className="border-t border-white/30 align-top dark:border-white/10">
                <td className="py-1 pr-2">{r.type}</td><td className="pr-2 break-all">{r.host}</td><td className="pr-2 break-all">{r.expected_value}</td>
                <td className={r.status === "ok" ? "text-emerald-600" : r.status === "unchecked" ? "text-slate-400" : "text-rose-500"}>{r.status}</td>
              </tr>))}</tbody>
          </table></div>
        </div>
      ))}
    </div>
  );
}

function SettingsTab({ call, say, setMsg }: Tab & { setMsg: (s: string) => void }) {
  const [v, setV] = useState<Record<string, number | boolean> | null>(null);
  useEffect(() => { call<Record<string, number | boolean>>("/settings").then(setV, say); }, [call, say]);
  if (!v) return <p className="text-slate-600 dark:text-slate-300">Memuat…</p>;
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); call("/settings", post(v, "PUT")).then(() => setMsg("Pengaturan disimpan"), say); }}>
      {Object.entries(SETTING_LABELS).map(([k, label]) => typeof v[k] === "boolean" ? (
        <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v[k] as boolean} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />{label}</label>
      ) : (
        <label key={k} className="flex items-center justify-between gap-3 text-sm">{label}
          <input className="field w-32" type="number" value={v[k] as number} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></label>
      ))}
      <button className="btn btn-primary">Simpan</button>
    </form>
  );
}

function UsersTab({ call, say }: Tab) {
  const [list, setList] = useState<User[] | null>(null);
  const load = useCallback(() => call<User[]>("/users").then(setList, say), [call, say]);
  useEffect(() => { void load(); }, [load]);
  const patch = (id: string, change: object) => call("/users", post({ id, ...change }, "PATCH")).then(load, say);
  return (
    <div className="card divide-y divide-white/30 dark:divide-white/10">
      {list?.map((u) => (
        <div key={u.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
          <span className="mr-auto break-all">{u.email ?? u.id}{u.suspended && " (ditangguhkan)"}</span>
          <select className="field" value={u.role} onChange={(e) => patch(u.id, { role: Number(e.target.value) })}>
            {Object.entries(ROLES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
          <button className="btn" onClick={() => patch(u.id, { suspended: !u.suspended })}>{u.suspended ? "Pulihkan" : "Tangguhkan"}</button>
        </div>
      )) ?? <p className="text-slate-600 dark:text-slate-300">Memuat…</p>}
    </div>
  );
}

function BlockedTab({ call, say }: Tab) {
  const [list, setList] = useState<{ pattern: string }[] | null>(null);
  const [p, setP] = useState("");
  const load = useCallback(() => call<{ pattern: string }[]>("/blocked").then(setList, say), [call, say]);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="space-y-3">
      <form className="card flex gap-2" onSubmit={(e) => { e.preventDefault(); call("/blocked", post({ pattern: p })).then(() => { setP(""); return load(); }, say); }}>
        <input className="field flex-1" placeholder="spam@contoh.com atau contoh.com" value={p} onChange={(e) => setP(e.target.value)} required />
        <button className="btn btn-primary">Blokir</button>
      </form>
      <div className="card divide-y divide-white/30 dark:divide-white/10">
        {list?.length === 0 && <p className="text-slate-600 dark:text-slate-300">Belum ada yang diblokir.</p>}
        {list?.map((b) => (
          <div key={b.pattern} className="flex items-center justify-between py-2 text-sm"><span className="break-all">{b.pattern}</span>
            <button className="btn" onClick={() => call("/blocked", post({ pattern: b.pattern }, "DELETE")).then(load, say)}>Lepas</button></div>
        ))}
      </div>
    </div>
  );
}

function LogsTab({ call, say }: Tab) {
  const [d, setD] = useState<{ admin: { id: number; action: string; target: string | null; created_at: string }[]; webhook: { id: number; provider: string; outcome: string; detail: string | null; created_at: string }[] } | null>(null);
  useEffect(() => { call<NonNullable<typeof d>>("/logs").then(setD, say); }, [call, say]);
  if (!d) return <p className="text-slate-600 dark:text-slate-300">Memuat…</p>;
  const t = (s: string) => new Date(s).toLocaleString("id-ID");
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="card text-xs"><h2 className="mb-2 text-sm font-semibold">Aktivitas admin</h2>
        {d.admin.map((l) => <p key={l.id} className="break-all">{t(l.created_at)} · {l.action} {l.target}</p>)}</div>
      <div className="card text-xs"><h2 className="mb-2 text-sm font-semibold">Webhook</h2>
        {d.webhook.map((l) => <p key={l.id} className="break-all">{t(l.created_at)} · {l.provider} {l.outcome} {l.detail}</p>)}</div>
    </div>
  );
}
