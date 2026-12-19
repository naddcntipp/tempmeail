import { z } from "zod";
import { ApiError, rateLimit } from "./api";
import { db, must } from "./db";

// role_id: 1 super_admin, 2 admin, 3 moderator. `maxRole` = peran terendah yang masih boleh.
export type Staff = { id: string; role: number };
export const ROLE = { super: 1, admin: 2, moderator: 3 } as const;

export async function requireStaff(req: Request, maxRole: number): Promise<Staff> {
  await rateLimit(req, "admin", 120, 60);
  const token = req.headers.get("authorization")?.match(/^Bearer (.{20,4096})$/)?.[1];
  if (!token) throw new ApiError(401, "UNAUTHORIZED", "Login diperlukan");
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "UNAUTHORIZED", "Sesi tidak valid");
  const p = must(await db().from("profiles").select("role_id,suspended_at").eq("id", data.user.id).maybeSingle());
  if (!p || p.suspended_at || p.role_id > maxRole) throw new ApiError(403, "FORBIDDEN", "Akses ditolak");
  return { id: data.user.id, role: p.role_id };
}

export async function audit(staff: Staff, action: string, target?: string, metadata: object = {}) {
  must(await db().from("admin_logs").insert({ actor_id: staff.id, action, target, metadata }));
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const r = schema.safeParse(await req.json().catch(() => null));
  if (!r.success) throw new ApiError(400, "BAD_REQUEST", "Input tidak valid");
  return r.data;
}

// Daftar pengaturan yang boleh diubah beserta batas nilainya.
const int = (min: number, max: number) => z.number().int().min(min).max(max);
export const SETTINGS = {
  mailbox_ttl_minutes: int(0, 525600),
  mailbox_max_lifetime_minutes: int(1, 43200),
  allow_extend: z.boolean(),
  email_retention_hours: int(0, 87600),
  address_reuse_cooldown_days: int(0, 365),
  max_emails_per_mailbox: int(1, 1000),
  create_limit_per_hour: int(1, 1000),
  attachments_enabled: z.boolean(),
  max_attachment_bytes: int(1024, 5 * 1024 * 1024),
  maintenance_mode: z.boolean(),
} as const;
