import { promises as dns } from "node:dns";
import { isVerified, judge } from "@/lib/dns-records";
import { ApiError, ok, route, uuid } from "@/lib/server/api";
import { audit, requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

type Ctx = { params: Promise<{ id: string }> };

// NXDOMAIN/NODATA berarti "tidak ada"; error jaringan dilempar agar tidak salah dianggap hilang.
async function lookup<T>(p: Promise<T[]>): Promise<T[]> {
  try { return await p; } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "ENOTFOUND" || code === "ENODATA") return [];
    throw new ApiError(502, "DNS_ERROR", "Gagal menghubungi DNS, coba lagi");
  }
}

export const POST = route<Ctx>(async (req, { params }) => {
  const staff = await requireStaff(req, ROLE.admin);
  const id = uuid((await params).id);
  const d = must(await db().from("domains").select("name").eq("id", id).maybeSingle());
  if (!d) throw new ApiError(404, "NOT_FOUND", "Domain tidak ditemukan");
  const records = must(await db().from("domain_dns_records").select("id,type,purpose,host,expected_value").eq("domain_id", id)) ?? [];

  const cache = new Map<string, Promise<string[]>>();
  const found = (type: string, host: string) => {
    const k = `${type}:${host}`;
    if (!cache.has(k)) cache.set(k, type === "MX"
      ? lookup(dns.resolveMx(host)).then((r) => r.map((m) => m.exchange))
      : lookup(dns.resolveTxt(host)).then((r) => r.map((chunks) => chunks.join(""))));
    return cache.get(k)!;
  };

  const checked = await Promise.all(records.map(async (r) => ({
    ...r, status: judge(r.expected_value, await found(r.type, r.host)),
  })));
  const now = new Date().toISOString();
  for (const r of checked) must(await db().from("domain_dns_records").update({ status: r.status, checked_at: now }).eq("id", r.id));

  const verified = isVerified(checked);
  must(await db().from("domains").update(verified
    ? { status: "verified", verified_at: now }
    : { status: "failed", verified_at: null, is_active: false, is_default: false }).eq("id", id));
  await audit(staff, "domain.verify", d.name, { verified });
  return ok({ verified, records: checked.map(({ id: rid, purpose, status }) => ({ id: rid, purpose, status })) });
});
