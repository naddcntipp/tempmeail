import { NextResponse } from "next/server";
import { ApiError, rateLimit, route } from "@/lib/server/api";
import { getPublicStats } from "@/lib/server/stats";

export const GET = route(async (req) => {
  await rateLimit(req, "stats", 60, 60);
  const data = await getPublicStats();
  if (!data) throw new ApiError(503, "UNAVAILABLE", "Statistik belum tersedia");
  // Boleh di-cache CDN beberapa detik: angka agregat, bukan data pribadi.
  return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } });
});
