import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { hmacHex, safeEqual } from "../crypto";

const secret = () => {
  const s = process.env.IP_HASH_SECRET;
  if (!s) throw new Error("IP_HASH_SECRET belum diisi");
  return s;
};

// ===== URL bertanda tangan: hanya gambar yang memang ada di email yang bisa diambil lewat proxy =====
const sig = (url: string) => hmacHex(secret(), `img:${url}`);
export const proxiedUrl = (url: string) => `/api/v1/img?u=${Buffer.from(url).toString("base64url")}&s=${sig(url)}`;
export function verifyImage(u: string | null, s: string | null): string | null {
  if (!u || !s || u.length > 4000) return null;
  const url = Buffer.from(u, "base64url").toString("utf8");
  return safeEqual(sig(url), s) ? url : null;
}

/** Ganti src gambar remote dengan URL proxy; buang tracking pixel (1x1) dan skema aneh. */
export function proxyImages(html: string): string {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const raw = tag.match(/\ssrc="([^"]*)"/i)?.[1];
    if (raw === undefined) return tag;
    const src = raw.replace(/&amp;/g, "&").trim();
    if (/^data:image\//i.test(src)) return tag;
    if (!/^https?:\/\//i.test(src)) return "";
    const w = tag.match(/\swidth="(\d+)/i)?.[1], h = tag.match(/\sheight="(\d+)/i)?.[1];
    if ((w !== undefined && +w <= 1) || (h !== undefined && +h <= 1)) return "";
    return tag.replace(/\ssrc="[^"]*"/i, ` src="${proxiedUrl(src).replace(/&/g, "&amp;")}" loading="lazy"`);
  });
}

// ===== Pengambilan gambar yang aman dari SSRF =====
export function isPublicIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224);
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
    if (mapped) return isPublicIp(mapped);
    return !(v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || /^fe[89ab]/.test(v) || v.startsWith("ff"));
  }
  return false;
}

// Validasi alamat saat koneksi dibuat, sehingga DNS rebinding tidak bisa menembus.
const guardedLookup = ((host: string, opts: { all?: boolean }, cb: (...a: unknown[]) => void) => {
  dns.lookup(host, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const ok = addrs.filter((a) => isPublicIp(a.address));
    if (!ok.length) return cb(new Error("alamat tujuan diblokir"));
    if (opts?.all) cb(null, ok); else cb(null, ok[0].address, ok[0].family);
  });
}) as unknown as net.LookupFunction;

export type Fetched = { type: string; body: Buffer };

export function fetchImage(url: string, maxBytes = 2_500_000, hops = 0): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    let u: URL;
    try { u = new URL(url); } catch { return reject(new Error("URL tidak valid")); }
    if (!/^https?:$/.test(u.protocol) || (u.port && u.port !== "80" && u.port !== "443") || u.username || u.password) return reject(new Error("URL ditolak"));
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && !isPublicIp(host)) return reject(new Error("alamat tujuan diblokir"));
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { method: "GET", lookup: guardedLookup, timeout: 6000, headers: { "user-agent": "TempMailImageProxy/1.0", accept: "image/*", "accept-encoding": "identity" } }, (res) => {
      const code = res.statusCode ?? 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (hops >= 3) return reject(new Error("terlalu banyak redirect"));
        return fetchImage(new URL(res.headers.location, u).toString(), maxBytes, hops + 1).then(resolve, reject);
      }
      const type = String(res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      if (code !== 200 || !/^image\/(png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)$/.test(type)) { res.resume(); return reject(new Error("bukan gambar yang didukung")); }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => { size += c.length; if (size > maxBytes) { req.destroy(new Error("gambar terlalu besar")); } else chunks.push(c); });
      res.on("end", () => resolve({ type, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}
