"use client";
import { ArrowLeft, Check, Copy, Download, OctagonAlert, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Message } from "@/lib/client";
import { extractCode } from "@/lib/extract";
import { Avatar } from "./avatar";


// CSP memblokir semua permintaan jaringan dari isi email (termasuk tracking pixel).
// Gambar hanya boleh dari proxy milik sendiri (origin ini), tidak pernah langsung dari pengirim.
const frame = (html: string, origin: string) =>
  `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: ${origin}; style-src 'unsafe-inline'"><style>body{font:14px system-ui;margin:12px;color:#111;background:#fff;word-break:break-word}img{max-width:100%}</style>${html}`;

type Props = {
  message: Message; token: string; starred: boolean; spam: boolean; spamReason: string | null;
  onStar(): void; onSpam(): void; onBack(): void; onDelete(): void; onError(e: unknown): void;
};

export function MessageView({ message: m, token, starred, spam, spamReason, onStar, onSpam, onBack, onDelete, onError }: Props) {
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
    <article className="msg-in">
      <div className="flex h-12 items-center gap-1 border-b border-white/40 px-2 dark:border-white/10">
        <button className="icon-btn" onClick={onBack} aria-label="Kembali ke kotak masuk"><ArrowLeft size={18} /></button>
        <button className="icon-btn" onClick={onSpam} aria-label={spam ? "Bukan spam" : "Laporkan spam"} title={spam ? "Bukan spam" : "Laporkan spam"}><OctagonAlert size={18} /></button>
        <button className="icon-btn" onClick={onDelete} aria-label="Hapus"><Trash2 size={18} /></button>
        <span className="ml-auto mr-2 hidden rounded-full border border-white/50 px-3 py-1 text-xs text-slate-600 sm:inline dark:border-white/15 dark:text-slate-300">Hanya terima</span>
      </div>
      <div className="space-y-4 p-4 sm:p-6">
        {spam && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-400/15 px-4 py-3 text-sm">
            <OctagonAlert size={16} className="shrink-0 text-amber-600" />
            <span className="flex-1">Email ini ada di Spam{spamReason ? ` (${spamReason})` : ""}. Jangan klik tautan atau buka lampiran.</span>
            <button className="btn !px-3 !py-1.5" onClick={onSpam}>Bukan spam</button>
          </div>
        )}
        <div className="flex items-start gap-3">
          <h3 className="flex-1 text-xl font-semibold break-words sm:text-2xl">{m.subject || "(tanpa subjek)"}</h3>
          <button className="icon-btn shrink-0" onClick={onStar} aria-label={starred ? "Hapus bintang" : "Beri bintang"} aria-pressed={starred}>
            <Star size={18} className={starred ? "fill-amber-400 text-amber-400" : ""} />
          </button>
        </div>
        <div className="flex items-center gap-3">
          <Avatar from={m.from} fromName={m.fromName} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate"><span className="font-semibold">{m.fromName || m.from}</span>{m.fromName && <span className="text-sm text-slate-600 dark:text-slate-300"> &lt;{m.from}&gt;</span>}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">kepada saya</p>
          </div>
          <time className="shrink-0 text-right text-xs text-slate-600 dark:text-slate-300">{new Date(m.receivedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time>
        </div>
        {code && !spam && !m.loading && (
          <button className="btn btn-primary w-full text-base sm:w-auto" onClick={copyCode} aria-label={`Salin kode ${code}`}>
            {copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Kode disalin" : `Salin kode ${code}`}
          </button>
        )}
        {m.loading ? (
          <div className="space-y-3 py-2" aria-busy="true" aria-label="Memuat email">
            <div className="skel-line w-11/12" /><div className="skel-line w-full" /><div className="skel-line w-4/5" /><div className="skel-line w-2/3" />
          </div>
        ) : m.html ? (
          <iframe title="Isi email" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={frame(m.html, location.origin)} className="h-[28rem] w-full rounded-2xl border border-white/60 bg-white shadow-inner dark:border-white/10" />
        ) : (
          <pre className="font-sans text-sm break-words whitespace-pre-wrap">{m.text}</pre>
        )}
        {m.html.includes("/api/v1/img?") && (
          <p className="text-xs text-slate-600 dark:text-slate-300">Gambar dimuat lewat server kami, jadi alamat IP Anda tidak terlihat pengirim.</p>
        )}
        {m.attachments.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-amber-600">Lampiran tidak dipindai virus. Buka hanya jika Anda percaya pengirimnya.</p>
            {m.attachments.map((a) => (
              <button key={a.id} className="btn w-full sm:w-auto" onClick={() => download(a.id, a.filename)}><Download size={14} />{a.filename} ({Math.ceil(a.size / 1024)} KB)</button>
            ))}
          </div>
        )}
        <p className="rounded-2xl border border-dashed border-white/60 px-4 py-3 text-center text-sm text-slate-600 dark:border-white/15 dark:text-slate-300">
          Alamat ini hanya menerima email, jadi balasan tidak tersedia.
        </p>
      </div>
    </article>
  );
}
