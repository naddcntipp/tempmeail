import { ok, presentMailbox, rateLimit, requireMailbox, route } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";

export const GET = route(async (req) => {
  await rateLimit(req, "read", 120, 60);
  return ok(presentMailbox(await requireMailbox(req)));
});

export const DELETE = route(async (req) => {
  await rateLimit(req, "write", 60, 60);
  const box = await requireMailbox(req);
  must(await db().from("received_emails").delete().eq("mailbox_id", box.id));
  must(await db().from("mailbox_access_tokens").delete().eq("mailbox_id", box.id));
  must(await db().from("temporary_mailboxes").update({ deleted_at: new Date().toISOString() }).eq("id", box.id));
  return ok({ deleted: true });
});
