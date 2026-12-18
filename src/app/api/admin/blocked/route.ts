import { z } from "zod";
import { ok, route } from "@/lib/server/api";
import { audit, body, requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";
const Pattern = z.object({ pattern: z.string().trim().toLowerCase().min(3).max(320).regex(/^[a-z0-9._%+@-]+(\.[a-z0-9-]+)*$/) });

export const GET = route(async (req) => {
  await requireStaff(req, ROLE.moderator);
  return ok(must(await db().from("blocked_senders").select("pattern,created_at").order("created_at", { ascending: false }).limit(500)) ?? []);
});

export const POST = route(async (req) => {
  const staff = await requireStaff(req, ROLE.moderator);
  const { pattern } = await body(req, Pattern);
  must(await db().from("blocked_senders").upsert({ pattern, created_by: staff.id }));
  await audit(staff, "blocked.add", pattern);
  return ok({ added: true }, 201);
});

export const DELETE = route(async (req) => {
  const staff = await requireStaff(req, ROLE.moderator);
  const { pattern } = await body(req, Pattern);
  must(await db().from("blocked_senders").delete().eq("pattern", pattern));
  await audit(staff, "blocked.remove", pattern);
  return ok({ removed: true });
});
