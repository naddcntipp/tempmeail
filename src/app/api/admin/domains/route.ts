import { z } from "zod";
import { expectedRecords } from "@/lib/dns-records";
import { ApiError, ok, route } from "@/lib/server/api";
import { audit, body, requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await requireStaff(req, ROLE.admin);
  const domains = must(await db().from("domains")
    .select("id,name,parent_id,status,is_active,is_default,verified_at,email_providers(kind),domain_dns_records(id,type,purpose,host,expected_value,status,checked_at)")
    .order("name")) ?? [];
  return ok(domains);
});

const Create = z.object({
  name: z.string().trim().toLowerCase().regex(/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/),
  provider: z.enum(["cloudflare", "mailgun"]),
});

export const POST = route(async (req) => {
  const staff = await requireStaff(req, ROLE.admin);
  const { name, provider } = await body(req, Create);
  const prov = must(await db().from("email_providers").select("id").eq("kind", provider).eq("is_enabled", true).maybeSingle());
  if (!prov) throw new ApiError(400, "NO_PROVIDER", "Provider tidak aktif");

  // Subdomain: jika domain induk sudah terdaftar, simpan relasinya.
  const labels = name.split(".");
  const suffixes = labels.slice(1, -1).map((_, i) => labels.slice(i + 1).join("."));
  const parents = suffixes.length ? must(await db().from("domains").select("id,name").in("name", suffixes)) ?? [] : [];
  const parentId = parents.sort((a, b) => b.name.length - a.name.length)[0]?.id ?? null;

  const ins = await db().from("domains").insert({ name, provider_id: prov.id, parent_id: parentId }).select("id,verification_token").single();
  if (ins.error?.code === "23505") throw new ApiError(409, "EXISTS", "Domain sudah terdaftar");
  const d = must(ins)!;
  must(await db().from("domain_dns_records").insert(expectedRecords(name, d.verification_token, provider).map((r) => ({ ...r, domain_id: d.id }))));
  await audit(staff, "domain.create", name, { provider });
  return ok({ id: d.id }, 201);
});
