// Mengambil kode verifikasi (OTP) dari teks email. Heuristik, bukan jaminan.
const KEYWORDS = /(kode|code|otp|verifikasi|verification|verify|pin|token|sandi sekali pakai|one[- ]time)/gi;
const NUM = /\b(\d{3}[ -]?\d{3}|\d{4,8})\b/g;

export function extractCode(text: string): string | null {
  if (!text) return null;
  const t = text.slice(0, 2000);
  const kws = [...t.matchAll(KEYWORDS)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length] as const);
  let best: { code: string; dist: number } | null = null;
  let firstLong: string | null = null;
  for (const m of t.matchAll(NUM)) {
    const code = m[1].replace(/[ -]/g, "");
    if (code.length < 4 || code.length > 8) continue;
    const a = m.index ?? 0, b = a + m[1].length;
    const dist = Math.min(Infinity, ...kws.map(([ks, ke]) => (ke <= a ? a - ke : ks >= b ? ks - b : 0)));
    const year = code.length === 4 && /^(19|20)\d\d$/.test(code);
    if (dist <= 60 && (!best || dist < best.dist)) best = { code, dist };
    else if (!year && code.length >= 6 && !firstLong) firstLong = code;
  }
  return best?.code ?? firstLong;
}
