import { decrypt } from "@/lib/crypto";
import { ok, rateLimit, requireMailbox, route } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";

export const GET = route(async (req) => {
  const [, box] = await Promise.all([rateLimit(req, "read", 120, 60), requireMailbox(req)]);
  const rows = must(await db().from("received_emails")
    .select("id,sender_address,sender_name,subject_enc,preview_enc,received_at,read_at,starred,is_spam,spam_reason")
    .eq("mailbox_id", box.id).order("received_at", { ascending: false }).limit(100)) ?? [];
  return ok(rows.map((m) => ({
    id: m.id, from: m.sender_address, fromName: m.sender_name,
    subject: decrypt(m.subject_enc), preview: decrypt(m.preview_enc),
    receivedAt: m.received_at, read: m.read_at !== null,
    starred: m.starred, spam: m.is_spam, spamReason: m.spam_reason,
  })));
});
