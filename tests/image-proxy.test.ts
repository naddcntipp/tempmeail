import { beforeAll, describe, expect, it } from "vitest";
import { logoDomain } from "../src/lib/avatar";
import { fetchImage, isPublicIp, proxiedUrl, proxyImages, verifyImage } from "../src/lib/server/image-proxy";

beforeAll(() => { process.env.IP_HASH_SECRET = "test-secret-test-secret-test-secret"; });

describe("proxy gambar", () => {
  it("menolak alamat privat dan menerima publik", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) expect(isPublicIp(ip)).toBe(false);
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700::1111"]) expect(isPublicIp(ip)).toBe(true);
  });
  it("menandatangani URL dan menolak yang dimanipulasi", () => {
    const p = new URL(proxiedUrl("https://cdn.example.com/a.png"), "http://x");
    const u = p.searchParams.get("u"), s = p.searchParams.get("s");
    expect(verifyImage(u, s)).toBe("https://cdn.example.com/a.png");
    expect(verifyImage(Buffer.from("http://169.254.169.254/").toString("base64url"), s)).toBeNull();
    expect(verifyImage(u, "0".repeat(64))).toBeNull();
  });
  it("mengalihkan gambar remote, membuang tracking pixel, dan skema asing", () => {
    const out = proxyImages('<p><img src="https://cdn.x.com/logo.png" alt="a" width="120"><img src="https://t.x.com/p.gif" width="1" height="1"><img src="javascript:alert(1)"><img src="data:image/png;base64,AAAA"></p>');
    expect(out).toContain("/api/v1/img?u=");
    expect(out).not.toContain("t.x.com");
    expect(out).not.toContain("javascript:");
    expect(out).toContain("data:image/png");
    expect(out).not.toContain("https://cdn.x.com");
  });
});

describe("logoDomain", () => {
  it("mengambil domain utama dan melewati email pribadi", () => {
    expect(logoDomain("noreply@mail.capcut.com")).toBe("capcut.com");
    expect(logoDomain("a@alight-creative.firebaseapp.com")).toBe("firebaseapp.com");
    expect(logoDomain("x@shop.tokopedia.co.id")).toBe("tokopedia.co.id");
    expect(logoDomain("budi@gmail.com")).toBeNull();
    expect(logoDomain("rusak")).toBeNull();
  });
});

describe("fetchImage (SSRF)", () => {
  it("menolak tujuan internal", async () => {
    for (const u of ["http://127.0.0.1:1/a.png", "http://localhost/a.png", "http://169.254.169.254/latest/meta-data", "http://[::1]/a.png", "http://10.0.0.1/a.png", "ftp://x.com/a.png", "http://example.com:8080/a.png", "http://u:p@example.com/a.png"])
      await expect(fetchImage(u)).rejects.toThrow();
  });
});
