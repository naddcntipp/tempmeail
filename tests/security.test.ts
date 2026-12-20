import { proxyImages } from "../src/lib/server/image-proxy";
import { describe, expect, it } from "vitest";
import { sign } from "../worker/index";
import { isAllowedLocalPart, randomLocalPart } from "../src/lib/address";
import { decrypt, encrypt, hmacHex } from "../src/lib/crypto";
import { adapters } from "../src/lib/providers";
import { sanitizeEmailHtml } from "../src/lib/sanitize";

process.env.INBOUND_WEBHOOK_SECRET = "s";
process.env.MAILGUN_SIGNING_KEY = "m";
process.env.DATA_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");

const raw = new TextEncoder().encode("Subject: hi\r\n\r\nbody");
const now = () => Math.floor(Date.now() / 1000);
async function workerRequest(ts: number, recipient: string, signedFor = recipient) {
  const signature = await sign("s", String(ts), signedFor, raw.buffer as ArrayBuffer);
  return new Request("http://x", { method: "POST", body: raw, headers: { "x-timestamp": String(ts), "x-recipient": recipient, "x-signature": signature } });
}

describe("webhook", () => {
  it("menerima signature dari Worker", async () => {
    const m = await adapters.cloudflare(await workerRequest(now(), "a@b.co"));
    expect(m.recipient).toBe("a@b.co");
    expect(m.raw).toEqual(raw);
  });
  it("menolak penerima yang diubah", async () => {
    await expect(adapters.cloudflare(await workerRequest(now(), "evil@b.co", "a@b.co"))).rejects.toMatchObject({ status: 401 });
  });
  it("menolak timestamp lama (replay)", async () => {
    await expect(adapters.cloudflare(await workerRequest(now() - 900, "a@b.co"))).rejects.toMatchObject({ status: 401 });
  });
  it("memverifikasi Mailgun", async () => {
    const f = new FormData();
    const ts = String(now());
    Object.entries({ timestamp: ts, token: "t", signature: hmacHex("m", ts + "t"), recipient: "A@b.co", "body-mime": "Subject: x\r\n\r\ny" })
      .forEach(([k, v]) => f.set(k, v));
    const m = await adapters.mailgun(new Request("http://x", { method: "POST", body: f }));
    expect(m.recipient).toBe("a@b.co");
  });
});

describe("keamanan konten", () => {
  it("membuang script, handler, dan javascript:, serta tidak memuat gambar remote langsung", () => {
    process.env.IP_HASH_SECRET ||= "test-secret-test-secret-test-secret";
    const out = proxyImages(sanitizeEmailHtml(`<script>x()</script><img src="https://t.co/p.gif" onerror="x()"><a href="javascript:x()">a</a><form><input></form><p style="background:url(//e)">ok</p>`));
    expect(out).not.toMatch(/script|onerror|https:\/\/t\.co|javascript:|<form|<input|url\(/i);
    expect(out).toContain("<p>ok</p>");
  });
  it("enkripsi bolak-balik dan mendeteksi manipulasi", () => {
    const c = encrypt("rahasia ✓");
    expect(decrypt(c)).toBe("rahasia ✓");
    const bad = Buffer.from(c, "base64");
    bad[bad.length - 1] ^= 1;
    expect(() => decrypt(bad.toString("base64"))).toThrow();
  });
  it("memvalidasi username", () => {
    expect(isAllowedLocalPart("budi.99")).toBe(true);
    for (const s of ["ab", "admin", "a..b", ".abc", "A B"]) expect(isAllowedLocalPart(s)).toBe(false);
    expect(isAllowedLocalPart(randomLocalPart())).toBe(true);
  });
});
