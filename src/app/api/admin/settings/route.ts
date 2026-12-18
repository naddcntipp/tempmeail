import { z } from "zod";
import { ok, route } from "@/lib/server/api";
import { audit, body, requireStaff, ROLE, SETTINGS } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await requireStaff(req, ROLE.admin);
  const rows = must(await db().from("system_settings").select("key,value")) ?? [];
  return ok(Object.fromEntries(rows.map((r) => [r.key, r.value])));
});

export const PUT = route(async (req) => {
  const staff = await requireStaff(req, ROLE.admin);
  const changes = await body(req, z.object(SETTINGS).partial().strict());
  const rows = Object.entries(changes).map(([key, value]) => ({ key, value, updated_at: new Date().toISOString() }));
  if (rows.length) must(await db().from("system_settings").upsert(rows));
  await audit(staff, "settings.update", undefined, changes);
  return ok({ updated: rows.length });
});
