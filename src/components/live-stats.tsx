"use client";
import { Activity, Globe, Inbox, Mail, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { supabase } from "@/lib/realtime";
import type { PublicStats } from "@/lib/server/stats";
import { CountUp, Reveal } from "./motion";

function Spark({ data, color }: { data: number[]; color: string }) {
  const w = 120, h = 36, max = Math.max(1, ...data);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, h - 3 - (v / max) * (h - 8)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-full" aria-hidden>
      <defs><linearGradient id={`g${color}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {pts.length > 1 && <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#g${color})`} />}
      {pts.length > 1 && <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="spark-line" />}
    </svg>
  );
}

// Fokus: hanya angka agregat. "Online sekarang" memakai Realtime Presence tanpa menyimpan data apa pun.
export function LiveStats({ initial }: { initial: PublicStats | null }) {
  const [s, setS] = useState<PublicStats | null>(initial);
  const [online, setOnline] = useState(0);

  useEffect(() => {
    let stop = false;
    const load = () => { if (!document.hidden) api<PublicStats>("/stats").then((d) => !stop && setS(d)).catch(() => {}); };
    load();
    const t = setInterval(load, 10000);
    document.addEventListener("visibilitychange", load);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const key = crypto.randomUUID();
    const ch = supabase.channel("site-presence", { config: { presence: { key } } });
    ch.on("presence", { event: "sync" }, () => setOnline(Object.keys(ch.presenceState()).length))
      .subscribe((st) => { if (st === "SUBSCRIBED") void ch.track({ at: Date.now() }); });
    return () => { void supabase?.removeChannel(ch); };
  }, []);

  if (!s) return null;
  const days = s.daily.slice(-14);
  const tiles = [
    { label: "Online sekarang", v: online, icon: Users, live: true, spark: null },
    { label: "Inbox dibuat", v: s.mailboxes_created, icon: Inbox, sub: `+${s.mailboxes_24h} dalam 24 jam`, spark: { d: days.map((x) => x.mailboxes), c: "#0ea5e9" } },
    { label: "Email diterima", v: s.emails_received, icon: Mail, sub: `+${s.emails_24h} dalam 24 jam`, spark: { d: days.map((x) => x.emails), c: "#14b8a6" } },
    { label: "Inbox aktif", v: s.active_mailboxes, icon: Activity, sub: `${s.domains} domain aktif`, spark: null },
  ];
  return (
    <section aria-labelledby="stat-h" className="mt-16">
      <Reveal>
        <div className="mb-4 flex items-center justify-between">
          <h2 id="stat-h" className="flex items-center gap-2 text-xl font-bold"><Globe size={20} />Statistik langsung</h2>
          <span className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><span className="live-dot" />Live · diperbarui tiap 10 detik</span>
        </div>
      </Reveal>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <Reveal key={t.label} delay={i * 80}>
            <div className="card h-full !p-4">
              <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><t.icon size={16} />{t.label}{t.live && <span className="live-dot" />}</p>
              <p className="mt-1 text-3xl font-bold"><CountUp value={t.v} /></p>
              {t.sub && <p className="text-xs text-slate-600 dark:text-slate-300">{t.sub}</p>}
              {t.spark && <div className="mt-2"><Spark data={t.spark.d} color={t.spark.c} /></div>}
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-slate-600 dark:text-slate-300">Hanya angka agregat. Tidak ada alamat, isi email, atau data pengunjung yang disimpan di sini.</p>
    </section>
  );
}
