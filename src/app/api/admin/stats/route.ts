import { ok, route } from "@/lib/server/api";
import { requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await requireStaff(req, ROLE.moderator);
  return ok(must(await db().rpc("admin_stats")));
});
