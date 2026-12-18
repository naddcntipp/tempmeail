import { NextResponse } from "next/server";
import { adapters, InboundError } from "@/lib/providers";
import { db } from "@/lib/server/db";
import { ingest } from "@/lib/server/ingest";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const adapter = Object.hasOwn(adapters, provider) ? adapters[provider] : undefined;
  if (!adapter) return NextResponse.json({ ok: false }, { status: 404 });

  let status = 200;
  let detail = "stored";
  try {
    const message = await adapter(req);
    if ((await ingest(message)).duplicate) detail = "duplicate";
  } catch (e) {
    status = e instanceof InboundError ? e.status : 500;
    detail = e instanceof Error ? e.message : "error";
    if (status === 500) console.error(e);
  }
  // Request tanpa signature sah tidak dicatat agar tabel log tidak bisa dibanjiri.
  if (status !== 401) await db().from("email_provider_logs").insert({ provider, outcome: String(status), detail: detail.slice(0, 300) });
  return NextResponse.json({ ok: status === 200, detail: status === 500 ? "internal" : detail }, { status });
}
