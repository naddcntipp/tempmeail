import { ApiError, rateLimit, requireMailbox, route, uuid } from "@/lib/server/api";
import { db, must } from "@/lib/server/db";

type Ctx = { params: Promise<{ id: string; attachmentId: string }> };

export const GET = route<Ctx>(async (req, { params }) => {
  await rateLimit(req, "download", 30, 60);
  const box = await requireMailbox(req);
  const p = await params;
  const a = must(await db().from("email_attachments")
    .select("filename,storage_path,received_emails!inner(mailbox_id)")
    .eq("id", uuid(p.attachmentId)).eq("email_id", uuid(p.id))
    .eq("received_emails.mailbox_id", box.id).maybeSingle());
  if (!a) throw new ApiError(404, "NOT_FOUND", "Lampiran tidak ditemukan");
  const file = must(await db().storage.from("attachments").download(a.storage_path))!;
  return new Response(file.stream(), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${a.filename.replace(/"/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});
