import { ok, rateLimit, route } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await rateLimit(req, "domains", 60, 60);
  const rows = must(await db().from("domains").select("id,name,is_default,status")
    .eq("is_active", true).order("is_default", { ascending: false }).order("name")) ?? [];
  return ok(rows.map((d) => ({ id: d.id, name: d.name, isDefault: d.is_default, status: d.status })));
});
