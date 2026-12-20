import { z } from "zod";
import { isAllowedLocalPart } from "@/lib/address";
import { ApiError, ok, presentMailbox, rateLimit, requireMailbox, route, type Mailbox } from "@/lib/server/api";
import { db, must, settings } from "@/lib/server/db";

const Patch = z.object({ localPart: z.string().trim().toLowerCase().max(32).optional(), domainId: z.uuid().optional() })
  .refine((v) => v.localPart || v.domainId);

export const GET = route(async (req) => {
  await rateLimit(req, "read", 120, 60);
  return ok(presentMailbox(await requireMailbox(req)));
});

// Ganti alamat tanpa menghapus email/token.
export const PATCH = route(async (req) => {
  const cfg = await settings();
  await rateLimit(req, "rename", Math.max(cfg.createPerHour, 30), 3600);
  const box = await requireMailbox(req);
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_REQUEST", "Input tidak valid");
  const { localPart, domainId } = parsed.data;
  if (localPart && !isAllowedLocalPart(localPart))
    throw new ApiError(400, "BAD_USERNAME", "Username 3-32 karakter (a-z, 0-9, . _ -) dan bukan nama sistem");

  const current = must(await db().from("temporary_mailboxes").select("local_part,domain_id").eq("id", box.id).single());
  if (!current) throw new ApiError(404, "NOT_FOUND", "Alamat tidak ditemukan");
  const targetDomain = domainId ?? current.domain_id;
  const domain = must(await db().from("domains").select("id").eq("id", targetDomain).eq("is_active", true).maybeSingle());
  if (!domain) throw new ApiError(400, "NO_DOMAIN", "Domain tidak tersedia");

  const res = await db().rpc("rename_mailbox", { p_id: box.id, p_local: localPart ?? current.local_part, p_domain: domain.id });
  if (res.error?.code === "23505") throw new ApiError(409, "TAKEN", "Alamat sudah dipakai, pilih yang lain");
  must(res);

  const fresh = must(await db().from("temporary_mailboxes")
    .select("id,local_part,created_at,expires_at,realtime_key,domains(name)").eq("id", box.id).single());
  return ok(presentMailbox(fresh as unknown as Mailbox));
});

export const DELETE = route(async (req) => {
  await rateLimit(req, "write", 60, 60);
  const box = await requireMailbox(req);
  must(await db().from("received_emails").delete().eq("mailbox_id", box.id));
  must(await db().from("mailbox_access_tokens").delete().eq("mailbox_id", box.id));
  must(await db().from("temporary_mailboxes").update({ deleted_at: new Date().toISOString() }).eq("id", box.id));
  return ok({ deleted: true });
});
