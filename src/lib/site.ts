export const SITE_NAME = "TempMail";
export const SITE_DESC = "Buat alamat email sementara secara instan tanpa registrasi. Inbox realtime, tanpa batas waktu, aman dari spam dan pelacak.";
export const siteUrl = () =>
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
