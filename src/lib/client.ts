export type Box = { address: string; createdAt: string; expiresAt: string | null; channel: string; token: string };
export type Summary = { id: string; from: string; fromName: string | null; subject: string; preview: string; receivedAt: string; read: boolean; starred: boolean; spam: boolean; spamReason: string | null };
export type Message = Omit<Summary, "preview" | "read" | "starred" | "spam" | "spamReason"> & {
  text: string; html: string; loading?: boolean; attachments: { id: string; filename: string; size: number }[];
};
export type Domain = { id: string; name: string; isDefault: boolean };

export class RequestError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export async function api<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (init.body) headers.set("content-type", "application/json");
  const res = await fetch(`${path.startsWith("/admin") ? "/api" : "/api/v1"}${path}`, { ...init, headers, cache: "no-store" });
  const json = await res.json().catch(() => null);
  if (!json?.ok) throw new RequestError(json?.error?.code ?? "NETWORK", json?.error?.message ?? "Gagal terhubung ke server");
  return json.data as T;
}
