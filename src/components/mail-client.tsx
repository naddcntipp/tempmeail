"use client";
import { Bell, BellOff, Copy, Inbox, MailOpen, OctagonAlert, RefreshCw, Search, Star, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Message, Summary } from "@/lib/client";
import { initialOf, toneOf } from "@/lib/avatar";
import { extractCode } from "@/lib/extract";
import { MessageView } from "./message-view";

type Folder = "inbox" | "unread" | "starred" | "spam";
export type Patch = { starred?: boolean; spam?: boolean };
type Props = {
  mails: Summary[] | null; fresh: Set<string>; live: boolean; sound: boolean; open: Message | null;
  token: string; busy: boolean;
  onToggleSound(): void; onRefresh(): void; onOpen(id: string): void; onClose(): void;
  onDelete(ids: string[]): void; onPatch(ids: string[], patch: Patch): void; onCopyCode(code: string): void; onError(e: unknown): void;
};

function when(iso: string) {
  const d = new Date(iso), n = new Date();
  if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  if (d.getFullYear() === n.getFullYear()) return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function MailClient(p: Props) {
  const [folder, setFolder] = useState<Folder>("inbox");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());

  const all = p.mails ?? [];
  const good = all.filter((m) => !m.spam);
  const counts = { inbox: good.length, unread: good.filter((m) => !m.read).length, starred: good.filter((m) => m.starred).length, spam: all.length - good.length };
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter((m) =>
      (folder === "spam" ? m.spam : !m.spam && (folder === "inbox" || (folder === "unread" ? !m.read : m.starred))) &&
      (!term || `${m.fromName ?? ""} ${m.from} ${m.subject} ${m.preview}`.toLowerCase().includes(term)));
  }, [all, folder, q]);
  const cur = p.open ? all.find((m) => m.id === p.open!.id) : undefined;

  // Buang pilihan yang emailnya sudah tidak ada atau tidak tampil.
  useEffect(() => { setSel((s) => { const ok = new Set(shown.map((m) => m.id)); const n = new Set([...s].filter((i) => ok.has(i))); return n.size === s.size ? s : n; }); }, [shown]);

  const allSel = shown.length > 0 && shown.every((m) => sel.has(m.id));
  const flip = (id: string) => setSel((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const nav: [Folder, string, typeof Inbox, number][] = [["inbox", "Kotak masuk", Inbox, counts.inbox], ["unread", "Belum dibaca", MailOpen, counts.unread], ["starred", "Berbintang", Star, counts.starred], ["spam", "Spam", OctagonAlert, counts.spam]];

  return (
    <section className="card !p-0 overflow-hidden">
      <div className="flex flex-col lg:flex-row">
        <nav className="flex gap-1 overflow-x-auto p-2 lg:w-56 lg:shrink-0 lg:flex-col lg:p-3" aria-label="Folder">
          {nav.map(([id, label, Icon, n]) => (
            <button key={id} onClick={() => { setFolder(id); p.onClose(); }} aria-current={folder === id}
              className={`nav-item ${folder === id ? "active" : ""}`}>
              <Icon size={16} /><span className="flex-1 text-left whitespace-nowrap">{label}</span>
              {n > 0 && <span className={`text-xs ${id === "unread" ? "font-bold" : ""}`}>{n}</span>}
            </button>
          ))}
          <p className="mt-2 hidden px-3 text-xs text-slate-600 lg:block dark:text-slate-300">Hanya menerima email. Membalas dan mengirim tidak tersedia.</p>
        </nav>

        <div className="min-w-0 flex-1 border-t border-white/40 lg:border-t-0 lg:border-l dark:border-white/10">
          {p.open ? (
            <MessageView message={p.open} token={p.token} starred={!!cur?.starred} spam={!!cur?.spam} spamReason={cur?.spamReason ?? null}
              onStar={() => p.onPatch([p.open!.id], { starred: !cur?.starred })} onSpam={() => p.onPatch([p.open!.id], { spam: !cur?.spam })}
              onBack={p.onClose} onDelete={() => p.onDelete([p.open!.id])} onError={p.onError} />
          ) : (
            <>
              <div className="flex items-center gap-2 p-2 sm:p-3">
                <label className="search relative min-w-0 flex-1">
                  <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 opacity-60" />
                  <input className="field w-full !pl-9" placeholder="Cari email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari email" />
                </label>
                {p.live && <span className="hidden items-center gap-1.5 text-xs text-emerald-600 sm:flex dark:text-emerald-300"><span className="live-dot" />Live</span>}
                <button className="btn !px-3" onClick={p.onToggleSound} aria-label={p.sound ? "Matikan bunyi" : "Nyalakan bunyi"} aria-pressed={p.sound}>{p.sound ? <Bell size={15} /> : <BellOff size={15} />}</button>
                <button className="btn !px-3" onClick={p.onRefresh} aria-label="Refresh"><RefreshCw size={15} /></button>
              </div>
              <div className="flex h-11 items-center gap-3 border-y border-white/40 px-3 dark:border-white/10">
                <input type="checkbox" className="chk" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(shown.map((m) => m.id)))} aria-label="Pilih semua" />
                {sel.size > 0 ? (
                  <>
                    <span className="text-sm">{sel.size} dipilih</span>
                    <button className="btn !px-3 !py-1.5" onClick={() => p.onDelete([...sel])} disabled={p.busy}><Trash2 size={14} />Hapus</button>
                    <button className="btn !px-3 !py-1.5" onClick={() => { p.onPatch([...sel], { spam: folder !== "spam" }); setSel(new Set()); }} disabled={p.busy}>
                      <OctagonAlert size={14} />{folder === "spam" ? "Bukan spam" : "Laporkan spam"}
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-sm text-slate-600 dark:text-slate-300">{shown.length ? `${shown.length} email` : ""}</span>
                    {folder === "spam" && shown.length > 0 && !q && (
                      <button className="btn !ml-auto !px-3 !py-1.5" disabled={p.busy}
                        onClick={() => { if (confirm("Hapus semua email di Spam selamanya?")) p.onDelete(shown.map((m) => m.id)); }}>
                        <Trash2 size={14} />Kosongkan spam
                      </button>
                    )}
                  </>
                )}
              </div>
              {p.mails === null ? (
                <div className="space-y-2 p-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12" />)}</div>
              ) : shown.length === 0 ? (
                <div className="px-4 py-16 text-center text-slate-600 dark:text-slate-300">
                  <Inbox size={36} className="mx-auto mb-3 opacity-50" />
                  {q ? "Tidak ada email yang cocok." : folder === "spam" ? "Tidak ada spam. Bagus!" : folder === "starred" ? "Belum ada email berbintang." : folder === "unread" ? "Semua email sudah dibaca." : "Menunggu email masuk…"}
                </div>
              ) : (
                <ul>
                  {shown.map((m) => {
                    const code = extractCode(`${m.subject} ${m.preview}`);
                    return (
                      <li key={m.id} className={`mail-line ${m.read ? "read" : ""} ${sel.has(m.id) ? "selected" : ""} ${p.fresh.has(m.id) ? "mail-new" : ""}`}>
                        <input type="checkbox" className="chk hidden sm:block" checked={sel.has(m.id)} onChange={() => flip(m.id)} aria-label="Pilih email" />
                        <span className={`avatar sm:hidden ${toneOf(m.from)}`}>{initialOf(m)}</span>
                        <button className="star" onClick={() => p.onPatch([m.id], { starred: !m.starred })} aria-label={m.starred ? "Hapus bintang" : "Beri bintang"} aria-pressed={m.starred}>
                          <Star size={16} className={m.starred ? "fill-amber-400 text-amber-400" : ""} />
                        </button>
                        <button className="min-w-0 flex-1 text-left sm:flex sm:items-center sm:gap-4" onClick={() => p.onOpen(m.id)}>
                          <span className={`block truncate sm:w-44 sm:shrink-0 ${m.read ? "" : "font-bold"}`}>{m.fromName || m.from}</span>
                          <span className="block min-w-0 truncate sm:flex-1">
                            <span className={m.read ? "" : "font-bold"}>{m.subject || "(tanpa subjek)"}</span>
                            <span className="text-slate-600 dark:text-slate-300"> — {m.preview}</span>
                          </span>
                        </button>
                        {code && !m.spam && <button className="code-chip" onClick={() => p.onCopyCode(code)} aria-label={`Salin kode ${code}`}><Copy size={12} />{code}</button>}
                        <time className={`w-14 shrink-0 text-right text-xs sm:text-sm ${m.read ? "text-slate-600 dark:text-slate-300" : "font-bold"}`}>{when(m.receivedAt)}</time>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
