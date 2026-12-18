import { randomInt } from "node:crypto";

export const LOCAL_PART = /^[a-z0-9]([a-z0-9._-]{1,30})[a-z0-9]$/;

// Nama yang tidak boleh diambil publik (bisa dipakai untuk menipu atau validasi sertifikat domain).
const RESERVED = new Set([
  "admin", "administrator", "postmaster", "hostmaster", "webmaster", "abuse", "security", "root",
  "support", "info", "noreply", "no-reply", "mailer-daemon", "billing", "ssl-admin", "system",
]);

export function isAllowedLocalPart(s: string) {
  return LOCAL_PART.test(s) && !s.includes("..") && !RESERVED.has(s);
}

export function randomLocalPart() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 10 }, () => chars[randomInt(chars.length)]).join("");
}
