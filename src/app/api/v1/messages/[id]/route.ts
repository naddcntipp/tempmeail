import { z } from "zod";
import { decrypt } from "@/lib/crypto";
import { ApiError, ok, rateLimit, requireMailbox, route, uuid } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";
import { proxyImages } from "@/lib/server/image-proxy";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (req, { params }) => {
  const [, box, { id: rawId }] = await Promise.all([rateLimit(req, "read", 120, 60), requireMailbox(req), params]);
  const id = uuid(rawId);
  // Filter mailbox_id = isolasi antar-inbox. Select dan tandai-dibaca berjalan bersamaan agar cepat.
  const [found, mark] = await Promise.all([
    db().from("received_emails")
      .select("id,sender_address,sender_name,subject_enc,text_enc,html_enc,received_at,email_attachments(id,filename,size_bytes)")
      .eq("id", id).eq("mailbox_id", box.id).maybeSingle(),
    db().from("received_emails").update({ read_at: new Date().toISOString() }).eq("id", id).eq("mailbox_id", box.id).is("read_at", null),
  ]);
  const m = must(found);
  must(mark);
  if (!m) throw new ApiError(404, "NOT_FOUND", "Email tidak ditemukan");
  const html = decrypt(m.html_enc);
  return ok({
    id: m.id, from: m.sender_address, fromName: m.sender_name, receivedAt: m.received_at,
    subject: decrypt(m.subject_enc), text: decrypt(m.text_enc), html: html ? proxyImages(html) : html,
    attachments: m.email_attachments.map((a) => ({ id: a.id, filename: a.filename, size: a.size_bytes })),
  });
});

export const DELETE = route<Ctx>(async (req, { params }) => {
  await rateLimit(req, "write", 60, 60);
  const box = await requireMailbox(req);
  const id = uuid((await params).id);
  const gone = must(await db().from("received_emails").delete().eq("id", id).eq("mailbox_id", box.id).select("id"));
  if (!gone?.length) throw new ApiError(404, "NOT_FOUND", "Email tidak ditemukan");
  return ok({ deleted: true });
});

const Patch = z.object({ starred: z.boolean().optional(), spam: z.boolean().optional() })
  .refine((v) => v.starred !== undefined || v.spam !== undefined);

// Bintang dan folder Spam disimpan di server agar sama di semua perangkat.
export const PATCH = route<Ctx>(async (req, { params }) => {
  await rateLimit(req, "write", 120, 60);
  const box = await requireMailbox(req);
  const id = uuid((await params).id);
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_REQUEST", "Input tidak valid");
  const { starred, spam } = parsed.data;
  const update: Record<string, unknown> = {};
  if (starred !== undefined) update.starred = starred;
  if (spam !== undefined) { update.is_spam = spam; update.spam_reason = spam ? "Ditandai manual" : null; }
  const done = must(await db().from("received_emails").update(update).eq("id", id).eq("mailbox_id", box.id).select("id"));
  if (!done?.length) throw new ApiError(404, "NOT_FOUND", "Email tidak ditemukan");
  return ok({ updated: true });
});
