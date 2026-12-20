import { ApiError, rateLimit, route } from "@/lib/server/api";

// Logo pengirim diambil server-side dari penyedia favicon tetap, jadi browser pengguna tidak
// menghubungi pihak ketiga. Hanya nama domain yang dikirim.
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const SOURCES = (d: string) => [
  `https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&url=${encodeURIComponent(`http://${d}`)}&size=128`,
  `https://icons.duckduckgo.com/ip3/${d}.ico`,
];

export const GET = route(async (req) => {
  await rateLimit(req, "logo", 300, 60);
  const d = (new URL(req.url).searchParams.get("d") ?? "").toLowerCase();
  if (!DOMAIN.test(d)) throw new ApiError(400, "BAD_REQUEST", "Domain tidak valid");
  for (const src of SOURCES(d)) {
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(4000), redirect: "follow" });
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!res.ok || !/^image\/(png|jpe?g|gif|webp|x-icon|vnd\.microsoft\.icon)$/.test(type)) continue;
      const body = new Uint8Array(await res.arrayBuffer());
      if (body.length < 100 || body.length > 200_000) continue;
      return new Response(body, { headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400" } });
    } catch { /* coba sumber berikutnya */ }
  }
  // Cache hasil "tidak ada" agar tidak mengulang permintaan.
  return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
});
