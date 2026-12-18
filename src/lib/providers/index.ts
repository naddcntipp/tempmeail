// Adapter provider inbound. Provider baru = tambah satu entri yang menghasilkan InboundMessage.
import { hmacHex, safeEqual, sha256 } from "../crypto";

export const MAX_RAW_BYTES = 4 * 1024 * 1024; // di bawah batas body Vercel 4,5 MB
const MAX_SKEW_SECONDS = 300;

export type InboundMessage = { recipient: string; raw: Uint8Array };
export class InboundError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Adapter = (req: Request) => Promise<InboundMessage>;

function fresh(ts: string) {
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!(age <= MAX_SKEW_SECONDS)) throw new InboundError(401, "timestamp kedaluwarsa");
}

function secretOf(name: string) {
  const v = process.env[name];
  if (!v) throw new InboundError(503, `${name} belum dikonfigurasi`);
  return v;
}

// Cloudflare Worker: body = raw MIME, signature = HMAC(timestamp.recipient.sha256(raw))
const cloudflare: Adapter = async (req) => {
  const secret = secretOf("INBOUND_WEBHOOK_SECRET");
  const ts = req.headers.get("x-timestamp") ?? "";
  const recipient = (req.headers.get("x-recipient") ?? "").toLowerCase();
  const signature = req.headers.get("x-signature") ?? "";
  fresh(ts);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_RAW_BYTES) throw new InboundError(413, "terlalu besar");
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > MAX_RAW_BYTES) throw new InboundError(413, "terlalu besar");
  if (!safeEqual(signature, hmacHex(secret, `${ts}.${recipient}.${sha256(raw)}`)))
    throw new InboundError(401, "signature tidak valid");
  return { recipient, raw };
};

// Mailgun Route dengan URL berakhiran "mime" (mengirim field body-mime).
const mailgun: Adapter = async (req) => {
  const secret = secretOf("MAILGUN_SIGNING_KEY");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_RAW_BYTES) throw new InboundError(413, "terlalu besar");
  const form = await req.formData();
  const field = (k: string) => String(form.get(k) ?? "");
  fresh(field("timestamp"));
  if (!safeEqual(field("signature"), hmacHex(secret, field("timestamp") + field("token"))))
    throw new InboundError(401, "signature tidak valid");
  const raw = new TextEncoder().encode(field("body-mime"));
  if (!raw.length) throw new InboundError(400, "body-mime kosong");
  if (raw.length > MAX_RAW_BYTES) throw new InboundError(413, "terlalu besar");
  return { recipient: field("recipient").toLowerCase(), raw };
};

export const adapters: Record<string, Adapter> = { cloudflare, mailgun };
