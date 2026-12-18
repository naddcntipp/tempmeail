import { decrypt } from "@/lib/crypto";
import { ApiError, ok, rateLimit, requireMailbox, route, uuid } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (req, { params }) => {
  await rateLimit(req, "read", 120, 60);
  const box = await requireMailbox(req);
  const id = uuid((await params).id);
  // Filter mailbox_id = isolasi antar-inbox.
  const m = must(await db().from("received_emails")
    .select("id,sender_address,sender_name,subject_enc,text_enc,html_enc,received_at,read_at,email_attachments(id,filename,size_bytes)")
    .eq("id", id).eq("mailbox_id", box.id).maybeSingle());
  if (!m) throw new ApiError(404, "NOT_FOUND", "Email tidak ditemukan");
  if (!m.read_at) must(await db().from("received_emails").update({ read_at: new Date().toISOString() }).eq("id", id));
  return ok({
    id: m.id, from: m.sender_address, fromName: m.sender_name, receivedAt: m.received_at,
    subject: decrypt(m.subject_enc), text: decrypt(m.text_enc), html: decrypt(m.html_enc),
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
