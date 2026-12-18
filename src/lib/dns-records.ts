// Catatan DNS yang harus dipasang admin. Murni (tanpa I/O) agar mudah dites.
export type Purpose = "ownership" | "mx" | "spf" | "dmarc";
export type Expected = { type: "MX" | "TXT"; purpose: Purpose; host: string; expected_value: string };

const MX: Record<string, string[]> = {
  cloudflare: ["route1.mx.cloudflare.net", "route2.mx.cloudflare.net", "route3.mx.cloudflare.net"],
  mailgun: ["mxa.mailgun.org", "mxb.mailgun.org"],
};

export function expectedRecords(name: string, token: string, provider: string): Expected[] {
  return [
    { type: "TXT", purpose: "ownership", host: `_tempmail-verify.${name}`, expected_value: `tempmail-verify=${token}` },
    ...(MX[provider] ?? []).map((h) => ({ type: "MX" as const, purpose: "mx" as const, host: name, expected_value: h })),
    // Domain hanya menerima: tidak ada pengirim sah, jadi SPF/DMARC ketat mencegah pemalsuan domain ini.
    { type: "TXT", purpose: "spf", host: name, expected_value: "v=spf1 -all" },
    { type: "TXT", purpose: "dmarc", host: `_dmarc.${name}`, expected_value: "v=DMARC1; p=reject; adkim=s; aspf=s" },
  ];
}

export type RecordStatus = "ok" | "missing" | "mismatch";
const norm = (s: string) => s.toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ").trim();

// `found` = nilai yang ditemukan di DNS untuk host & tipe record tersebut.
export function judge(expected: string, found: string[]): RecordStatus {
  if (!found.length) return "missing";
  return found.some((f) => norm(f) === norm(expected)) ? "ok" : "mismatch";
}

export const isVerified = (rs: { purpose: string; status: string }[]) =>
  rs.some((r) => r.purpose === "ownership" && r.status === "ok") &&
  rs.filter((r) => r.purpose === "mx").every((r) => r.status === "ok") &&
  rs.some((r) => r.purpose === "mx");
