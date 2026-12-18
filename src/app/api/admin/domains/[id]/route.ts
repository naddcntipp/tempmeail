import { z } from "zod";
import { ApiError, ok, route, uuid } from "@/lib/server/api";
import { audit, body, requireStaff, ROLE } from "@/lib/server/admin";
import { db, must } from "@/lib/server/db";

type Ctx = { params: Promise<{ id: string }> };
const Patch = z.object({ isActive: z.boolean().optional(), isDefault: z.boolean().optional() });

export const PATCH = route<Ctx>(async (req, { params }) => {
  const staff = await requireStaff(req, ROLE.admin);
  const id = uuid((await params).id);
  const { isActive, isDefault } = await body(req, Patch);
  const d = must(await db().from("domains").select("name,is_default").eq("id", id).maybeSingle());
  if (!d) throw new ApiError(404, "NOT_FOUND", "Domain tidak ditemukan");

  const update: Record<string, boolean> = {};
  if (isActive !== undefined) {
    update.is_active = isActive;
    if (!isActive) update.is_default = false; // default harus aktif
  }
  if (isDefault) {
    must(await db().from("domains").update({ is_default: false }).eq("is_default", true));
    update.is_default = true;
  }
  const res = await db().from("domains").update(update).eq("id", id);
  // Constraint DB: aktif hanya jika terverifikasi; default hanya jika aktif.
  if (res.error?.code === "23514") throw new ApiError(409, "NOT_VERIFIED", "Domain harus terverifikasi dan aktif dulu");
  must(res);
  await audit(staff, "domain.update", d.name, { isActive, isDefault });
  return ok({ updated: true });
});

export const DELETE = route<Ctx>(async (req, { params }) => {
  const staff = await requireStaff(req, ROLE.admin);
  const id = uuid((await params).id);
  const d = must(await db().from("domains").select("name").eq("id", id).maybeSingle());
  if (!d) throw new ApiError(404, "NOT_FOUND", "Domain tidak ditemukan");
  must(await db().from("domains").delete().eq("id", id)); // mailbox & email ikut terhapus (cascade)
  await audit(staff, "domain.delete", d.name);
  return ok({ deleted: true });
});
