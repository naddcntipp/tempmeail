import { z } from "zod";
import { isAllowedLocalPart, randomLocalPart } from "@/lib/address";
import { newToken, sha256 } from "@/lib/crypto";
import { ApiError, ok, presentMailbox, rateLimit, route, type Mailbox } from "@/lib/server/api";
import { db, must, settings } from "@/lib/server/db";

const Body = z.object({ localPart: z.string().trim().toLowerCase().max(32).optional(), domainId: z.uuid().optional() });

export const POST = route(async (req) => {
  const cfg = await settings();
  if (cfg.maintenance) throw new ApiError(503, "MAINTENANCE", "Sedang maintenance");
  await rateLimit(req, "create", cfg.createPerHour, 3600);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_REQUEST", "Input tidak valid");
  const { localPart, domainId } = parsed.data;
  if (localPart && !isAllowedLocalPart(localPart))
    throw new ApiError(400, "BAD_USERNAME", "Username 3-32 karakter (a-z, 0-9, . _ -) dan bukan nama sistem");

  let q = db().from("domains").select("id").eq("is_active", true);
  q = domainId ? q.eq("id", domainId) : q.order("is_default", { ascending: false });
  const domain = must(await q.limit(1).maybeSingle());
  if (!domain) throw new ApiError(400, "NO_DOMAIN", "Domain tidak tersedia");

  const inserted = await db().from("temporary_mailboxes").insert({
    domain_id: domain.id,
    local_part: localPart || randomLocalPart(),
    expires_at: cfg.ttlMinutes > 0 ? new Date(Date.now() + cfg.ttlMinutes * 60_000).toISOString() : null,
  }).select("id,local_part,created_at,expires_at,realtime_key,domains(name)").single();
  if (inserted.error?.code === "23505") throw new ApiError(409, "TAKEN", "Alamat sudah dipakai, pilih yang lain");
  const box = must(inserted) as unknown as Mailbox;

  const token = newToken();
  must(await db().from("mailbox_access_tokens").insert({ token_hash: sha256(token), mailbox_id: box.id }));
  must(await db().from("email_events").insert({ type: "mailbox_created", domain_id: domain.id }));
  return ok({ ...presentMailbox(box), token }, 201);
});
