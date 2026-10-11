'use client';

import {
  BarChart3, Bell, Briefcase,
  FileText, Key, LayoutDashboard, LogIn, LogOut, MessageCircle, MessageSquare,
  PanelLeftClose, PanelLeftOpen, Menu,
  Send, Settings, Smartphone, Ticket, Users,
  BookOpen, HelpCircle, CheckSquare, X, Check, Shield, UsersRound, Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { type ReactNode, useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} from '@/store/api/notificationApi';
import { useLogoutMutation } from '@/store/api/authApi';
import { authActions } from '@/store/slices/authSlice';
import { useTranslation } from '@/hooks/useTranslation';

type NavItem = {
  label: string;
  href: string;
  icon: any;
  allowedRoles?: ('admin' | 'cs' | 'marketing' | 'hrd')[];
};

const navItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'AI Template Generator', href: '/ai-template', icon: Sparkles, allowedRoles: ['admin', 'cs', 'marketing'] },
  { label: 'Users', href: '/users', icon: Shield, allowedRoles: ['admin'] },
  { label: 'Devices', href: '/devices', icon: Smartphone, allowedRoles: ['admin'] },
  { label: 'Sessions', href: '/sessions', icon: Key, allowedRoles: ['admin'] },
  { label: 'Inbox', href: '/inbox', icon: MessageSquare, allowedRoles: ['admin', 'cs'] },
  { label: 'Customers', href: '/customers', icon: Users, allowedRoles: ['admin', 'cs', 'hrd'] },
  { label: 'Quick Replies', href: '/quick-replies', icon: MessageCircle, allowedRoles: ['admin', 'cs'] },
  { label: 'Tickets', href: '/tickets', icon: Ticket, allowedRoles: ['admin', 'cs', 'hrd'] },
  { label: 'Contacts', href: '/contacts', icon: Users, allowedRoles: ['admin', 'cs', 'marketing', 'hrd'] },
  { label: 'Templates', href: '/templates', icon: FileText, allowedRoles: ['admin', 'cs', 'marketing'] },
  { label: 'Campaigns', href: '/campaigns', icon: Send, allowedRoles: ['admin', 'marketing'] },
  { label: 'Teams', href: '/teams', icon: Briefcase, allowedRoles: ['admin', 'cs', 'marketing', 'hrd'] },
  { label: 'Team Activity', href: '/team-activity', icon: UsersRound, allowedRoles: ['admin', 'hrd'] },
  { label: 'Analytics', href: '/analytics', icon: BarChart3, allowedRoles: ['admin', 'hrd'] },
  { label: 'Settings', href: '/settings', icon: Settings, allowedRoles: ['admin'] },
];

// Sidebar pixel widths — used via inline styles to guarantee Tailwind JIT doesn't drop them
const SIDEBAR_W_EXPANDED  = 256; // px — matches w-64
const SIDEBAR_W_COLLAPSED = 68;  // px — icon-only mode

type HelpContent = {
  title: string;
  steps: string[];
  tips?: string;
};

const getContextualHelp = (path: string, role: string): HelpContent => {
  if (path.startsWith('/dashboard')) {
    if (role === 'hrd') {
      return {
        title: 'Overview Dashboard (HRD)',
        steps: [
          'Pantau performa pelayanan CS lewat SLA Response Time secara real-time.',
          'Analisis total volume chat keluar-masuk (pesan terkirim/diterima).',
          'Tinjau keaktifan kampanye blast Marketing teratas yang sedang aktif.',
        ],
        tips: 'Gunakan panel Overview sebagai dasar evaluasi efisiensi operasional tim mingguan.'
      };
    }
    return {
      title: 'Dashboard Analitik Utama',
      steps: [
        'Tinjau performa pelayanan CS, volume pesan terkirim, dan total perangkat WhatsApp.',
        'Periksa panel status Device Manager untuk memastikan konektivitas.',
        'Gunakan data tren grafik untuk melihat periode sibuk pelanggan.',
      ],
      tips: 'Pastikan status Device adalah CONNECTED agar pesan instan tidak tertunda.'
    };
  }

  if (path.startsWith('/contacts')) {
    return {
      title: 'Daftar Kontak & Pengayaan',
      steps: [
        'Tambah kontak baru satu per satu atau gunakan impor massal CSV/XLSX.',
        'Gunakan label (Tags) berwarna dinamis untuk membagi segmen pelanggan.',
        'Tandai kontak prioritas Anda dengan menekan tombol Bintang (Favorite).',
        'Aktifkan Perisai (Blacklist) untuk mengabaikan chat masuk dari kontak spam secara diam-diam.',
      ],
      tips: 'Kontak yang dimasukkan ke daftar Blacklist akan diabaikan pesannya secara otomatis oleh sistem.'
    };
  }

  if (path.startsWith('/customers')) {
    return {
      title: 'Profil Customer & CS Assignment',
      steps: [
        'Tinjau seluruh customer yang terintegrasi dengan shared inbox WhatsApp.',
        'Delegasikan penanggung jawab CS untuk mempersonalisasi pelayanan.',
        'Simpan catatan khusus ketertarikan produk pelanggan pada drawer edit.',
      ],
      tips: 'Catatan customer akan mempermudah agen CS baru melanjutkan percakapan di Shared Inbox.'
    };
  }

  if (path.startsWith('/users')) {
    return {
      title: 'User Management (Admin)',
      steps: [
        'Kelola hak akses tim Anda secara terpusat (Role-Based Access Control).',
        'Tambahkan akun staf baru (Admin, CS, Marketing, HRD) lengkap dengan password.',
        'Gunakan opsi Reset Password untuk pemulihan kredensial staf yang terkendala.',
      ],
      tips: 'Gunakan peran CS untuk agen pelayanan, dan Marketing untuk kampanye penawaran.'
    };
  }

  if (path.startsWith('/sessions')) {
    return {
      title: 'Sesi Aktif & Keamanan',
      steps: [
        'Pantau seluruh sesi login aktif tim Anda beserta detail IP Address.',
        'Revokasi (putuskan sesi) secara paksa jika terdeteksi akses dari pihak luar.',
        'Sistem akan otomatis me-logout paksa staf jika sesinya Anda hapus.',
      ],
      tips: 'Revokasi sesi berguna untuk memutuskan koneksi token refresh secara instan.'
    };
  }

  if (path.startsWith('/quick-replies')) {
    return {
      title: 'Template Balasan Cepat (Quick Replies)',
      steps: [
        'Daftarkan template balasan cepat beserta kata kunci shortcut (tanpa spasi).',
        'Gunakan shortcut ini di Shared Inbox dengan mengetik garis miring (/).',
        'Kelompokkan template balasan berdasarkan kategori topik agar lebih rapi.',
      ],
      tips: 'Memakai shortcut balasan cepat terbukti meningkatkan efisiensi chat hingga 3 kali lipat.'
    };
  }

  if (path.startsWith('/tickets')) {
    return {
      title: 'Manajemen Tiket CS & SLA',
      steps: [
        'Pantau daftar tiket aktif yang masuk beserta kategori dan status urgensinya.',
        'Gunakan filter pencarian dan drop-down status untuk menyaring isu tertentu.',
        'Buka drawer detail untuk menugaskan operator CS dan bertukar komentar diskusi internal.',
        'Selesaikan tiket dengan menekan Resolve, atau tutup permanen via tombol Close.',
      ],
      tips: 'Komentar diskusi internal berwarna kuning dan hanya bisa dibaca oleh tim internal (Admin/CS).'
    };
  }

  if (path.startsWith('/campaigns')) {
    return {
      title: 'Kampanye Blast & Broadcast',
      steps: [
        'Tekan tombol Buat Campaign untuk memulai wizard langkah demi langkah.',
        'Pilih perangkat WhatsApp pengirim yang berstatus CONNECTED.',
        'Tentukan delay acak (safety delay) untuk meminimalisir risiko blokir dari WhatsApp.',
        'Masukkan nomor penerima secara manual atau unggah file CSV/XLSX massal.',
        'Gunakan template pesan yang sudah dibuat atau ketik langsung isi pesan Anda.',
        'Mulai kampanye dan pantau status pengirimannya secara real-time.',
      ],
      tips: 'Selalu gunakan delay yang aman (misalnya 5-15 detik) saat melakukan blast massal.'
    };
  }

  if (path.startsWith('/analytics')) {
    return {
      title: 'Laporan & Analitik Konsol',
      steps: [
        'Tab Device: Pantau total perangkat, persentase terhubung, dan waktu uptime.',
        'Tab CS Agent: Tinjau total pesan masuk/keluar per agen CS untuk mengukur produktivitas.',
        'Tab Response Time: Analisis rata-rata waktu respon pelayanan tim Anda.',
        'Tab Campaign: Evaluasi performa kampanye blast, total terkirim/gagal, dan rasio pengiriman (Delivery Rate).',
      ],
      tips: 'Data analitik sangat berguna sebagai bahan evaluasi SLA mingguan kinerja tim.'
    };
  }

  return {
    title: 'Panduan Penggunaan WhatsApp Service',
    steps: [
      'Hubungkan nomor WhatsApp Anda di menu Devices (Admin).',
      'Kelola pesan masuk secara kolaboratif di Shared Inbox.',
      'Buat segmentasi kontak demi ketepatan sasaran promosi.',
    ],
    tips: 'Jika perangkat WhatsApp kehilangan koneksi, lakukan scan QR ulang.'
  };
};

const getOnboardingChecklist = (role: string) => {
  switch (role) {
    case 'admin':
      return [
        { id: 'adm_1', label: 'Daftarkan & hubungkan WhatsApp Device' },
        { id: 'adm_2', label: 'Daftarkan akun tim CS / Marketing / HRD' },
        { id: 'adm_3', label: 'Pantau log audit aktivitas keamanan sistem' },
        { id: 'adm_4', label: 'Tinjau grafik analitik kesehatan sistem & SLA' }
      ];
    case 'cs':
      return [
        { id: 'cs_1', label: 'Periksa Inbox & respons chat pelanggan' },
        { id: 'cs_2', label: 'Gunakan shortcut "/" untuk membalas cepat' },
        { id: 'cs_3', label: 'Ubah CS Assignment pada CRM Customers' },
        { id: 'cs_4', label: 'Buka Tiket CS baru jika ada keluhan pelanggan' }
      ];
    case 'marketing':
      return [
        { id: 'mkt_1', label: 'Import daftar kontak prospek (CSV/XLSX)' },
        { id: 'mkt_2', label: 'Kelola Tag, Favorit, dan Blacklist Kontak' },
        { id: 'mkt_3', label: 'Buat template pesan di menu Templates' },
        { id: 'mkt_4', label: 'Rancang target Blast di menu Campaigns' }
      ];
    case 'hrd':
      return [
        { id: 'hrd_1', label: 'Analisis SLA respon CS di halaman Analitik' },
        { id: 'hrd_2', label: 'Kelompokkan tim operasional di menu Daftar Tim' },
        { id: 'hrd_3', label: 'Tinjau performa pelayanan tiket CS tim' }
      ];
    default:
      return [];
  }
};

const getNavLabel = (label: string, lang: 'id' | 'en') => {
  switch (label) {
    case 'Dashboard': return 'Dashboard';
    case 'AI Template Generator': return lang === 'id' ? 'AI Template Generator' : 'AI Template Generator';
    case 'Users': return lang === 'id' ? 'Pengguna' : 'Users';
    case 'Devices': return lang === 'id' ? 'Perangkat' : 'Devices';
    case 'Sessions': return lang === 'id' ? 'Sesi' : 'Sessions';
    case 'Inbox': return lang === 'id' ? 'Kotak Masuk' : 'Shared Inbox';
    case 'Customers': return lang === 'id' ? 'Pelanggan' : 'Customers';
    case 'Quick Replies': return lang === 'id' ? 'Balasan Cepat' : 'Quick Replies';
    case 'Tickets': return lang === 'id' ? 'Tiket' : 'Tickets';
    case 'Contacts': return lang === 'id' ? 'Kontak' : 'Contacts';
    case 'Templates': return lang === 'id' ? 'Template Pesan' : 'Templates';
    case 'Campaigns': return lang === 'id' ? 'Kampanye Blast' : 'Campaigns';
    case 'Teams': return lang === 'id' ? 'Daftar Tim' : 'Teams';
    case 'Team Activity': return lang === 'id' ? 'Aktivitas Tim' : 'Team Activity';
    case 'Analytics': return lang === 'id' ? 'Analitik' : 'Analytics';
    case 'Settings': return lang === 'id' ? 'Pengaturan' : 'Settings';
    default: return label;
  }
};

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, isBootstrapping } = useAppSelector((state) => state.auth);
  const [logout] = useLogoutMutation();
  const { lang, t: trans } = useTranslation();

  // Defer nav filtering to client-side only to avoid SSR/hydration mismatch.
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  const [showGuideDrawer, setShowGuideDrawer] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'guide' | 'settings'>('guide');
  const [checkedChecklist, setCheckedChecklist] = useState<Record<string, boolean>>({});
  const [consoleLang, setConsoleLang] = useState<'id' | 'en'>('id');

  useEffect(() => {
    if (mounted) {
      const saved = localStorage.getItem('onboarding-checklist');
      if (saved) {
        try {
          setCheckedChecklist(JSON.parse(saved));
        } catch (_) {}
      }
    }
  }, [mounted]);

  const toggleCheckItem = (id: string) => {
    setCheckedChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem('onboarding-checklist', JSON.stringify(next));
      return next;
    });
  };

  // Notification Queries & Mutations
  const { data: notifRes } = useGetNotificationsQuery(undefined, {
    skip: !user,
    pollingInterval: 10000,
  });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();

  const notifications = notifRes?.data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  async function handleMarkRead(id: number) {
    try {
      await markRead(id).unwrap();
    } catch (_) {}
  }

  async function handleMarkAllRead() {
    try {
      await markAllRead().unwrap();
    } catch (_) {}
  }

  useEffect(() => {
    setMounted(true);
    // Restore persisted sidebar state
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved === 'true') setCollapsed(true);

    const syncSettings = () => {
      const savedTheme = localStorage.getItem('console-theme');
      if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }

      const savedLang = localStorage.getItem('console-lang') as 'id' | 'en';
      if (savedLang) {
        setConsoleLang(savedLang);
      }
    };

    syncSettings();
    window.addEventListener('local-settings-changed', syncSettings);
    return () => window.removeEventListener('local-settings-changed', syncSettings);
  }, []);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar-collapsed', String(next));
      return next;
    });
  }

  const filteredNavItems = mounted
    ? navItems.filter((item) => {
      if (!item.allowedRoles) return true;
      if (!user) return false;
      return item.allowedRoles.includes(user.role);
    })
    : navItems.filter((item) => !item.allowedRoles);

  async function handleLogout() {
    try { await logout().unwrap(); } catch (_) { /* ignore */ }
    dispatch(authActions.clearSession());
    router.push('/login');
  }

  const sidebarPx = collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W_EXPANDED;

  return (
    <div className="min-h-screen bg-surface">

      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside
        style={{ width: sidebarPx, transition: 'width 200ms ease-in-out' }}
        className="fixed inset-y-0 left-0 hidden border-r border-line bg-white py-5 lg:flex lg:flex-col lg:justify-between overflow-hidden"
      >
        {/* Logo + brand + toggle (STATIC) */}
        <div className={`border-b border-line pb-4 flex items-center px-4 shrink-0 ${collapsed ? 'justify-center' : 'gap-3'
          }`}>
          {collapsed ? (
            /* Collapsed: logo only, clicking it expands */
            <button
              type="button"
              onClick={toggleSidebar}
              title="Tampilkan sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-lg hover:ring-2 hover:ring-accent/30 transition-all"
            >
              <img
                src="/logo.png"
                alt="TECH WSS Logo"
                className="h-9 w-9 rounded-lg object-cover bg-accent/5 border border-line"
              />
            </button>
          ) : (
            /* Expanded: logo + text + toggle icon to the right */
            <>
              <img
                src="/logo.png"
                alt="TECH WSS Logo"
                className="h-9 w-9 shrink-0 rounded-lg object-cover bg-accent/5 border border-line"
              />
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-semibold text-ink leading-tight truncate">TECH WSS</p>
                <p className="text-[10px] text-ink/55 mt-0.5">Enterprise console</p>
              </div>
              <button
                type="button"
                onClick={toggleSidebar}
                title="Sembunyikan sidebar"
                className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink/35 hover:bg-surface hover:text-ink transition-colors"
              >
                <PanelLeftClose size={17} />
              </button>
            </>
          )}
        </div>

        {/* Nav items (SCROLLABLE) */}
        <nav className={`flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-1 py-5 ${collapsed ? 'px-2' : 'px-4'}`}>
          {filteredNavItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex h-10 items-center rounded-md text-sm transition-colors shrink-0 ${collapsed ? 'justify-center px-0' : 'gap-3 px-3'
                  } ${isActive ? 'bg-accent text-white' : 'text-ink/70 hover:bg-surface hover:text-ink'
                  }`}
              >
                <item.icon size={18} className="shrink-0" />
                {!collapsed && <span className="truncate">{getNavLabel(item.label, lang)}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom section: user profile + toggle */}
        <div className={`mt-auto flex flex-col gap-3 shrink-0 ${collapsed ? 'px-2' : 'px-4'}`}>

          {/* User profile — only after mount */}
          {mounted && !isBootstrapping && user && !collapsed && (
            <div className="border-t border-line pt-4">
              <div className="flex items-center gap-3 px-1">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white font-semibold text-sm">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 overflow-hidden">
                  <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                  <span className="inline-block rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent tracking-wider mt-0.5">
                    {user.role}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-3 flex w-full h-9 items-center justify-center gap-2 rounded-md border border-red-200 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
              >
                <LogOut size={16} /> {trans('logout')}
              </button>
            </div>
          )}

          {/* Collapsed: avatar + logout icon only */}
          {mounted && !isBootstrapping && user && collapsed && (
            <div className="border-t border-line pt-3 flex flex-col items-center gap-2">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white font-semibold text-sm"
                title={user.name}
              >
                {user.name.charAt(0).toUpperCase()}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
              >
                <LogOut size={16} />
              </button>
            </div>
          )}

        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      {/* paddingLeft matches sidebar width so content sits beside the fixed sidebar on desktop.
          On mobile the sidebar is hidden (hidden lg:flex) so we only apply padding-left on large screens (lg). */}
      <div
        style={{
          '--sidebar-width': mounted ? `${sidebarPx}px` : '256px',
          transition: 'padding-left 200ms ease-in-out',
        } as React.CSSProperties}
        className="min-h-screen dashboard-main-content lg:block"
      >
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-line bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            {/* Hamburger menu button - visible only on mobile */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink/70 hover:bg-surface transition-colors md:hidden"
              title="Menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <p className="text-sm font-medium text-ink">Workspace</p>
              <p className="text-xs text-ink/55">Development foundation</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGuideDrawer(true)}
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink/70 hover:bg-surface transition-colors"
              title="Pusat Panduan & Pengaturan"
            >
              <Settings size={18} />
            </button>

            <div className="relative">
              <button
                onClick={() => setShowNotifDropdown(!showNotifDropdown)}
                type="button"
                className="relative flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink/70 hover:bg-surface transition-colors"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-2.5 w-2.5 rounded-full bg-red-500 ring-1 ring-white" />
                )}
              </button>

              {/* Dropdown panel */}
              {showNotifDropdown && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-100 bg-white p-4 shadow-2xl z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <span className="text-sm font-bold text-slate-800">
                      {lang === 'id' ? 'Notifikasi' : 'Notifications'}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-xs font-semibold text-accent hover:underline"
                      >
                        {lang === 'id' ? 'Tandai semua dibaca' : 'Mark all as read'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 max-h-64 overflow-y-auto divide-y divide-slate-50">
                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        {lang === 'id' ? 'Tidak ada notifikasi baru.' : 'No new notifications.'}
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif.ID}
                          onClick={() => {
                            if (!notif.is_read) handleMarkRead(notif.ID);
                          }}
                          className={`flex items-start gap-2.5 py-2.5 cursor-pointer rounded-lg px-2 hover:bg-slate-50 transition-colors ${
                            !notif.is_read ? 'bg-slate-50/50' : ''
                          }`}
                        >
                          {!notif.is_read && (
                            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{notif.title}</p>
                            <p className="mt-0.5 text-xs text-slate-500 leading-normal">{notif.body}</p>
                            <p className="mt-1 text-[10px] text-slate-400">
                              {new Date(notif.CreatedAt).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            {mounted && !isBootstrapping && user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-9 items-center gap-2 rounded-md border border-red-200 px-3 text-sm text-red-700 hover:bg-red-50 lg:hidden"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            ) : (
              <Link href="/login" className="flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm text-ink/70 hover:bg-surface">
                <LogIn size={16} />
                <span className="hidden sm:inline">Login</span>
              </Link>
            )}
          </div>
        </header>
        <main className="w-full px-4 py-6 lg:px-8">{children}</main>
      </div>

      {/* ── Mobile Navigation Drawer ─────────────────────────────────────── */}
      {mounted && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setMobileNavOpen(false)}
            className={`fixed inset-0 z-50 bg-black/50 transition-opacity duration-300 ${
              mobileNavOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Drawer */}
          <aside
            className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-2xl transition-transform duration-300 ease-in-out flex flex-col ${
              mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {/* Header: Logo + Close button */}
            <div className="flex items-center justify-between border-b border-line px-4 py-4 shrink-0">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.png"
                  alt="TECH WSS Logo"
                  className="h-9 w-9 shrink-0 rounded-lg object-cover bg-accent/5 border border-line"
                />
                <div>
                  <p className="text-sm font-semibold text-ink leading-tight">TECH WSS</p>
                  <p className="text-[10px] text-ink/55 mt-0.5">Enterprise console</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-ink/50 hover:bg-surface hover:text-ink transition-colors"
                title="Tutup menu"
              >
                <X size={18} />
              </button>
            </div>

            {/* Navigation items - scrollable */}
            <nav className="flex-1 overflow-y-auto custom-scrollbar py-4 px-3 flex flex-col gap-1">
              {filteredNavItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex h-10 items-center rounded-md text-sm transition-colors gap-3 px-3 ${
                      isActive ? 'bg-accent text-white' : 'text-ink/70 hover:bg-surface hover:text-ink'
                    }`}
                  >
                    <item.icon size={18} className="shrink-0" />
                    <span className="truncate">{getNavLabel(item.label, lang)}</span>
                  </Link>
                );
              })}
            </nav>

            {/* User profile + Logout at bottom */}
            {mounted && !isBootstrapping && user && (
              <div className="border-t border-line px-4 py-4 shrink-0">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white font-semibold text-sm">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                    <span className="inline-block rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent tracking-wider mt-0.5">
                      {user.role}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    handleLogout();
                  }}
                  className="flex w-full h-9 items-center justify-center gap-2 rounded-md border border-red-200 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
                >
                  <LogOut size={16} /> {trans('logout')}
                </button>
              </div>
            )}
          </aside>
        </>
      )}

      {/* ── Help & Guide Drawer ────────────────────────────────────────── */}
      {mounted && showGuideDrawer && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setShowGuideDrawer(false)}
            className="fixed inset-0 z-40 bg-black/35 backdrop-blur-xs transition-opacity duration-300"
          />

          {/* Drawer Container */}
          <aside className="fixed top-0 right-0 z-50 h-full w-[380px] max-w-full bg-white shadow-2xl border-l border-line flex flex-col animate-slide-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="text-accent" size={20} />
                <h3 className="text-sm font-bold text-ink">
                  {consoleLang === 'id' ? 'Bantuan & Setelan' : 'Help & Settings'}
                </h3>
              </div>
              <button
                onClick={() => setShowGuideDrawer(false)}
                className="text-ink/40 hover:text-ink transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Role Header Info */}
            {user && (
              <div className="bg-slate-50 border-b border-line px-5 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-ink/50 font-medium">
                    {consoleLang === 'id' ? 'Peran Aktif Anda:' : 'Your Active Role:'}
                  </span>
                  <span className="rounded bg-accent/10 border border-accent/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                    {user.role}
                  </span>
                </div>
              </div>
            )}

            {/* Navigation Tabs */}
            <div className="flex border-b border-line bg-surface">
              <button
                onClick={() => setGuideTab('guide')}
                className={`flex-1 py-3 text-center text-xs font-semibold border-b-2 transition-all ${
                  guideTab === 'guide'
                    ? 'border-accent text-accent bg-white'
                    : 'border-transparent text-ink/60 hover:text-ink'
                }`}
              >
                {consoleLang === 'id' ? 'Buku Panduan' : 'Guidebook'}
              </button>
              <button
                onClick={() => setGuideTab('settings')}
                className={`flex-1 py-3 text-center text-xs font-semibold border-b-2 transition-all ${
                  guideTab === 'settings'
                    ? 'border-accent text-accent bg-white'
                    : 'border-transparent text-ink/60 hover:text-ink'
                }`}
              >
                {consoleLang === 'id' ? 'Pengaturan' : 'Settings'}
              </button>
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {guideTab === 'guide' ? (
                <div className="flex flex-col gap-6">
                  {/* Contextual help */}
                  {(() => {
                    const help = getContextualHelp(pathname, user?.role ?? '');
                    return (
                      <div className="flex flex-col gap-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                        <h4 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
                          <BookOpen size={14} className="text-accent" />
                          {help.title}
                        </h4>
                        <ol className="list-decimal pl-4 text-xs text-ink/75 space-y-2 leading-relaxed">
                          {help.steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>
                        {help.tips && (
                          <div className="mt-2 border-t border-slate-150 pt-2 text-[11px] italic text-ink/55">
                            💡 <strong>Tips:</strong> {help.tips}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Onboarding Checklist */}
                  {user && (
                    <div className="flex flex-col gap-3">
                      <h4 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
                        <CheckSquare size={14} className="text-accent" />
                        Langkah Kerja Mandiri ({user.role.toUpperCase()})
                      </h4>
                      <div className="flex flex-col gap-2.5">
                        {getOnboardingChecklist(user.role).map((item) => {
                          const checked = !!checkedChecklist[item.id];
                          return (
                            <label
                              key={item.id}
                              onClick={() => toggleCheckItem(item.id)}
                              className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-line p-3 text-xs hover:bg-slate-50 transition-colors"
                            >
                              <div className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                checked
                                  ? 'bg-accent border-accent text-white'
                                  : 'border-line bg-white'
                              }`}>
                                {checked && <Check size={10} strokeWidth={3} />}
                              </div>
                              <span className={`text-ink/80 leading-normal ${checked ? 'line-through text-ink/40' : ''}`}>
                                {item.label}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {consoleLang === 'id' ? 'Bahasa Konsol' : 'Console Language'}
                    </label>
                    <select
                      value={consoleLang}
                      onChange={(e) => {
                        const newLang = e.target.value as 'id' | 'en';
                        localStorage.setItem('console-lang', newLang);
                        window.dispatchEvent(new Event('local-settings-changed'));
                      }}
                      className="rounded border border-line px-3 py-1.5 text-xs bg-white focus:border-accent outline-none"
                    >
                      <option value="id">Bahasa Indonesia</option>
                      <option value="en">English (US)</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {consoleLang === 'id' ? 'Tema Antarmuka' : 'Interface Theme'}
                    </label>
                    <select
                      value={document.documentElement.classList.contains('dark') ? 'dark' : 'light'}
                      onChange={(e) => {
                        const newTheme = e.target.value as 'light' | 'dark';
                        localStorage.setItem('console-theme', newTheme);
                        window.dispatchEvent(new Event('local-settings-changed'));
                      }}
                      className="rounded border border-line px-3 py-1.5 text-xs bg-white focus:border-accent outline-none"
                    >
                      <option value="light">{consoleLang === 'id' ? 'Terang (Light Theme)' : 'Light Theme'}</option>
                      <option value="dark">{consoleLang === 'id' ? 'Gelap (Dark Theme)' : 'Dark Theme'}</option>
                    </select>
                  </div>

                  <div className="border-t border-line pt-4 mt-2">
                    <h4 className="text-xs font-bold text-ink uppercase tracking-wider mb-2">
                      {consoleLang === 'id' ? 'Informasi Konsol' : 'Console Information'}
                    </h4>
                    <div className="flex flex-col gap-1.5 text-[11px] text-ink/60">
                      <div className="flex justify-between">
                        <span>{consoleLang === 'id' ? 'Platform Versi' : 'Platform Version'}</span>
                        <span className="font-semibold text-ink">v3.2 Enterprise</span>
                      </div>
                      <div className="flex justify-between">
                        <span>{consoleLang === 'id' ? 'Status DB Utama' : 'Main DB Status'}</span>
                        <span className="font-bold text-emerald-600">CONNECTED</span>
                      </div>
                      <div className="flex justify-between">
                        <span>{consoleLang === 'id' ? 'Status Redis Queue' : 'Redis Queue Status'}</span>
                        <span className="font-bold text-emerald-600">ACTIVE</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-line px-5 py-4 bg-slate-50 text-center text-[10px] text-ink/45">
              WSS Builder &copy; 2026. All rights reserved.
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
