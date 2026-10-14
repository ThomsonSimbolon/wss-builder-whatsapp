'use client';

import {
  BarChart3, Bell, Briefcase,
  FileText, Key, LayoutDashboard, LogIn, LogOut, MessageCircle, MessageSquare,
  PanelLeftClose, PanelLeftOpen, Menu,
  Send, Settings, Smartphone, Ticket, Users,
  BookOpen, HelpCircle, CheckSquare, X, Check, Shield, UsersRound, Sparkles,
  Search, ArrowRight, CornerDownLeft, Command,
  UserCheck, BookUser, Zap, ShieldCheck, Activity, ChevronDown,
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
import { useUpdateMyPresenceMutation } from '@/store/api/userApi';
import { authActions } from '@/store/slices/authSlice';
import { useTranslation } from '@/hooks/useTranslation';
import { useGetDevicesQuery } from '@/store/api/deviceApi';

export type NavSectionKey = 'operations' | 'crm_growth' | 'management';

export type NavItem = {
  label: string;
  href: string;
  icon: any;
  section: NavSectionKey;
  allowedRoles?: ('admin' | 'supervisor' | 'cs' | 'marketing' | 'hrd')[];
  description?: string;
};

const navItems: NavItem[] = [
  // 1. Operasional (Core Gateway & Chat CS)
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, section: 'operations', description: 'Metrik & status sistem operasional' },
  { label: 'Devices', href: '/devices', icon: Smartphone, section: 'operations', allowedRoles: ['admin'], description: 'Koneksi perangkat gateway WhatsApp' },
  { label: 'Inbox', href: '/inbox', icon: MessageSquare, section: 'operations', allowedRoles: ['admin', 'supervisor', 'cs'], description: 'Shared Inbox percakapan WhatsApp' },
  { label: 'Quick Replies', href: '/quick-replies', icon: Zap, section: 'operations', allowedRoles: ['admin', 'supervisor', 'cs'], description: 'Template balasan cepat shortcut' },
  { label: 'Tickets', href: '/tickets', icon: Ticket, section: 'operations', allowedRoles: ['admin', 'supervisor', 'cs', 'hrd'], description: 'Tiket bantuan & tracking SLA' },

  // 2. CRM & Pemasaran (CRM Data, Template & Broadcast)
  { label: 'Customers', href: '/customers', icon: UserCheck, section: 'crm_growth', allowedRoles: ['admin', 'supervisor', 'cs', 'hrd'], description: 'CRM pelanggan & penugasan staf CS' },
  { label: 'Contacts', href: '/contacts', icon: BookUser, section: 'crm_growth', allowedRoles: ['admin', 'supervisor', 'cs', 'marketing', 'hrd'], description: 'Database kontak & tag segmentasi' },
  { label: 'Templates', href: '/templates', icon: FileText, section: 'crm_growth', allowedRoles: ['admin', 'supervisor', 'cs', 'marketing'], description: 'Koleksi template pesan broadcast' },
  { label: 'AI Template Generator', href: '/ai-template', icon: Sparkles, section: 'crm_growth', allowedRoles: ['admin', 'supervisor', 'cs', 'marketing'], description: 'Generator pesan promosi cerdas' },
  { label: 'Campaigns', href: '/campaigns', icon: Send, section: 'crm_growth', allowedRoles: ['admin', 'supervisor', 'marketing'], description: 'Kampanye broadcast blast pesan' },

  // 3. Manajemen & Tim (Users, Teams, Sessions, Analytics & Settings)
  { label: 'Users', href: '/users', icon: ShieldCheck, section: 'management', allowedRoles: ['admin'], description: 'Manajemen pengguna & hak akses peran' },
  { label: 'Teams', href: '/teams', icon: UsersRound, section: 'management', allowedRoles: ['admin', 'supervisor', 'cs', 'marketing', 'hrd'], description: 'Struktur tim kerja & divisi' },
  { label: 'Team Activity', href: '/team-activity', icon: Activity, section: 'management', allowedRoles: ['admin', 'supervisor', 'hrd'], description: 'Audit log aktivitas staf & jam kerja' },
  { label: 'Sessions', href: '/sessions', icon: Key, section: 'management', allowedRoles: ['admin'], description: 'Daftar sesi login aktif & keamanan' },
  { label: 'Analytics', href: '/analytics', icon: BarChart3, section: 'management', allowedRoles: ['admin', 'supervisor', 'hrd'], description: 'Laporan respon SLA & performa konsol' },
  { label: 'Settings', href: '/settings', icon: Settings, section: 'management', allowedRoles: ['admin'], description: 'Pengaturan sistem & konfigurasi' },
];

const navSections: { key: NavSectionKey; labelId: string; labelEn: string }[] = [
  { key: 'operations', labelId: 'Operasional', labelEn: 'Operations' },
  { key: 'crm_growth', labelId: 'CRM & Pemasaran', labelEn: 'CRM & Marketing' },
  { key: 'management', labelId: 'Manajemen & Tim', labelEn: 'Management & Team' },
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
    case 'Devices': return lang === 'id' ? 'Perangkat' : 'Devices';
    case 'Inbox': return lang === 'id' ? 'Kotak Masuk' : 'Shared Inbox';
    case 'Quick Replies': return lang === 'id' ? 'Balasan Cepat' : 'Quick Replies';
    case 'Tickets': return lang === 'id' ? 'Tiket CS' : 'Support Tickets';
    case 'Customers': return lang === 'id' ? 'Pelanggan CRM' : 'CRM Customers';
    case 'Contacts': return lang === 'id' ? 'Kontak' : 'Contacts';
    case 'Templates': return lang === 'id' ? 'Template Pesan' : 'Templates';
    case 'AI Template Generator': return lang === 'id' ? 'Generator AI' : 'AI Generator';
    case 'Campaigns': return lang === 'id' ? 'Kampanye Blast' : 'Campaigns';
    case 'Users': return lang === 'id' ? 'Pengguna' : 'Users';
    case 'Teams': return lang === 'id' ? 'Daftar Tim' : 'Teams';
    case 'Team Activity': return lang === 'id' ? 'Aktivitas Tim' : 'Team Activity';
    case 'Sessions': return lang === 'id' ? 'Sesi Login' : 'Sessions';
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
  const [showPresenceDropdown, setShowPresenceDropdown] = useState(false);
  const [updatePresence] = useUpdateMyPresenceMutation();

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

  // Device Query for Live Gateway Status in Header
  const { data: devicesRes } = useGetDevicesQuery(undefined, {
    skip: !user,
    pollingInterval: 15000,
  });
  const devices = devicesRes?.data ?? [];
  const connectedDevicesCount = devices.filter((d) => d.status?.toLowerCase() === 'connected').length;

  // Command Palette State & Shortcut
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [commandSearch, setCommandSearch] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setShowCommandPalette(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  const getCurrentPageTitle = () => {
    if (pathname === '/dashboard') return 'Dashboard';
    const match = navItems.find((item) => item.href !== '/dashboard' && pathname.startsWith(item.href));
    if (match) return getNavLabel(match.label, lang);
    return 'Konsol Operasional';
  };

  const commandPaletteItems = filteredNavItems.filter((item) => {
    if (!commandSearch.trim()) return true;
    const q = commandSearch.toLowerCase();
    const label = getNavLabel(item.label, lang).toLowerCase();
    const desc = (item.description || '').toLowerCase();
    return label.includes(q) || desc.includes(q);
  });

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
        className="fixed inset-y-0 left-0 hidden border-r border-line bg-white pb-3 lg:flex lg:flex-col lg:justify-between overflow-hidden z-30"
      >
        {/* Logo + brand + toggle (STATIC) — Exactly h-16 (64px) to align seamlessly with TopBar */}
        <div className={`h-16 border-b border-line flex items-center px-4 shrink-0 ${collapsed ? 'justify-center' : 'gap-3'
          }`}>
          {collapsed ? (
            /* Collapsed: logo only, clicking it expands */
            <button
              type="button"
              onClick={toggleSidebar}
              title="Tampilkan sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:ring-2 hover:ring-accent/30 transition-all shrink-0"
            >
              <img
                src="/logo.png"
                alt="TECH WSS Logo"
                width={32}
                height={32}
                style={{ width: '32px', height: '32px', maxWidth: '32px', maxHeight: '32px' }}
                className="h-8 w-8 rounded-lg object-contain bg-accent/5 border border-line shrink-0"
              />
            </button>
          ) : (
            /* Expanded: logo + text + toggle icon to the right */
            <>
              <img
                src="/logo.png"
                alt="TECH WSS Logo"
                width={32}
                height={32}
                style={{ width: '32px', height: '32px', maxWidth: '32px', maxHeight: '32px' }}
                className="h-8 w-8 shrink-0 rounded-lg object-contain bg-accent/5 border border-line"
              />
              <div className="flex-1 overflow-hidden min-w-0">
                <p className="text-sm font-bold text-ink leading-tight truncate">TECH WSS</p>
                <p className="text-[10px] text-ink/50 mt-0.5 truncate">Enterprise console</p>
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

        {/* Nav items (SCROLLABLE with categorized 3-pillar sections) */}
        <nav className={`flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-2.5 py-2.5 ${collapsed ? 'px-2' : 'px-3'}`}>
          {navSections.map((sec) => {
            const sectionItems = filteredNavItems.filter((item) => item.section === sec.key);
            if (sectionItems.length === 0) return null;
            return (
              <div key={sec.key} className="flex flex-col gap-0.5">
                {!collapsed && (
                  <p className="text-[9.5px] font-bold uppercase tracking-wider text-ink/40 px-2.5 pt-1.5 pb-1 select-none">
                    {lang === 'id' ? sec.labelId : sec.labelEn}
                  </p>
                )}
                {sectionItems.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      title={collapsed ? `${getNavLabel(item.label, lang)} — ${item.description || ''}` : undefined}
                      className={`group relative flex h-8 items-center text-[12.5px] transition-all shrink-0 ${
                        collapsed ? 'justify-center px-0 rounded-lg' : 'gap-2.5 px-2.5 rounded-lg'
                      } ${
                        isActive
                          ? 'bg-accent/10 text-accent font-semibold'
                          : 'text-ink/70 hover:bg-surface hover:text-ink font-medium'
                      }`}
                    >
                      {/* Left indicator bar for active item */}
                      {isActive && !collapsed && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-accent" />
                      )}
                      <item.icon
                        size={16}
                        className={`shrink-0 transition-colors ${
                          isActive ? 'text-accent' : 'text-ink/50 group-hover:text-ink'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{getNavLabel(item.label, lang)}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Bottom section: user profile */}
        <div className={`mt-auto shrink-0 ${collapsed ? 'px-2 pb-2' : 'px-3 pb-3'}`}>
          {/* User profile — only after mount */}
          {mounted && !isBootstrapping && user && !collapsed && (
            <div className="rounded-xl border border-line bg-surface/60 p-2 transition-all hover:bg-surface shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-white font-bold text-xs shadow-xs">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink leading-tight">{user.name}</p>
                    <span className="inline-block rounded bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-accent tracking-wider leading-none mt-1">
                      {user.role}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={trans('logout') as string}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink/40 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>
          )}

          {/* Collapsed: avatar + logout icon only */}
          {mounted && !isBootstrapping && user && collapsed && (
            <div className="flex flex-col items-center gap-2 pt-2 border-t border-line/60">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white font-bold text-xs shadow-xs"
                title={`${user.name} (${user.role})`}
              >
                {user.name.charAt(0).toUpperCase()}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink/40 hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut size={15} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <div
        style={{
          '--sidebar-width': mounted ? `${sidebarPx}px` : '256px',
          transition: 'padding-left 200ms ease-in-out',
        } as React.CSSProperties}
        className="min-h-screen dashboard-main-content lg:block"
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/95 backdrop-blur-xs px-4 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            {/* Hamburger menu button - visible on mobile and tablets below lg */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink/70 hover:bg-surface transition-colors lg:hidden"
              title="Menu"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-ink/45 hidden sm:inline">TECH WSS</span>
              <span className="text-xs text-ink/30 hidden sm:inline">/</span>
              <h2 className="text-sm font-bold text-ink truncate">{getCurrentPageTitle()}</h2>
              <div className="hidden xl:flex items-center gap-1.5 ml-2 rounded-full border border-line/60 bg-surface/50 px-2.5 py-0.5 text-[10px] font-medium text-ink/65">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Cluster v2.4 Active
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Search / Command Palette Bar — Placed beside WhatsApp Gateway status */}
            <button
              type="button"
              onClick={() => {
                setCommandSearch('');
                setShowCommandPalette(true);
              }}
              className="hidden md:flex h-9 w-48 lg:w-60 items-center justify-between rounded-lg border border-line/80 bg-surface/60 px-3 text-xs text-ink/50 hover:border-accent/40 hover:bg-surface transition-colors group shrink-0"
            >
              <span className="flex items-center gap-2 truncate">
                <Search size={14} className="text-ink/40 group-hover:text-accent transition-colors shrink-0" />
                <span className="truncate">{lang === 'id' ? 'Cari menu / fitur...' : 'Search features...'}</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-line bg-white px-1.5 py-0.5 text-[10px] font-semibold text-ink/60 shadow-2xs shrink-0">
                Ctrl K
              </kbd>
            </button>

            {/* WhatsApp Gateway Status for Admin — Aligned h-9 with adjacent buttons */}
            {mounted && user?.role === 'admin' && (
              <Link
                href="/devices"
                title={lang === 'id' ? 'Status Gateway WhatsApp' : 'WhatsApp Gateway Status'}
                className={`hidden sm:flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  connectedDevicesCount > 0
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/60'
                    : 'border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100/60'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    connectedDevicesCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span className="text-xs">
                  {connectedDevicesCount > 0
                    ? `${connectedDevicesCount} Perangkat Online`
                    : (lang === 'id' ? '0 Nomor Terhubung' : '0 Devices Connected')}
                </span>
              </Link>
            )}

            {/* Live Agent Presence Selector */}
            {mounted && user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowPresenceDropdown(!showPresenceDropdown)}
                  className={`flex h-9 items-center gap-1.5 sm:gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                    (user.presence_status || 'online') === 'online'
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/60'
                      : user.presence_status === 'away'
                      ? 'border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100/60'
                      : user.presence_status === 'busy'
                      ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100/60'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                  title={lang === 'id' ? 'Ubah status kehadiran Anda' : 'Change presence status'}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      (user.presence_status || 'online') === 'online'
                        ? 'bg-emerald-500 animate-pulse'
                        : user.presence_status === 'away'
                        ? 'bg-amber-500'
                        : user.presence_status === 'busy'
                        ? 'bg-rose-500'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span className="capitalize hidden sm:inline">
                    {user.presence_status === 'away'
                      ? (lang === 'id' ? 'Istirahat' : 'Away')
                      : user.presence_status === 'busy'
                      ? (lang === 'id' ? 'Sibuk' : 'Busy')
                      : user.presence_status === 'offline'
                      ? 'Offline'
                      : 'Online'}
                  </span>
                  <ChevronDown size={13} className="opacity-60 shrink-0" />
                </button>

                {showPresenceDropdown && (
                  <div className="absolute right-0 mt-2 w-48 rounded-xl border border-line bg-white p-1.5 shadow-xl z-50 animate-in fade-in zoom-in-95">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold text-ink/40 uppercase tracking-wider">
                      {lang === 'id' ? 'Status Kehadiran' : 'Agent Presence'}
                    </div>
                    {[
                      { status: 'online', labelId: 'Online (Siap Chat)', labelEn: 'Online (Ready)', color: 'bg-emerald-500' },
                      { status: 'away', labelId: 'Istirahat (Away)', labelEn: 'Away (Break)', color: 'bg-amber-500' },
                      { status: 'busy', labelId: 'Sibuk (Busy)', labelEn: 'Busy', color: 'bg-rose-500' },
                      { status: 'offline', labelId: 'Offline', labelEn: 'Offline', color: 'bg-slate-400' },
                    ].map((item) => (
                      <button
                        key={item.status}
                        type="button"
                        onClick={async () => {
                          setShowPresenceDropdown(false);
                          try {
                            await updatePresence({ status: item.status as any }).unwrap();
                            dispatch(authActions.setPresenceStatus(item.status as any));
                          } catch (_) {}
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                          (user.presence_status || 'online') === item.status
                            ? 'bg-accent/10 text-accent font-bold'
                            : 'text-ink/80 hover:bg-surface'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full shrink-0 ${item.color}`} />
                        <span className="flex-1 text-left">{lang === 'id' ? item.labelId : item.labelEn}</span>
                        {(user.presence_status || 'online') === item.status && <Check size={14} className="text-accent" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Guide & Help Drawer Button */}
            <button
              onClick={() => setShowGuideDrawer(true)}
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink/70 hover:bg-surface transition-colors"
              title={lang === 'id' ? 'Pusat Panduan & Bantuan' : 'Help & Guidebook'}
            >
              <BookOpen size={17} />
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifDropdown(!showNotifDropdown)}
                type="button"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink/70 hover:bg-surface transition-colors"
                title={lang === 'id' ? 'Notifikasi' : 'Notifications'}
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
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
                className="flex h-9 w-9 sm:w-auto items-center justify-center sm:justify-start gap-2 rounded-lg border border-red-200 px-0 sm:px-3 text-sm text-red-700 hover:bg-red-50 transition-colors lg:hidden"
                title={lang === 'id' ? 'Keluar' : 'Logout'}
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
            {/* Header: Logo + Close button — Matches h-16 header */}
            <div className="flex h-16 items-center justify-between border-b border-line px-4 shrink-0">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.png"
                  alt="TECH WSS Logo"
                  width={36}
                  height={36}
                  style={{ width: '36px', height: '36px', maxWidth: '36px', maxHeight: '36px' }}
                  className="h-9 w-9 shrink-0 rounded-lg object-contain bg-accent/5 border border-line"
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

            {/* Navigation items - scrollable with categories */}
            <nav className="flex-1 overflow-y-auto custom-scrollbar py-3 px-3 flex flex-col gap-3">
              {navSections.map((sec) => {
                const sectionItems = filteredNavItems.filter((item) => item.section === sec.key);
                if (sectionItems.length === 0) return null;
                return (
                  <div key={sec.key} className="flex flex-col gap-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink/40 px-2.5 pt-1.5 pb-0.5 select-none">
                      {lang === 'id' ? sec.labelId : sec.labelEn}
                    </p>
                    {sectionItems.map((item) => {
                      const isActive = pathname === item.href;
                      return (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setMobileNavOpen(false)}
                          className={`relative flex h-8 items-center rounded-lg text-xs font-medium transition-all gap-2.5 px-2.5 ${
                            isActive
                              ? 'bg-accent/10 text-accent font-semibold'
                              : 'text-ink/75 hover:bg-surface hover:text-ink'
                          }`}
                        >
                          {isActive && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-accent" />
                          )}
                          <item.icon size={16} className={`shrink-0 ${isActive ? 'text-accent' : 'text-ink/65'}`} />
                          <span className="truncate">{getNavLabel(item.label, lang)}</span>
                        </Link>
                      );
                    })}
                  </div>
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

      {/* ── Command Palette (Ctrl+K) Modal ──────────────────────────────── */}
      {mounted && showCommandPalette && (
        <>
          <div
            onClick={() => setShowCommandPalette(false)}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs transition-opacity duration-150"
          />
          <div className="fixed inset-x-0 top-[15%] z-50 mx-auto max-w-xl px-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
              <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
                <Search size={18} className="text-ink/40" />
                <input
                  type="text"
                  autoFocus
                  value={commandSearch}
                  onChange={(e) => setCommandSearch(e.target.value)}
                  placeholder={lang === 'id' ? 'Ketik nama menu, fitur, atau aksi...' : 'Type menu, feature, or action...'}
                  className="flex-1 bg-transparent text-sm text-ink placeholder-ink/40 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCommandPalette(false)}
                  className="rounded-md p-1 text-ink/40 hover:bg-surface hover:text-ink transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto p-2">
                {commandPaletteItems.length === 0 ? (
                  <div className="py-8 text-center text-xs text-ink/45">
                    {lang === 'id' ? 'Tidak ada menu atau fitur yang cocok.' : 'No matching menu or feature.'}
                  </div>
                ) : (
                  commandPaletteItems.map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setShowCommandPalette(false);
                        router.push(item.href);
                      }}
                      className="flex w-full items-center justify-between rounded-xl p-2.5 text-left hover:bg-surface transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-ink/70 group-hover:bg-accent group-hover:text-white transition-colors">
                          <item.icon size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink group-hover:text-accent transition-colors truncate">
                            {getNavLabel(item.label, lang)}
                          </p>
                          <p className="text-[11px] text-ink/50 truncate">
                            {item.description || item.href}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] font-medium text-ink/50 uppercase">
                          {item.section}
                        </span>
                        <ArrowRight size={14} className="text-ink/30 group-hover:text-accent transition-colors" />
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between border-t border-line/70 bg-surface/50 px-4 py-2 text-[10px] text-ink/50">
                <span>Pencarian Cepat Enterprise</span>
                <div className="flex items-center gap-2">
                  <span>↵ Pilih</span>
                  <span>Esc Tutup</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
