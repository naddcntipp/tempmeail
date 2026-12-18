import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

// Secret key melewati RLS: file ini hanya boleh diimpor kode server.
export function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Supabase belum dikonfigurasi");
  return (client ??= createClient(url, secret, { auth: { persistSession: false } }));
}

export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export async function settings() {
  const rows = must(await db().from("system_settings").select("key,value")) ?? [];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const num = (k: string, d: number) => (typeof map[k] === "number" ? (map[k] as number) : d);
  return {
    ttlMinutes: num("mailbox_ttl_minutes", 60),
    maxLifetimeMinutes: num("mailbox_max_lifetime_minutes", 1440),
    allowExtend: map.allow_extend === true,
    maxEmails: num("max_emails_per_mailbox", 100),
    createPerHour: num("create_limit_per_hour", 20),
    attachmentsEnabled: map.attachments_enabled === true,
    maxAttachmentBytes: num("max_attachment_bytes", 2097152),
    maintenance: map.maintenance_mode === true,
  };
}
