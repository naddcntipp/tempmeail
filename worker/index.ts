// Cloudflare Email Worker: meneruskan raw MIME ke webhook dengan signature HMAC.
interface Env { WEBHOOK_URL: string; INBOUND_WEBHOOK_SECRET: string }
interface EmailMessage { to: string; raw: ReadableStream; rawSize: number; setReject(reason: string): void }

const MAX_RAW_BYTES = 4 * 1024 * 1024;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function sign(secret: string, timestamp: string, recipient: string, raw: ArrayBuffer) {
  const enc = new TextEncoder();
  const hash = hex(await crypto.subtle.digest("SHA-256", raw));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${recipient}.${hash}`)));
}

export default {
  async email(message: EmailMessage, env: Env) {
    if (message.rawSize > MAX_RAW_BYTES) return message.setReject("Message too large");
    const raw = await new Response(message.raw).arrayBuffer();
    const recipient = message.to.toLowerCase();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const res = await fetch(env.WEBHOOK_URL, {
      method: "POST",
      headers: {
        "content-type": "message/rfc822",
        "x-timestamp": timestamp,
        "x-recipient": recipient,
        "x-signature": await sign(env.INBOUND_WEBHOOK_SECRET, timestamp, recipient, raw),
      },
      body: raw,
    });
    if (res.ok) return;
    if (res.status === 404) return message.setReject("Unknown recipient");
    if (res.status === 403 || res.status === 413) return message.setReject("Message rejected");
    // Error sementara/konfigurasi: lempar agar tidak dianggap terkirim.
    throw new Error(`webhook ${res.status}`);
  },
};
