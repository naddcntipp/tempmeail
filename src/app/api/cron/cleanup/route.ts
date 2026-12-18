import { safeEqual } from "@/lib/crypto";
import { ApiError, ok, route } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`))
    throw new ApiError(401, "UNAUTHORIZED", "Ditolak");
  must(await db().rpc("purge_expired"));
  const queued = must(await db().from("storage_deletions").select("storage_path").limit(500)) ?? [];
  const paths = queued.map((q) => q.storage_path);
  if (paths.length) {
    must(await db().storage.from("attachments").remove(paths));
    must(await db().from("storage_deletions").delete().in("storage_path", paths));
  }
  return ok({ filesRemoved: paths.length });
});
