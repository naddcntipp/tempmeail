"use client";
import { Bell, BellOff, Check, Clock, Copy, Inbox, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { extractCode } from "@/lib/extract";
import { supabase } from "@/lib/realtime";
import { api, RequestError, type Box, type Domain, type Message, type Summary } from "@/lib/client";
import { MessageView } from "./message-view";

const KEY = "tempmail.boxes";
const SOUND = "tempmail.sound";

function beep() {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const ctx = new C();
    [880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.12;
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.start(t); o.stop(t + 0.2);
    });
    setTimeout(() => void ctx.close(), 700);
  } catch {}
}

export function TempMail() {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [active, setActive] = useState("");
  const [domains, setDomains] = useState<Domain[]>([]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDomain, setEditDomain] = useState("");
  const [mails, setMails] = useState<Summary[] | null>(null);
  const [open, setOpen] = useState<Message | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(0);
  const [live, setLive] = useState(false);
  const [sound, setSound] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);
  const baseTitle = useRef("");
  const soundRef = useRef(false);
  const box = boxes.find((b) => b.token === active);
  const token = box?.token;
  const channelKey = box?.channel;

  const notify = useCallback((s: string) => { setToast(s); setTimeout(() => setToast(""), 3000); }, []);
  const fail = useCallback((e: unknown) => notify(e instanceof Error ? e.message : "Terjadi kesalahan"), [notify]);

  const drop = useCallback((tok: string) => {
    setBoxes((prev) => prev.filter((b) => b.token !== tok));
    setActive((a) => (a === tok ? "" : a));
    setEditing(false);
  }, []);

  useEffect(() => {
    try {
      const saved: Box[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      const alive = saved.filter((b) => !b.expiresAt || Date.parse(b.expiresAt) > Date.now());
      setBoxes(alive);
      setActive(alive[0]?.token ?? "");
    } catch {}
    setReady(true);
    try { const on = localStorage.getItem(SOUND) === "1"; setSound(on); soundRef.current = on; } catch {}
    baseTitle.current = document.title;
    const back = () => { if (!document.hidden) document.title = baseTitle.current; };
    document.addEventListener("visibilitychange", back);
    api<Domain[]>("/domains").then(setDomains).catch(fail);
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [fail]);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(boxes)); } catch {}
    if (!active && boxes[0]) setActive(boxes[0].token);
  }, [boxes, active, ready]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const list = await api<Summary[]>("/mailboxes/me/messages", token);
      if (seen.current) {
        const prev = seen.current;
        const added = list.filter((m) => !prev.has(m.id));
        if (added.length) {
          setFresh(new Set(added.map((m) => m.id)));
          setTimeout(() => setFresh(new Set()), 4000);
          if (document.hidden) document.title = `(${added.length}) Email baru · ${baseTitle.current}`;
          if (soundRef.current) beep();
        }
      }
      seen.current = new Set(list.map((m) => m.id));
      setMails(list);
    } catch (e) {
      if (e instanceof RequestError && e.code === "EXPIRED") drop(token);
      fail(e);
    }
  }, [token, drop, fail]);

  // Realtime broadcast, dengan polling 8 detik sebagai cadangan.
  useEffect(() => {
    setMails(null);
    setOpen(null);
    seen.current = null;
    setLive(false);
    if (!token || !channelKey) return;
    void refresh();
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, 8000);
    const onVis = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    const channel = supabase?.channel(channelKey)
      .on("broadcast", { event: "new-email" }, () => { notify("Email baru masuk"); void refresh(); })
      .subscribe((st) => setLive(st === "SUBSCRIBED"));
    return () => { clearInterval(poll); document.removeEventListener("visibilitychange", onVis); if (channel) void supabase?.removeChannel(channel); };
  }, [token, channelKey, refresh, notify]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try { await task(); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const create = () => run(async () => {
    const b = await api<Box>("/mailboxes", undefined, {
      method: "POST", body: "{}",
    });
    setBoxes((prev) => [b, ...prev]);
    setActive(b.token);
    setEditing(false);
  });

  // Saat web dibuka dan belum ada alamat tersimpan: buat otomatis (username acak, domain default).
  const auto = useRef(false);
  useEffect(() => {
    if (!ready || auto.current || domains.length === 0) return;
    auto.current = true;
    if (boxes.length === 0) void create();
  });

  const extend = () => run(async () => {
    const next = await api<Box>("/mailboxes/me/extend", token, { method: "POST" });
    setBoxes((prev) => prev.map((b) => (b.token === active ? { ...b, expiresAt: next.expiresAt } : b)));
    notify("Masa aktif diperpanjang");
  });

  const removeBox = () => {
    if (!confirm(`Hapus ${box?.address} beserta semua emailnya?`)) return;
    void run(async () => { await api("/mailboxes/me", token, { method: "DELETE" }); drop(token!); });
  };

  const read = (id: string) => run(async () => {
    setOpen(await api<Message>(`/messages/${id}`, token));
    setMails((m) => m?.map((x) => (x.id === id ? { ...x, read: true } : x)) ?? m);
  });

  const removeMail = (id: string) => run(async () => {
    await api(`/messages/${id}`, token, { method: "DELETE" });
    setOpen(null);
    await refresh();
  });

  const copyText = (text: string) => navigator.clipboard.writeText(text).then(() => notify("Kode disalin"), fail);
  const toggleSound = () => {
    const on = !sound;
    setSound(on); soundRef.current = on;
    try { localStorage.setItem(SOUND, on ? "1" : "0"); } catch {}
    if (on) beep();
  };

  const startEdit = () => {
    if (!box) return;
    const [local, host] = box.address.split("@");
    setEditName(local);
    setEditDomain(domains.find((d) => d.name === host)?.id ?? domains[0]?.id ?? "");
    setEditing(true);
  };

  const saveEdit = () => run(async () => {
    const next = await api<Box>("/mailboxes/me", token, {
      method: "PATCH", body: JSON.stringify({ localPart: editName.trim(), domainId: editDomain || undefined }),
    });
    // Token & channel tetap sama, jadi pesan tidak di-reset.
    setBoxes((prev) => prev.map((b) => (b.token === active ? { ...b, address: next.address } : b)));
    setEditing(false);
    notify("Alamat diubah, pesan tetap aman");
  });

  const unlimited = !!box && !box.expiresAt;
  const left = box?.expiresAt ? Math.max(0, Math.floor((Date.parse(box.expiresAt) - now) / 1000)) : 0;
  const clock = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60].map((n) => String(n).padStart(2, "0")).join(":");

  return (
    <main className="space-y-4">
      <section className="card space-y-3">
        {box ? (
          <>
            {editing ? (
              <div className="flex flex-wrap items-center gap-2">
                <input className="field min-w-0 flex-1" aria-label="Username" value={editName} maxLength={32} autoFocus
                  onChange={(e) => setEditName(e.target.value.toLowerCase())}
                  onKeyDown={(e) => { if (e.key === "Enter") void saveEdit(); if (e.key === "Escape") setEditing(false); }} />
                <select className="field" value={editDomain} onChange={(e) => setEditDomain(e.target.value)} aria-label="Domain">
                  {domains.map((d) => <option key={d.id} value={d.id}>@{d.name}</option>)}
                </select>
                <button className="btn btn-primary" aria-label="Simpan" onClick={() => void saveEdit()} disabled={busy || !editName.trim()}><Check size={16} />Simpan</button>
                <button className="btn" aria-label="Batal" onClick={() => setEditing(false)}><X size={16} /></button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <code key={box.address} className="addr addr-in">{box.address}</code>
                <button className="btn btn-primary" aria-label="Salin" onClick={() => navigator.clipboard.writeText(box.address).then(() => notify("Alamat disalin"), fail)}><Copy size={16} /></button>
                <button className="btn" aria-label="Ganti alamat" onClick={startEdit} disabled={!domains.length}><Pencil size={16} /></button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {!unlimited && <span className={`flex items-center gap-1 ${left ? "text-emerald-600" : "text-rose-500"}`}><Clock size={14} />{left ? `Aktif ${clock}` : "Kedaluwarsa"}</span>}
              {!unlimited && <button className="btn" onClick={extend} disabled={busy || !left}>Perpanjang</button>}
              <button className="btn" onClick={removeBox} disabled={busy}><Trash2 size={14} />Hapus</button>
              <button className="btn" onClick={create} disabled={busy || !domains.length}><Plus size={14} />Email baru</button>
              {boxes.length > 1 && (
                <select className="field" value={active} onChange={(e) => { setActive(e.target.value); setEditing(false); }} aria-label="Pindah inbox">
                  {boxes.map((b) => <option key={b.token} value={b.token}>{b.address}</option>)}
                </select>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-3 text-center">
            <p className="text-slate-600 dark:text-slate-300">{domains.length ? "Belum ada alamat aktif." : "Belum ada domain aktif."}</p>
            <button className="btn btn-primary" onClick={create} disabled={busy || !domains.length}><Plus size={16} />Buat email</button>
          </div>
        )}
      </section>

      {box && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold"><Inbox size={18} />Inbox{live && <span className="flex items-center gap-1.5 text-xs font-normal text-emerald-600 dark:text-emerald-300"><span className="live-dot" />Live</span>}</h2>
            <div className="flex gap-2">
              <button className="btn" onClick={toggleSound} aria-label={sound ? "Matikan bunyi" : "Nyalakan bunyi"} aria-pressed={sound}>{sound ? <Bell size={14} /> : <BellOff size={14} />}</button>
              <button className="btn" onClick={() => void refresh()} aria-label="Refresh"><RefreshCw size={14} /></button>
            </div>
          </div>
          {open ? (
            <MessageView message={open} token={box.token} onBack={() => setOpen(null)} onDelete={() => removeMail(open.id)} onError={fail} />
          ) : mails === null ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
          ) : mails.length === 0 ? (
            <p className="py-10 text-center text-slate-600 dark:text-slate-300">Menunggu email masuk…</p>
          ) : (
            <ul className="space-y-1">
              {mails.map((m) => {
                const code = extractCode(`${m.subject} ${m.preview}`);
                return (
                  <li key={m.id} className={`mail-row flex gap-2 ${fresh.has(m.id) ? "mail-new" : ""}`}>
                    <button className="min-w-0 flex-1 text-left" onClick={() => read(m.id)}>
                      <span className="flex justify-between gap-2 text-sm">
                        <span className={`truncate ${m.read ? "" : "font-bold"}`}>{m.fromName || m.from}</span>
                        <time className="shrink-0 text-slate-600 dark:text-slate-300">{new Date(m.receivedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</time>
                      </span>
                      <span className="block truncate">{m.subject || "(tanpa subjek)"}</span>
                      <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{m.preview}</span>
                    </button>
                    {code && <button className="code-chip" onClick={() => copyText(code)} aria-label={`Salin kode ${code}`}><Copy size={12} />{code}</button>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      {toast && <div role="status" className="fixed inset-x-4 bottom-4 z-10 mx-auto max-w-sm card !rounded-2xl !py-3 text-center text-sm font-medium">{toast}</div>}
    </main>
  );
}
