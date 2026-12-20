import { BellRing, Clock, KeyRound, Layers, Radio, ShieldCheck, Zap } from "lucide-react";
import { LiveStats } from "@/components/live-stats";
import { Logo } from "@/components/logo";
import { Reveal, RotatingWord } from "@/components/motion";
import { TempMail } from "@/components/temp-mail";
import { ThemeToggle } from "@/components/theme-toggle";
import { SITE_DESC, SITE_NAME, siteUrl } from "@/lib/site";
import { getPublicStats } from "@/lib/server/stats";

// Snapshot statis yang dibangun ulang tiap 60 detik; angka live menyusul di browser.
export const revalidate = 60;

const steps = [
  ["Buat alamat", "Alamat dibuat otomatis. Tekan Acak atau Custom untuk alamat lain; tiap alamat punya inbox sendiri."],
  ["Pakai di mana perlu", "Salin alamat untuk pendaftaran atau uji coba."],
  ["Baca di sini", "Email dan kode verifikasi muncul otomatis, tanpa refresh."],
];
const perks = [
  { icon: Zap, t: "Instan", d: "Alamat siap dalam hitungan detik, tanpa daftar." },
  { icon: Radio, t: "Realtime", d: "Email masuk langsung muncul lewat koneksi live." },
  { icon: KeyRound, t: "Salin kode OTP", d: "Kode verifikasi dideteksi, cukup satu klik untuk menyalin." },
  { icon: BellRing, t: "Notifikasi", d: "Judul tab dan bunyi opsional saat ada email baru." },
  { icon: ShieldCheck, t: "Privasi terjaga", d: "Gambar eksternal dan script di email diblokir." },
  { icon: Layers, t: "Multi domain", d: "Pilih domain dan username sendiri, atau biarkan acak." },
];
const faq = [
  ["Bisa untuk mengirim email?", "Tidak. Layanan ini hanya menerima."],
  ["Aman untuk akun penting?", "Jangan. Alamat sementara tidak bisa dipakai memulihkan akun."],
  ["Kalau browser ditutup?", "Inbox tersimpan di browser ini. Menghapus data browser menghilangkan aksesnya."],
  ["Apakah data pengunjung disimpan?", "Statistik hanya berupa angka agregat. Alamat IP tidak disimpan mentah."],
];

export default async function Home() {
  const stats = await getPublicStats();
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebApplication", name: SITE_NAME, url: siteUrl(), description: SITE_DESC, applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any", inLanguage: "id", offers: { "@type": "Offer", price: "0", priceCurrency: "IDR" } },
      { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };
  return (
    <div className="mx-auto max-w-5xl px-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <nav className="flex items-center justify-between py-4">
        <span className="flex items-center gap-2 text-lg font-bold"><Logo size={30} /><span>Temp<span className="text-sky-600 dark:text-sky-300">Mail</span></span></span>
        <ThemeToggle />
      </nav>
      <header className="py-8 text-center">
        <p className="hero-in mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/30 px-3 py-1 text-xs font-medium backdrop-blur dark:border-white/10 dark:bg-white/5"><span className="live-dot" />Realtime · Tanpa registrasi</p>
        <h1 className="hero-in text-4xl font-bold tracking-tight sm:text-6xl" style={{ animationDelay: "80ms" }}>Email sementara,<br /><RotatingWord words={["instan", "aman", "gratis", "tanpa ribet"]} /></h1>
        <p className="hero-in mt-4 text-slate-600 dark:text-slate-300" style={{ animationDelay: "160ms" }}>Lindungi email utama Anda dari spam dan pelacak.</p>
      </header>
      <div className="hero-in" style={{ animationDelay: "240ms" }}><TempMail /></div>

      <LiveStats initial={stats} />

      <section className="mt-16">
        <Reveal><h2 className="mb-4 text-xl font-bold">Kenapa TempMail</h2></Reveal>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {perks.map(({ icon: Icon, t, d }, i) => (
            <Reveal key={t} delay={(i % 3) * 80}>
              <div className="card h-full !p-4 transition-transform duration-300 hover:-translate-y-1">
                <span className="mb-3 grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-sky-400/30 to-teal-400/30"><Icon size={20} className="text-sky-600 dark:text-sky-300" /></span>
                <p className="font-semibold">{t}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <Reveal><h2 className="mb-4 flex items-center gap-2 text-xl font-bold"><Clock size={20} />Cara kerja</h2></Reveal>
        <ol className="steps grid gap-3 sm:grid-cols-3">
          {steps.map(([t, d], i) => (
            <Reveal key={t} delay={i * 120}>
              <li className="card h-full !p-4"><span className="step-num">{i + 1}</span><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{d}</p></li>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="mt-16 space-y-2">
        <Reveal><h2 className="text-xl font-bold">FAQ</h2></Reveal>
        {faq.map(([q, a], i) => (
          <Reveal key={q} delay={i * 60}>
            <details className="card faq !p-4"><summary className="cursor-pointer font-medium">{q}</summary><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{a}</p></details>
          </Reveal>
        ))}
      </section>
      <footer className="py-12 text-center text-sm text-slate-600 dark:text-slate-300">Dilarang dipakai untuk spam, phishing, penipuan, atau aktivitas ilegal.</footer>
    </div>
  );
}
