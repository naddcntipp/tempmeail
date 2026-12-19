import { NextResponse } from "next/server";
import { hmacHex, sha256 } from "../crypto";
import { db, must } from "./db";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export const ok = (data: unknown, status = 200) =>
  NextResponse.json({ ok: true, data }, { status, headers: { "Cache-Control": "no-store" } });

export function route<C>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      const known = e instanceof ApiError;
      if (!known) console.error(e);
      return NextResponse.json(
        { ok: false, error: { code: known ? e.code : "INTERNAL", message: known ? e.message : "Terjadi kesalahan server" } },
        { status: known ? e.status : 500, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}

export async function rateLimit(req: Request, scope: string, limit: number, windowSeconds: number) {
  const secret = process.env.IP_HASH_SECRET;
  if (!secret) throw new Error("IP_HASH_SECRET belum diisi");
  // Di Vercel x-real-ip diisi platform. Di hosting lain, pastikan reverse proxy menimpanya.
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const allowed = must(await db().rpc("hit_rate_limit", {
    p_key: `${scope}:${hmacHex(secret, ip)}`, p_limit: limit, p_window_seconds: windowSeconds,
  }));
  if (!allowed) throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan, coba lagi nanti");
}

export type Mailbox = {
  id: string; local_part: string; created_at: string; expires_at: string | null;
  realtime_key: string; domains: { name: string };
};

export async function requireMailbox(req: Request): Promise<Mailbox> {
  const token = req.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!token) throw new ApiError(401, "UNAUTHORIZED", "Token inbox diperlukan");
  const row = must(await db().from("mailbox_access_tokens")
    .select("temporary_mailboxes(id,local_part,created_at,expires_at,deleted_at,realtime_key,domains(name))")
    .eq("token_hash", sha256(token)).maybeSingle());
  const box = row?.temporary_mailboxes as unknown as (Mailbox & { deleted_at: string | null }) | undefined;
  if (!box || box.deleted_at || (box.expires_at && Date.parse(box.expires_at) <= Date.now()))
    throw new ApiError(401, "EXPIRED", "Inbox tidak ditemukan atau sudah kedaluwarsa");
  return box;
}

export const presentMailbox = (m: Mailbox) => ({
  address: `${m.local_part}@${m.domains.name}`,
  createdAt: m.created_at,
  expiresAt: m.expires_at,
  channel: `mailbox:${m.realtime_key}`,
});

export const uuid = (s: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new ApiError(404, "NOT_FOUND", "Tidak ditemukan");
  return s;
};
