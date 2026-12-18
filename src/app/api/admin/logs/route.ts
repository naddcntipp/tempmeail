import { ok, route } from "@/lib/server/api";
import { requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await requireStaff(req, ROLE.admin);
  const admin = must(await db().from("admin_logs").select("id,actor_id,action,target,created_at").order("id", { ascending: false }).limit(100)) ?? [];
  const webhook = must(await db().from("email_provider_logs").select("id,provider,outcome,detail,created_at").order("id", { ascending: false }).limit(50)) ?? [];
  return ok({ admin, webhook });
});
