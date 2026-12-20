import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/site";

export const alt = "TempMail — Email sementara instan";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80,
        background: "linear-gradient(135deg,#0c4a6e,#0284c7 55%,#14b8a6)", color: "white" }}>
        <div style={{ fontSize: 36, opacity: 0.85, display: "flex" }}>{SITE_NAME}</div>
        <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.05, marginTop: 24, display: "flex" }}>Email sementara, instan.</div>
        <div style={{ fontSize: 36, marginTop: 28, opacity: 0.9, display: "flex" }}>Tanpa registrasi · Inbox realtime · Aman dari spam</div>
      </div>
    ),
    size,
  );
}
