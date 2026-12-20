import PostalMime from "postal-mime";
import { encrypt, sha256 } from "../crypto";
import { InboundError, type InboundMessage } from "../providers";
import { sanitizeEmailHtml } from "../sanitize";
import { scoreSpam } from "../spam";
import { db, must, settings } from "./db";

const DANGEROUS = /\.(exe|scr|bat|cmd|com|msi|js|vbs|ps1|jar|apk|hta|lnk|iso|html?|svg)$/i;

export async function ingest({ recipient, raw }: InboundMessage) {
  const [local, domain, extra] = recipient.split("@");
  if (!local || !domain || extra !== undefined) throw new InboundError(400, "penerima tidak valid");
  const cfg = await settings();
  if (cfg.maintenance) throw new InboundError(503, "maintenance");

  const box = must(await db().from("temporary_mailboxes")
    .select("id,realtime_key,domain_id,domains!inner(name,is_active)")
    .eq("local_part", local.split("+")[0]).eq("domains.name", domain).eq("domains.is_active", true)
    .is("deleted_at", null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle());
  if (!box) throw new InboundError(404, "mailbox tidak ada");

  const mail = await PostalMime.parse(raw);
  const sender = (mail.from?.address ?? "unknown").toLowerCase();
  const senderDomain = sender.split("@")[1] ?? sender;
  const blocked = must(await db().from("blocked_senders").select("pattern").in("pattern", [sender, senderDomain]).limit(1));
  if (blocked?.length) throw new InboundError(403, "pengirim diblokir");

  const { count } = await db().from("received_emails").select("id", { count: "exact", head: true }).eq("mailbox_id", box.id);
  if ((count ?? 0) >= cfg.maxEmails) throw new InboundError(403, "inbox penuh");

  const text = mail.text ?? "";
  const verdict = scoreSpam({ subject: mail.subject ?? "", text });
  const inserted = await db().from("received_emails").insert({
    mailbox_id: box.id,
    dedupe_key: sha256(raw),
    sender_address: sender.slice(0, 320),
    sender_name: mail.from?.name?.slice(0, 200) || null,
    subject_enc: encrypt((mail.subject ?? "").slice(0, 500)),
    preview_enc: encrypt(text.replace(/\s+/g, " ").trim().slice(0, 140)),
    text_enc: encrypt(text),
    html_enc: mail.html ? encrypt(sanitizeEmailHtml(mail.html)) : null,
    size_bytes: raw.length,
    is_spam: verdict.spam,
    spam_reason: verdict.spam ? verdict.reasons.join(", ").slice(0, 200) : null,
  }).select("id").single();
  if (inserted.error?.code === "23505") return { duplicate: true };
  const email = must(inserted)!;

  if (cfg.attachmentsEnabled) {
    for (const [i, a] of mail.attachments.slice(0, 5).entries()) {
      const body = typeof a.content === "string" ? Buffer.from(a.content) : Buffer.from(new Uint8Array(a.content));
      const name = (a.filename ?? `lampiran-${i + 1}`).replace(/[^\w. -]/g, "_").slice(-120);
      if (body.length > cfg.maxAttachmentBytes || DANGEROUS.test(name)) continue;
      const path = `${box.id}/${email.id}/${i}`;
      const up = await db().storage.from("attachments").upload(path, body, { contentType: "application/octet-stream" });
      if (up.error) { console.error(up.error.message); continue; }
      must(await db().from("email_attachments").insert({
        email_id: email.id, filename: name, content_type: a.mimeType, size_bytes: body.length, storage_path: path,
      }));
    }
  }

  must(await db().from("email_events").insert({ type: "email_received", domain_id: box.domain_id }));
  // Spam tidak memicu notifikasi. Hanya sinyal "ada email baru"; isi diambil lewat API bertoken.
  if (verdict.spam) return { duplicate: false };
  const channel = db().channel(`mailbox:${box.realtime_key}`);
  try {
    await channel.httpSend("new-email", {});
  } catch (e) {
    console.error("broadcast gagal", e); // klien tetap polling
  } finally {
    await db().removeChannel(channel);
  }
  return { duplicate: false };
}
