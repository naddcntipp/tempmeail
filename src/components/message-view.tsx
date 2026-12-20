"use client";
import { ArrowLeft, Check, Copy, Download, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Message } from "@/lib/client";
import { extractCode } from "@/lib/extract";

// CSP memblokir semua permintaan jaringan dari isi email (termasuk tracking pixel).
const frame = (html: string) =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{font:14px system-ui;margin:12px;color:#111;background:#fff;word-break:break-word}img{max-width:100%}</style>${html}`;

type Props = { message: Message; token: string; onBack(): void; onDelete(): void; onError(e: unknown): void };

export function MessageView({ message: m, token, onBack, onDelete, onError }: Props) {
  const code = extractCode(`${m.subject} ${m.text}`);
  const [copied, setCopied] = useState(false);
  const copyCode = () => code && navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, onError);

  async function download(id: string, filename: string) {
    try {
      const res = await fetch(`/api/v1/messages/${m.id}/attachments/${id}`, { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("Gagal mengunduh lampiran");
      const href = URL.createObjectURL(await res.blob());
      Object.assign(document.createElement("a"), { href, download: filename }).click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) { onError(e); }
  }

  return (
    <article className="space-y-3">
      <div className="flex justify-between">
        <button className="btn" onClick={onBack}><ArrowLeft size={14} />Kembali</button>
        <button className="btn" onClick={onDelete}><Trash2 size={14} />Hapus</button>
      </div>
      {code && (
        <button className="btn btn-primary w-full text-base" onClick={copyCode} aria-label={`Salin kode ${code}`}>
          {copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Kode disalin" : `Salin kode ${code}`}
        </button>
      )}
      <h3 className="text-lg font-semibold break-words">{m.subject || "(tanpa subjek)"}</h3>
      <p className="text-sm break-all text-slate-600 dark:text-slate-300">{m.fromName} &lt;{m.from}&gt; · {new Date(m.receivedAt).toLocaleString("id-ID")}</p>
      {m.html ? (
        <iframe title="Isi email" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={frame(m.html)} className="h-96 w-full rounded-2xl border border-white/60 bg-white shadow-inner dark:border-white/10" />
      ) : (
        <pre className="font-sans text-sm break-words whitespace-pre-wrap">{m.text}</pre>
      )}
      {m.attachments.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-amber-600">Lampiran tidak dipindai virus. Buka hanya jika Anda percaya pengirimnya.</p>
          {m.attachments.map((a) => (
            <button key={a.id} className="btn w-full" onClick={() => download(a.id, a.filename)}><Download size={14} />{a.filename} ({Math.ceil(a.size / 1024)} KB)</button>
          ))}
        </div>
      )}
    </article>
  );
}
