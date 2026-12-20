// Penyaring spam berbasis aturan sederhana. Sengaja hati-hati: email kode verifikasi (OTP)
// jarang dianggap spam, karena fungsi utama layanan ini adalah menerimanya.
const RULES: [RegExp, number, string][] = [
  [/selamat(,)? anda (telah )?(menang|terpilih)|hadiah (utama|jutaan)|undian berhadiah|you(('| ha)ve| have) won|claim your (prize|reward)|lottery winner/i, 5, "klaim hadiah/undian"],
  [/viagra|cialis|casino|slot gacor|judi online|togel|poker online|bandar bola/i, 5, "judi/obat terlarang"],
  [/pinjaman (online )?(cepat|tanpa)|kredit tanpa agunan|loan approved|instant loan/i, 4, "tawaran pinjaman"],
  [/(bitcoin|crypto|kripto)[^.]{0,40}(giveaway|doubl|gratis|profit)|investasi (pasti|cepat) (untung|profit)/i, 5, "penipuan kripto/investasi"],
  [/make money fast|earn \$?\d+[^.]{0,20}(per|a) (day|hari)|work from home and earn|penghasilan jutaan/i, 4, "janji uang cepat"],
  [/verify your (bank|paypal) account|akun (bank|anda) (akan )?(diblokir|ditangguhkan)|your account (has been|will be) (suspended|locked)/i, 4, "indikasi phishing"],
  [/act now|limited time offer|100% free|free money|no credit check|klik (di )?sini (sekarang|untuk (klaim|menang))|urgent response/i, 3, "bahasa promosi agresif"],
  [/dear (beneficiary|friend|winner)|sahabat yang terhormat|inheritance|warisan (juta|miliar)/i, 4, "pola penipuan umum"],
];
const TRANSACTIONAL = /(kode (verifikasi|otp)|otp|verification code|one[- ]time (code|password)|verify your email|konfirmasi (email|akun)|reset (your )?password|atur ulang kata sandi|magic link|login code)/i;
const SHORTENERS = /https?:\/\/(bit\.ly|tinyurl\.com|goo\.gl|cutt\.ly|rb\.gy|shorturl\.at|is\.gd|t\.ly)\//gi;

export type SpamVerdict = { spam: boolean; score: number; reasons: string[] };

export function scoreSpam({ subject, text }: { subject: string; text: string }): SpamVerdict {
  const body = text.slice(0, 5000);
  const hay = `${subject}\n${body}`;
  let score = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => { score += n; if (!reasons.includes(why)) reasons.push(why); };

  for (const [re, n, why] of RULES) if (re.test(hay)) add(n, why);
  const letters = subject.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 10 && letters === letters.toUpperCase()) add(2, "subjek huruf kapital semua");
  if (/!{3,}|\${2,}/.test(subject)) add(2, "tanda seru/dolar berlebihan");
  const short = hay.match(SHORTENERS)?.length ?? 0;
  if (short) add(Math.min(3, short + 1), "tautan pemendek URL");
  if ((hay.match(/https?:\/\//g)?.length ?? 0) >= 10) add(2, "terlalu banyak tautan");
  if (TRANSACTIONAL.test(hay)) score -= 4;
  return { spam: score >= 5, score, reasons };
}
