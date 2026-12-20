import { describe, expect, it } from "vitest";
import { scoreSpam } from "../src/lib/spam";

describe("scoreSpam", () => {
  it("menandai penipuan hadiah", () => {
    const v = scoreSpam({ subject: "SELAMAT ANDA MENANG UNDIAN!!!", text: "Klaim hadiah di https://bit.ly/abc" });
    expect(v.spam).toBe(true);
    expect(v.reasons.length).toBeGreaterThan(1);
  });
  it("menandai judi online", () => {
    expect(scoreSpam({ subject: "Bonus slot gacor hari ini", text: "daftar judi online" }).spam).toBe(true);
  });
  it("tidak menandai email kode verifikasi atau email biasa", () => {
    expect(scoreSpam({ subject: "Kode verifikasi Anda: 482913", text: "Gunakan kode ini untuk masuk" }).spam).toBe(false);
    expect(scoreSpam({ subject: "Your verification code", text: "Your code is 123456. Verify your email." }).spam).toBe(false);
    expect(scoreSpam({ subject: "Selamat datang", text: "Terima kasih sudah mendaftar" }).spam).toBe(false);
    expect(scoreSpam({ subject: "Pesanan #2291 dikirim", text: "Paket Anda dalam perjalanan" }).spam).toBe(false);
  });
});
