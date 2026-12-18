import { describe, expect, it } from "vitest";
import { expectedRecords, isVerified, judge } from "../src/lib/dns-records";

describe("dns-records", () => {
  it("menyusun record per provider", () => {
    const cf = expectedRecords("mail.x.com", "tok", "cloudflare");
    expect(cf.filter((r) => r.purpose === "mx")).toHaveLength(3);
    expect(cf.find((r) => r.purpose === "ownership")).toMatchObject({ host: "_tempmail-verify.mail.x.com", expected_value: "tempmail-verify=tok" });
    expect(expectedRecords("x.com", "t", "mailgun").filter((r) => r.purpose === "mx")).toHaveLength(2);
  });
  it("menilai hasil lookup", () => {
    expect(judge("A.Example.com", ["a.example.com."])).toBe("ok");
    expect(judge("a", [])).toBe("missing");
    expect(judge("a", ["b"])).toBe("mismatch");
  });
  it("verified hanya jika ownership dan semua MX ok", () => {
    const r = (purpose: string, status: string) => ({ purpose, status });
    expect(isVerified([r("ownership", "ok"), r("mx", "ok"), r("mx", "ok"), r("spf", "missing")])).toBe(true);
    expect(isVerified([r("ownership", "ok"), r("mx", "ok"), r("mx", "missing")])).toBe(false);
    expect(isVerified([r("ownership", "missing"), r("mx", "ok")])).toBe(false);
    expect(isVerified([r("ownership", "ok")])).toBe(false);
  });
});
