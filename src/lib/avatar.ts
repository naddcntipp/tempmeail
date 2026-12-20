const TONES = ["bg-sky-500", "bg-teal-500", "bg-emerald-500", "bg-cyan-600", "bg-blue-500", "bg-amber-500"];
export const toneOf = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
export const initialOf = (m: { fromName?: string | null; from: string }) => (m.fromName || m.from || "?").trim().charAt(0).toUpperCase();

// Penyedia email pribadi: pengirimnya orang, bukan merek, jadi tidak diberi logo.
const PERSONAL = new Set(["gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.id", "outlook.com", "hotmail.com", "live.com", "icloud.com", "me.com",
  "proton.me", "protonmail.com", "aol.com", "gmx.com", "mail.com", "yandex.com", "zoho.com", "msn.com"]);
const SECOND = new Set(["co", "com", "net", "org", "ac", "go", "sch", "web", "my", "or", "gov", "edu", "biz", "ne"]);

/** Domain utama pengirim untuk mencari logo (mis. noreply@mail.capcut.com -> capcut.com). */
export function logoDomain(from: string): string | null {
  const host = from.split("@")[1]?.toLowerCase().trim();
  if (!host || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return null;
  const parts = host.split(".");
  const take = parts.length >= 3 && parts[parts.length - 1].length === 2 && SECOND.has(parts[parts.length - 2]) ? 3 : 2;
  const d = parts.slice(-take).join(".");
  return PERSONAL.has(d) ? null : d;
}
