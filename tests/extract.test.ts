import { describe, expect, it } from "vitest";
import { extractCode } from "../src/lib/extract";

describe("extractCode", () => {
  it("mengambil kode dekat kata kunci", () => {
    expect(extractCode("Kode verifikasi Anda: 482913")).toBe("482913");
    expect(extractCode("Your code is 1234. Do not share")).toBe("1234");
    expect(extractCode("Gunakan kode 123-456 untuk masuk")).toBe("123456");
  });
  it("mengabaikan tahun dan teks tanpa kode", () => {
    expect(extractCode("Selamat datang di 2026")).toBeNull();
    expect(extractCode("Terima kasih sudah mendaftar")).toBeNull();
    expect(extractCode("")).toBeNull();
  });
  it("lebih memilih angka dekat kata kunci", () => {
    expect(extractCode("Pesanan 20260101 ... OTP 7788")).toBe("7788");
  });
});
