"use client";
import { Bell, BellOff, Check, Clock, Copy, Inbox, Link2, Pencil, Plus, RefreshCw, Shuffle, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { extractCode } from "@/lib/extract";
import { supabase } from "@/lib/realtime";
import { api, RequestError, type Box, type Domain, type Message, type Summary } from "@/lib/client";
import { MailClient, type Patch } from "./mail-client";

const KEY = "tempmail.boxes";
const SOUND = "tempmail.sound";
const HISTORY = 10; // inbox lama yang masih diingat di perangkat ini
const NAME_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";
const rnd = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const randomName = () => Array.from({ length: 10 }, () => NAME_CHARS[rnd(NAME_CHARS.length)]).join("");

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
  const [sound, setSound] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);
  const cache = useRef(new Map<string, Message>());
  const inflight = useRef(new Map<string, Promise<Message>>());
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
      setBoxes(alive.slice(0, HISTORY));
      setActive(alive[0]?.token ?? "");
    } catch {}
    setReady(true);
    // Buka inbox yang sama di perangkat lain lewat tautan (token ada di bagian # sehingga tidak dikirim ke server).
    const link = location.hash.match(/^#inbox=([\w-]{43})$/)?.[1];
    if (link) {
      auto.current = true;
      history.replaceState(null, "", location.pathname + location.search);
      api<Box>("/mailboxes/me", link).then((b) => {
        setBoxes((prev) => [{ ...b, token: link }, ...prev.filter((x) => x.token !== link)].slice(0, HISTORY));
        setActive(link);
        notify("Inbox dibuka di perangkat ini");
      }).catch((e) => { auto.current = false; fail(e); });
    }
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
        const added = list.filter((m) => !prev.has(m.id) && !m.spam);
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
    cache.current.clear(); inflight.current.clear();
    if (!token || !channelKey) return;
    void refresh();
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, 8000);
    const onVis = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    const channel = supabase?.channel(channelKey)
      .on("broadcast", { event: "new-email" }, () => { notify("Email baru masuk"); void refresh(); })
      .subscribe();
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
    setBoxes((prev) => [b, ...prev].slice(0, HISTORY));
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

  // Hapus inbox ini beserta emailnya, lalu langsung dibuatkan inbox baru (tetap satu per perangkat).
  const removeBox = () => {
    if (!confirm(`Hapus ${box?.address} beserta semua emailnya? Inbox baru akan dibuat.`)) return;
    void run(async () => {
      await api("/mailboxes/me", token, { method: "DELETE" });
      const b = await api<Box>("/mailboxes", undefined, { method: "POST", body: "{}" });
      setBoxes((prev) => [b, ...prev.filter((x) => x.token !== token)].slice(0, HISTORY)); setActive(b.token); setEditing(false); setOpen(null);
    });
  };

  // Pindah ke inbox lain. Tiap alamat punya inbox sendiri, jadi tampilan inbox ikut berganti.
  const adopt = (b: Box) => {
    setBoxes((prev) => [b, ...prev.filter((x) => x.token !== b.token)].slice(0, HISTORY));
    setActive(b.token); setEditing(false); setOpen(null);
  };

  // Acak username dan domain: alamat baru dengan inbox kosong.
  const shuffle = () => run(async () => {
    const cur = box?.address.split("@")[1];
    for (let i = 0; i < 4; i++) {
      const pool = domains.filter((d) => d.name !== cur);
      const list = pool.length ? pool : domains;
      try {
        adopt(await api<Box>("/mailboxes", undefined, { method: "POST", body: JSON.stringify({ localPart: randomName(), domainId: list[rnd(list.length)].id }) }));
        notify("Alamat baru, inbox baru");
        return;
      } catch (e) {
        if (!(e instanceof RequestError && e.code === "TAKEN")) throw e;
      }
    }
    throw new Error("Gagal mengacak alamat, coba lagi");
  });

  // Ambil isi email sekali; permintaan yang sedang berjalan dipakai bersama.
  const load = (id: string) => {
    const hit = inflight.current.get(id);
    if (hit) return hit;
    const pr = api<Message>(`/messages/${id}`, token).then((m) => { cache.current.set(id, m); return m; })
      .finally(() => inflight.current.delete(id));
    inflight.current.set(id, pr);
    return pr;
  };
  // Disentuh/di-hover = mulai mengambil lebih awal, jadi saat diklik isinya sudah siap.
  const prefetch = (id: string) => { if (token && !cache.current.has(id)) load(id).catch(() => {}); };

  // Buka langsung: kerangka email tampil seketika dari ringkasan, isinya menyusul.
  const read = (id: string) => {
    const s = mails?.find((x) => x.id === id);
    const cached = cache.current.get(id);
    setOpen(cached ?? { id, from: s?.from ?? "", fromName: s?.fromName ?? null, subject: s?.subject ?? "", receivedAt: s?.receivedAt ?? new Date().toISOString(),
      text: s?.preview ?? "", html: "", loading: true, attachments: [] });
    setMails((m) => m?.map((x) => (x.id === id ? { ...x, read: true } : x)) ?? m);
    if (!cached) load(id).then((full) => setOpen((cur) => (cur?.id === id ? full : cur))).catch((e) => { setOpen(null); fail(e); });
  };

  const removeMany = (ids: string[]) => run(async () => {
    await Promise.all(ids.map((id) => api(`/messages/${id}`, token, { method: "DELETE" })));
    ids.forEach((id) => cache.current.delete(id));
    setOpen(null);
    await refresh();
  });

  // Bintang/Spam disimpan di server. Tampilan diperbarui dulu (optimistic), lalu disinkronkan.
  const patchMails = async (ids: string[], patch: Patch) => {
    setMails((m) => m?.map((x) => (ids.includes(x.id) ? { ...x, ...patch } : x)) ?? m);
    try {
      await Promise.all(ids.map((id) => api(`/messages/${id}`, token, { method: "PATCH", body: JSON.stringify(patch) })));
      if (patch.spam !== undefined) notify(patch.spam ? "Dipindah ke Spam" : "Dipindah ke Kotak masuk");
    } catch (e) { fail(e); await refresh(); }
  };

  const copyLink = () => navigator.clipboard.writeText(`${location.origin}/#inbox=${token}`)
    .then(() => notify("Tautan disalin. Siapa pun yang punya tautan ini bisa membaca inbox, jangan dibagikan."), fail);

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
    const dom = domains.find((d) => d.id === editDomain) ?? domains[0];
    const name = editName.trim().toLowerCase();
    if (!dom || !name) return;
    const address = `${name}@${dom.name}`;
    if (address === box?.address) { setEditing(false); return; }
    // Alamat yang pernah dipakai di perangkat ini: kembalikan inbox-nya beserta isinya.
    const old = boxes.find((b) => b.address === address);
    if (old) { adopt(old); notify("Inbox alamat ini dikembalikan"); return; }
    adopt(await api<Box>("/mailboxes", undefined, { method: "POST", body: JSON.stringify({ localPart: name, domainId: dom.id }) }));
    notify("Alamat baru, inbox baru");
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
                <button className="btn" aria-label="Salin tautan untuk perangkat lain" title="Buka inbox ini di perangkat lain" onClick={copyLink}><Link2 size={16} /></button>
                              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {!unlimited && <span className={`flex items-center gap-1 ${left ? "text-emerald-600" : "text-rose-500"}`}><Clock size={14} />{left ? `Aktif ${clock}` : "Kedaluwarsa"}</span>}
              {!unlimited && <button className="btn" onClick={extend} disabled={busy || !left}>Perpanjang</button>}
              <button className="btn" onClick={shuffle} disabled={busy || !domains.length}><Shuffle size={14} />Acak</button>
              <button className="btn" onClick={startEdit} disabled={busy || editing || !domains.length}><Pencil size={14} />Custom</button>
              <button className="btn" onClick={removeBox} disabled={busy}><Trash2 size={14} />Hapus</button>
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
        <MailClient mails={mails} fresh={fresh} sound={sound} open={open} token={box.token} busy={busy}
          onToggleSound={toggleSound} onRefresh={() => void refresh()} onOpen={read} onPrefetch={prefetch} onClose={() => setOpen(null)}
          onDelete={(ids) => void removeMany(ids)} onPatch={(ids, patch) => void patchMails(ids, patch)} onCopyCode={copyText} onError={fail} />
      )}
      {toast && <div role="status" className="fixed inset-x-4 bottom-4 z-10 mx-auto max-w-sm card !rounded-2xl !py-3 text-center text-sm font-medium">{toast}</div>}
    </main>
  );
}
