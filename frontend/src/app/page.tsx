import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronDown,
  MessageCircle,
  MessageSquare,
  QrCode,
  Send,
  Shield,
  Smartphone,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';

export const metadata = {
  title: 'TECH WSS — WhatsApp Service Enterprise',
  description:
    'Platform enterprise untuk mengelola komunikasi WhatsApp bisnis Anda. Satu platform, semua tim, satu tujuan.',
};

const features = [
  {
    icon: Smartphone,
    title: 'Multi-Device Management',
    desc: 'Hubungkan banyak nomor WhatsApp personal maupun business dan kelola semua dari satu dashboard terpusat.',
  },
  {
    icon: MessageSquare,
    title: 'Inbox Terpusat CS',
    desc: 'Semua percakapan dari berbagai nomor masuk ke satu inbox kolaboratif yang bisa didelegasikan langsung ke agen CS.',
  },
  {
    icon: Send,
    title: 'Campaign Blast',
    desc: 'Kirim pesan massal dengan jeda aman otomatis (throttling) ke ribuan kontak secara terjadwal.',
  },
  {
    icon: Shield,
    title: 'Sistem Tiket Layanan',
    desc: 'Kelola keluhan pelanggan secara terstruktur dengan kategori, prioritas, delegasi agen, tenggat waktu, dan pelacakan SLA.',
  },
  {
    icon: Users,
    title: 'Pengayaan Kontak CRM',
    desc: 'Kelola database kontak lengkap dengan tag warna dinamis, penanda favorit, dan perisai anti-spam (blacklist) otomatis.',
  },
  {
    icon: BarChart3,
    title: 'Analitik Real-Time & Audit',
    desc: 'Pantau kecepatan respons agen, volume pesan harian, audit keamanan operator, dan performa tim secara live.',
  },
];

const benefits = [
  'Setup cepat, tidak perlu keahlian teknis',
  'Integrasi WhatsApp Business & Personal',
  'QR Code pairing yang aman dan mudah',
  'Notifikasi real-time lintas perangkat',
  'Manajemen kontak dengan segmentasi',
  'Template pesan yang bisa dikustomisasi',
];

const steps = [
  {
    step: '01',
    icon: UserPlus,
    title: 'Buat Akun & Masuk',
    desc: 'Daftar secara gratis dalam hitungan detik dan masuk ke dashboard enterprise Anda.',
  },
  {
    step: '02',
    icon: QrCode,
    title: 'Tautkan WhatsApp',
    desc: 'Scan QR Code langsung dari aplikasi WhatsApp di HP Anda untuk menghubungkan perangkat secara aman.',
  },
  {
    step: '03',
    icon: Send,
    title: 'Mulai Komunikasi',
    desc: 'Kirim campaign massal, kelola inbox tim, dan pantau performa real-time dari satu dashboard.',
  },
];

const faqs = [
  {
    q: 'Apakah handphone saya harus selalu aktif dan terhubung ke internet?',
    a: 'Tidak harus terus-menerus terhubung setelah pairing pertama kali sukses. Namun, untuk menjaga stabilitas sesi dan sinkronisasi pesan masuk, kami menyarankan agar perangkat Anda tetap menyala dan terhubung ke internet secara berkala.',
  },
  {
    q: 'Apakah platform ini membutuhkan WhatsApp Business API resmi?',
    a: 'Tidak. Anda bisa menggunakan akun WhatsApp personal maupun WhatsApp Business biasa dengan metode pairing QR Code yang aman dan cepat.',
  },
  {
    q: 'Apakah sistem ini aman dari risiko pemblokiran (banned)?',
    a: 'Kami mengimplementasikan jeda pengiriman otomatis (message throttling) dan opsi spintax/template dinamis untuk mensimulasikan interaksi manusia yang wajar. Meski begitu, kepatuhan terhadap ketentuan layanan WhatsApp tetap wajib diperhatikan oleh pengguna.',
  },
  {
    q: 'Berapa banyak nomor WhatsApp yang bisa saya hubungkan?',
    a: 'Anda bisa menghubungkan banyak nomor WhatsApp sekaligus sesuai dengan kapasitas paket layanan yang Anda pilih. Semua nomor tersebut dapat dipantau dari satu dashboard terpusat.',
  },
  {
    q: 'Bagaimana keamanan data percakapan bisnis kami?',
    a: 'Keamanan data Anda adalah prioritas kami. TECH WSS mengenkripsi lalu lintas data dan tidak menyimpan riwayat chat Anda secara permanen di server kami, melainkan langsung diteruskan ke perangkat Anda.',
  },
];

const roadmapSteps = [
  {
    phase: 'Fase 1',
    title: 'Setup & Integrasi Dasar',
    status: 'Selesai',
    statusColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    items: [
      { name: 'Registrasi Akun Enterprise', desc: 'Daftar dan aktifkan workspace TECH WSS Anda.' },
      { name: 'Pairing Device via QR Code', desc: 'Scan QR Code WhatsApp dari HP untuk menghubungkan nomor.' }
    ]
  },
  {
    phase: 'Fase 2',
    title: 'Manajemen Tim & Kontak',
    status: 'Selesai',
    statusColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    items: [
      { name: 'Import & Segmentasi Kontak', desc: 'Kategorikan nomor pelanggan dengan label kustom.' },
      { name: 'Undang Anggota CS & Atur Role', desc: 'Tambahkan tim dengan kontrol akses agen/admin.' },
      { name: 'Buat Quick Replies & Template', desc: 'Simpan template pesan siap kirim untuk respons cepat.' }
    ]
  },
  {
    phase: 'Fase 3',
    title: 'Kampanye & Layanan Pelanggan',
    status: 'Aktif',
    statusColor: 'bg-amber-50 text-amber-700 border-amber-200',
    items: [
      { name: 'Kirim Broadcast Campaign', desc: 'Kirim pesan massal terjadwal dengan jeda anti-ban.' },
      { name: 'Manajemen Centralized Inbox', desc: 'Balas chat masuk secara kolaboratif antar agen CS.' }
    ]
  },
  {
    phase: 'Fase 4',
    title: 'Analitik & Optimasi',
    status: 'Mendatang',
    statusColor: 'bg-slate-50 text-slate-600 border-slate-200',
    items: [
      { name: 'Evaluasi Performa Laporan', desc: 'Lihat data pesan terkirim, gagal, dan dibaca.' },
      { name: 'Pantau Response Time CS', desc: 'Ukur kecepatan respons tim Anda untuk optimasi layanan.' }
    ]
  }
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white font-sans antialiased">
      {/* ─── Navbar ──────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600">
              <img src="/logo.png" alt="TECH WSS" className="h-8 w-8 rounded-xl object-cover" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-none">TECH WSS</p>
              <p className="text-[10px] text-slate-500 leading-none mt-0.5">Enterprise</p>
            </div>
          </div>
          <nav className="hidden items-center gap-8 md:flex">
            <a href="#how-it-works" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">Cara Kerja</a>
            <a href="#roadmap" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">Roadmap</a>
            <a href="#features" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">Fitur</a>
            <a href="#benefits" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">Keunggulan</a>
            <a href="#faq" className="text-sm text-slate-600 hover:text-slate-900 transition-colors">FAQ</a>
          </nav>
          <Link
            href="/login"
            className="flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
          >
            Masuk
            <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      {/* ─── Hero ────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50 via-white to-white">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-40 -right-40 h-[500px] w-[500px] rounded-full bg-emerald-100/60 blur-3xl" />
        <div className="pointer-events-none absolute top-20 -left-20 h-[300px] w-[300px] rounded-full bg-teal-100/40 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 pt-20 pb-24 text-center sm:px-6 sm:pt-28 sm:pb-32 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <Zap size={12} className="fill-emerald-500 stroke-none" />
            WhatsApp Service Platform
          </span>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Satu Platform untuk Semua{' '}
            <span className="bg-gradient-to-r from-emerald-600 to-teal-500 bg-clip-text text-transparent">
              Komunikasi WhatsApp
            </span>{' '}
            Bisnis Anda
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            TECH WSS menghadirkan manajemen multi-device WhatsApp, campaign blast,
            inbox terpusat, dan analitik real-time — semua dalam satu dashboard enterprise.
          </p>

          <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Link
              href="/login"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-all sm:w-auto"
            >
              Mulai Sekarang
              <ArrowRight size={16} />
            </Link>
            <a
              href="#features"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-8 py-3.5 text-sm font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-all sm:w-auto"
            >
              Lihat Fitur
            </a>
          </div>

          {/* Mock dashboard preview */}
          <div className="mx-auto mt-16 max-w-4xl">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-200/80">
              <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-3">
                <div className="h-3 w-3 rounded-full bg-red-400" />
                <div className="h-3 w-3 rounded-full bg-amber-400" />
                <div className="h-3 w-3 rounded-full bg-emerald-400" />
                <p className="ml-4 text-xs text-slate-400">localhost:3000/dashboard</p>
              </div>
              <div className="grid grid-cols-4 gap-0 divide-x divide-slate-100">
                {/* Sidebar preview */}
                <div className="hidden bg-white p-4 sm:block">
                  <div className="mb-4 flex items-center gap-2 pb-3 border-b border-slate-100">
                    <div className="h-7 w-7 rounded-lg bg-emerald-600" />
                    <div>
                      <div className="h-2.5 w-16 rounded bg-slate-200" />
                      <div className="mt-1 h-2 w-12 rounded bg-slate-100" />
                    </div>
                  </div>
                  {['Dashboard', 'Devices', 'Contacts', 'Teams'].map((item, i) => (
                    <div key={item} className={`mb-1 flex items-center gap-2 rounded-md px-2 py-2 ${i === 0 ? 'bg-emerald-600' : ''}`}>
                      <div className={`h-2.5 w-2.5 rounded-sm ${i === 0 ? 'bg-white/70' : 'bg-slate-200'}`} />
                      <div className={`h-2.5 rounded ${i === 0 ? 'w-14 bg-white/80' : 'w-12 bg-slate-200'}`} />
                    </div>
                  ))}
                </div>
                {/* Main content preview */}
                <div className="col-span-4 p-5 sm:col-span-3">
                  <div className="mb-5 h-5 w-40 rounded-lg bg-slate-200" />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[{ c: 'bg-emerald-50', b: 'bg-emerald-200' }, { c: 'bg-blue-50', b: 'bg-blue-200' }, { c: 'bg-violet-50', b: 'bg-violet-200' }, { c: 'bg-amber-50', b: 'bg-amber-200' }].map((s, i) => (
                      <div key={i} className={`rounded-xl border border-slate-100 ${s.c} p-3`}>
                        <div className={`h-2 w-10 rounded ${s.b} mb-2`} />
                        <div className="h-5 w-8 rounded bg-slate-300" />
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="mb-3 h-3 w-32 rounded bg-slate-200" />
                    <div className="space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex items-center gap-3 rounded-lg bg-white px-3 py-2.5 border border-slate-100">
                          <div className="h-6 w-6 rounded-full bg-emerald-100" />
                          <div className="h-2.5 w-24 rounded bg-slate-200" />
                          <div className="ml-auto h-4 w-14 rounded-full bg-emerald-100" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Cara Kerja ──────────────────────────────────────────────────── */}
      <section id="how-it-works" className="relative bg-white py-20 sm:py-28 overflow-hidden">
        {/* Subtle background glow */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-50 blur-3xl opacity-70" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">3 Langkah Mudah</p>
            <h2 className="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Cara Kerja TECH WSS
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-500">
              Mulai hubungkan bisnis Anda dengan pelanggan melalui WhatsApp hanya dalam beberapa menit saja.
            </p>
          </div>

          <div className="relative mt-16 grid gap-8 md:grid-cols-3">
            {/* Dashed connector line for desktop */}
            <div className="absolute top-24 left-16 right-16 hidden border-t-2 border-dashed border-slate-100 md:block z-0" />

            {steps.map((s, idx) => {
              const Icon = s.icon;
              return (
                <div key={idx} className="relative z-10 flex flex-col items-center text-center group bg-white p-8 rounded-2xl border border-slate-100 shadow-sm hover:border-emerald-200 hover:shadow-md transition-all duration-300">
                  {/* Step Number Badge */}
                  <span className="absolute top-4 right-4 text-xs font-bold text-slate-300 group-hover:text-emerald-500/30 transition-colors">
                    {s.step}
                  </span>
                  
                  {/* Icon container */}
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all duration-300 group-hover:scale-110 shadow-sm shadow-emerald-100">
                    <Icon size={26} />
                  </div>
                  
                  <h3 className="mt-6 text-lg font-bold text-slate-900">{s.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-500">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── Roadmap Penggunaan Fitur ────────────────────────────────────── */}
      <section id="roadmap" className="bg-white py-20 sm:py-28 relative overflow-hidden border-t border-slate-100">
        {/* Subtle background glow */}
        <div className="pointer-events-none absolute bottom-0 right-0 h-[300px] w-[300px] rounded-full bg-emerald-50/40 blur-3xl" />
        <div className="pointer-events-none absolute top-10 left-10 h-[250px] w-[250px] rounded-full bg-teal-50/30 blur-3xl" />

        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">Roadmap Fitur</p>
            <h2 className="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Roadmap Penggunaan & Fitur
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-500">
              Ikuti peta jalan implementasi ini untuk memaksimalkan seluruh potensi platform TECH WSS di bisnis Anda.
            </p>
          </div>

          <div className="relative mt-20">
            {/* Central Vertical Connector Line for Desktop */}
            <div className="absolute left-1/2 top-4 bottom-4 w-0.5 bg-slate-100 -translate-x-1/2 hidden md:block z-0" />

            <div className="space-y-12">
              {roadmapSteps.map((step, idx) => {
                const isEven = idx % 2 === 0;
                return (
                  <div 
                    key={idx} 
                    className={`relative flex flex-col md:flex-row items-center gap-8 ${
                      isEven ? '' : 'md:flex-row-reverse'
                    }`}
                  >
                    {/* Node Dot on Central Line */}
                    <div className="absolute left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-4 border-emerald-500 hidden md:block z-10" />

                    {/* Step Card */}
                    <div className="w-full md:w-[calc(50%-2rem)] z-10">
                      <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm hover:shadow-md transition-all hover:border-emerald-100 duration-300">
                        <div className="flex items-center justify-between gap-4 flex-wrap border-b border-slate-50 pb-3">
                          <div className="flex items-center gap-3">
                            <span className="text-xs font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-600">
                              {step.phase}
                            </span>
                            <h3 className="font-bold text-slate-900 text-base">{step.title}</h3>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${step.statusColor}`}>
                            {step.status}
                          </span>
                        </div>
                        
                        <ul className="mt-4 space-y-3.5">
                          {step.items.map((item, itemIdx) => (
                            <li key={itemIdx} className="flex items-start gap-3 group">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 group-hover:scale-125 transition-transform" />
                              <div>
                                <h4 className="text-xs sm:text-sm font-semibold text-slate-800">{item.name}</h4>
                                <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Spacer for desktop layout spacing */}
                    <div className="w-full md:w-[calc(50%-2rem)] hidden md:block" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ─── Features ────────────────────────────────────────────────────── */}
      <section id="features" className="bg-slate-50 py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">Fitur Unggulan</p>
            <h2 className="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Semua yang Bisnis Anda Butuhkan
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-500">
              Dirancang untuk tim enterprise yang membutuhkan kontrol penuh atas komunikasi WhatsApp mereka.
            </p>
          </div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-emerald-200 hover:shadow-md transition-all">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 transition-colors">
                  <f.icon size={22} />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Benefits ────────────────────────────────────────────────────── */}
      <section id="benefits" className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">Keunggulan</p>
              <h2 className="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
                Kenapa Memilih TECH WSS?
              </h2>
              <p className="mt-4 text-slate-500 leading-relaxed">
                Platform kami dibangun dari awal untuk kebutuhan enterprise Indonesia — cepat, aman, dan mudah digunakan oleh seluruh tim.
              </p>
              <ul className="mt-8 space-y-3">
                {benefits.map((b) => (
                  <li key={b} className="flex items-start gap-3">
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" />
                    <span className="text-sm text-slate-700">{b}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/login"
                className="mt-10 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-colors"
              >
                Coba Sekarang — Gratis
                <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                { value: '99.9%', label: 'Uptime SLA' },
                { value: '<1s', label: 'Latency pengiriman' },
                { value: '∞', label: 'Kontak tersimpan' },
                { value: '24/7', label: 'Dukungan enterprise' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center">
                  <p className="text-3xl font-extrabold text-emerald-600">{stat.value}</p>
                  <p className="mt-2 text-xs text-slate-500 font-medium">{stat.label}</p>
                </div>
              ))}
              <div className="col-span-2 flex items-center gap-4 rounded-2xl bg-emerald-600 p-6 text-white">
                <Bot size={36} className="shrink-0 opacity-80" />
                <div>
                  <p className="font-bold">Siap Dihubungkan</p>
                  <p className="text-sm text-emerald-100 mt-1">
                    Scan QR, tautkan perangkat, dan mulai kirim pesan dalam hitungan menit.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FAQ ─────────────────────────────────────────────────────────── */}
      <section id="faq" className="bg-slate-50 py-20 sm:py-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">FAQ</p>
            <h2 className="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Pertanyaan yang Sering Diajukan
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-500">
              Punya pertanyaan seputar TECH WSS? Temukan jawabannya di bawah ini.
            </p>
          </div>

          <div className="mt-16 space-y-4">
            {faqs.map((faq, idx) => (
              <details key={idx} className="group rounded-2xl border border-slate-100 bg-white p-6 [&_summary::-webkit-details-marker]:hidden shadow-sm transition-all duration-300 open:shadow-md hover:border-slate-200">
                <summary className="flex cursor-pointer items-center justify-between gap-1.5 text-slate-900 focus:outline-none">
                  <h3 className="font-bold text-sm sm:text-base leading-relaxed text-slate-800 group-hover:text-emerald-600 transition-colors">
                    {faq.q}
                  </h3>
                  <span className="shrink-0 rounded-full bg-emerald-50 p-1.5 text-emerald-600 group-open:rotate-180 transition-transform duration-300">
                    <ChevronDown size={16} />
                  </span>
                </summary>
                <p className="mt-4 text-xs sm:text-sm leading-relaxed text-slate-500 border-t border-slate-50 pt-4">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA ─────────────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-br from-emerald-600 to-teal-600 py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">
            Siap Memulai?
          </h2>
          <p className="mt-4 text-emerald-100">
            Login ke dashboard Anda dan mulai kelola komunikasi WhatsApp bisnis dengan lebih cerdas.
          </p>
          <Link
            href="/login"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-8 py-3.5 text-sm font-bold text-emerald-700 shadow-lg hover:bg-emerald-50 transition-colors"
          >
            Masuk ke Dashboard
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ─── Footer ──────────────────────────────────────────────────────── */}
      <footer className="border-t border-slate-100 bg-white py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg overflow-hidden">
                <img src="/logo.png" alt="TECH WSS" className="h-7 w-7 object-cover" />
              </div>
              <span className="text-sm font-bold text-slate-700">TECH WSS</span>
            </div>
            <p className="text-xs text-slate-400">© 2026 TECH WSS. WhatsApp Service Enterprise Platform.</p>
          </div>
        </div>
      </footer>

      {/* ─── WhatsApp Chat Widget ────────────────────────────────────────────── */}
      <a
        href="https://wa.me/6281363498781?text=Halo%20Tech%20WSS,%20saya%20tertarik%20dengan%20layanan%20WhatsApp%20Enterprise"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-[#25D366] p-3 text-white shadow-xl hover:bg-[#20ba5a] transition-all hover:scale-110 group duration-300"
      >
        <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-all group-hover:max-w-xs group-hover:pl-2 group-hover:pr-1 duration-300">
          Ada Pertanyaan? Chat Kami!
        </span>
        <MessageCircle size={24} className="fill-white stroke-none" />
        {/* Notification Badge Indicator */}
        <span className="absolute top-0.5 right-0.5 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border border-white"></span>
        </span>
      </a>
    </div>
  );
}
