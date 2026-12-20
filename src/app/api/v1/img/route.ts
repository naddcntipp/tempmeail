import { ApiError, rateLimit, route } from "@/lib/server/api";
import { fetchImage, verifyImage } from "@/lib/server/image-proxy";

// Proxy gambar email: IP pengguna tidak terlihat pengirim. Hanya URL bertanda tangan yang diterima.
export const GET = route(async (req) => {
  await rateLimit(req, "img", 600, 60);
  const q = new URL(req.url).searchParams;
  const url = verifyImage(q.get("u"), q.get("s"));
  if (!url) throw new ApiError(400, "BAD_REQUEST", "Tautan gambar tidak valid");
  let img;
  try { img = await fetchImage(url); } catch { throw new ApiError(404, "NOT_FOUND", "Gambar tidak tersedia"); }
  return new Response(new Uint8Array(img.body), {
    headers: {
      "Content-Type": img.type, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=86400, s-maxage=604800", "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
});
