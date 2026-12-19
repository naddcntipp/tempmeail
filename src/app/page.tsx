import { TempMail } from "@/components/temp-mail";
import { ThemeToggle } from "@/components/theme-toggle";

const steps = [
  ["Buat alamat", "Alamat dibuat otomatis. Klik ikon pena untuk mengganti username atau domain."],
  ["Pakai di mana perlu", "Salin alamat untuk pendaftaran atau uji coba."],
  ["Baca di sini", "Email masuk muncul otomatis, lalu terhapus setelah kedaluwarsa."],
];
const perks = [
  ["Tanpa registrasi", "Langsung dipakai dalam hitungan detik."],
  ["Privasi terjaga", "Gambar eksternal dan script di email diblokir."],
  ["Terhapus otomatis", "Data dibersihkan setelah masa retensi."],
];
const faq = [
  ["Bisa untuk mengirim email?", "Tidak. Layanan ini hanya menerima."],
  ["Aman untuk akun penting?", "Jangan. Alamat sementara tidak bisa dipakai memulihkan akun."],
  ["Kalau browser ditutup?", "Inbox tersimpan di browser ini sampai kedaluwarsa. Menghapus data browser menghilangkan aksesnya."],
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4">
      <nav className="flex items-center justify-between py-4">
        <span className="text-lg font-bold">Temp<span className="text-sky-600 dark:text-sky-300">Mail</span></span>
        <ThemeToggle />
      </nav>
      <header className="py-6 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Email sementara, <span className="text-emerald-600 dark:text-emerald-300">instan</span></h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">Lindungi email utama Anda dari spam.</p>
      </header>
      <TempMail />
      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        {steps.map(([t, d], i) => (
          <div key={t} className="card"><p className="font-semibold text-sky-600 dark:text-sky-300">{i + 1}. {t}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{d}</p></div>
        ))}
      </section>
      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        {perks.map(([t, d]) => (
          <div key={t} className="card"><p className="font-semibold text-emerald-600 dark:text-emerald-300">{t}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{d}</p></div>
        ))}
      </section>
      <section className="mt-12 space-y-2">
        <h2 className="text-xl font-bold">FAQ</h2>
        {faq.map(([q, a]) => (
          <details key={q} className="card"><summary className="cursor-pointer font-medium">{q}</summary><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{a}</p></details>
        ))}
      </section>
      <footer className="py-10 text-center text-sm text-slate-600 dark:text-slate-300">Dilarang dipakai untuk spam, phishing, penipuan, atau aktivitas ilegal.</footer>
    </div>
  );
}
