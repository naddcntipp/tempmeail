import { ApiError, ok, presentMailbox, rateLimit, requireMailbox, route } from "@/lib/server/api";
import { db, must, settings } from "@/lib/server/db";

export const POST = route(async (req) => {
  await rateLimit(req, "write", 60, 60);
  const box = await requireMailbox(req);
  if (!box.expires_at) return ok(presentMailbox(box)); // sudah tanpa batas waktu
  const cfg = await settings();
  if (!cfg.allowExtend) throw new ApiError(403, "DISABLED", "Perpanjangan dinonaktifkan admin");
  const cap = Date.parse(box.created_at) + cfg.maxLifetimeMinutes * 60_000;
  const next = Math.min(Date.now() + cfg.ttlMinutes * 60_000, cap);
  if (next <= Date.parse(box.expires_at)) throw new ApiError(409, "MAX_LIFETIME", "Masa aktif sudah maksimum");
  const expires_at = new Date(next).toISOString();
  must(await db().from("temporary_mailboxes").update({ expires_at }).eq("id", box.id));
  return ok(presentMailbox({ ...box, expires_at }));
});
