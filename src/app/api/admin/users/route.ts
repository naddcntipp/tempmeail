import { z } from "zod";
import { ApiError, ok, route } from "@/lib/server/api";
import { audit, body, requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await requireStaff(req, ROLE.admin);
  const profiles = must(await db().from("profiles").select("id,role_id,suspended_at,created_at").order("created_at", { ascending: false }).limit(200)) ?? [];
  const { data } = await db().auth.admin.listUsers({ page: 1, perPage: 200 });
  const email = new Map(data?.users.map((u) => [u.id, u.email]));
  return ok(profiles.map((p) => ({ id: p.id, email: email.get(p.id) ?? null, role: p.role_id, suspended: p.suspended_at !== null, createdAt: p.created_at })));
});

const Patch = z.object({ id: z.uuid(), role: z.number().int().min(1).max(4).optional(), suspended: z.boolean().optional() });

export const PATCH = route(async (req) => {
  const staff = await requireStaff(req, ROLE.admin);
  const { id, role, suspended } = await body(req, Patch);
  if (id === staff.id) throw new ApiError(400, "SELF", "Tidak bisa mengubah akun sendiri");
  const target = must(await db().from("profiles").select("role_id").eq("id", id).maybeSingle());
  if (!target) throw new ApiError(404, "NOT_FOUND", "Pengguna tidak ditemukan");
  // Hanya Super Admin yang boleh mengubah peran, atau menyentuh akun staf setara/lebih tinggi.
  if ((role !== undefined || target.role_id <= staff.role) && staff.role !== ROLE.super)
    throw new ApiError(403, "FORBIDDEN", "Hanya Super Admin");
  const update: Record<string, unknown> = {};
  if (role !== undefined) update.role_id = role;
  if (suspended !== undefined) update.suspended_at = suspended ? new Date().toISOString() : null;
  must(await db().from("profiles").update(update).eq("id", id));
  await audit(staff, "user.update", id, { role, suspended });
  return ok({ updated: true });
});
