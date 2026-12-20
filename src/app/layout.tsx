import type { Metadata, Viewport } from "next";
import { Spotlight } from "@/components/motion";
import { SITE_DESC, SITE_NAME, siteUrl } from "@/lib/site";
import "./globals.css";

const title = "TempMail — Email sementara instan, tanpa registrasi";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: `%s · ${SITE_NAME}` },
  description: SITE_DESC,
  applicationName: SITE_NAME,
  keywords: ["email sementara", "temp mail", "email temporary", "email sekali pakai", "inbox sementara", "disposable email"],
  authors: [{ name: SITE_NAME }],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  openGraph: { type: "website", locale: "id_ID", siteName: SITE_NAME, url: "/", title, description: SITE_DESC },
  twitter: { card: "summary_large_image", title, description: SITE_DESC },
  formatDetection: { email: false, address: false, telephone: false },
  category: "technology",
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e8f1fb" }, { media: "(prefers-color-scheme: dark)", color: "#070b16" }],
};

const themeScript = `try{document.documentElement.classList.add("js");var t=localStorage.theme;if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}<Spotlight /></body>
    </html>
  );
}
