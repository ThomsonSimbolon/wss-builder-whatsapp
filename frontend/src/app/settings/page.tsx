'use client';

import { useState, useEffect } from 'react';
import {
  Settings, Globe, Moon, Sun, Key, Webhook,
  FileText, Copy, Trash2, Check, RefreshCw,
  AlertTriangle, Users, Database, ShieldAlert,
  ArrowRight, Shield, Loader2, Clock, Zap, CheckCircle2
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Pagination } from '@/components/common/Pagination';
import { AuditLogTableRowSkeleton } from '@/components/common/Skeleton';
import {
  useGetAPIKeysQuery,
  useCreateAPIKeyMutation,
  useDeleteAPIKeyMutation,
  useGetWebhookQuery,
  useUpdateWebhookMutation,
  useTestWebhookMutation,
  useGetAuditLogsQuery,
  useGetBusinessHoursQuery,
  useUpdateBusinessHoursMutation,
  useTestBusinessHoursMutation,
  useGetAutoAssignmentQuery,
  useUpdateAutoAssignmentMutation,
  type BusinessHourSetting,
  type AutoAssignmentSetting
} from '@/store/api/settingsApi';
import { useGetUsersQuery } from '@/store/api/userApi';
import Link from 'next/link';
import { getFriendlyErrorMessage } from '@/utils/friendlyError';

// Multilingual Dictionary
const dict = {
  id: {
    general: "Umum",
    businessHours: "Jam Kerja & Auto-Reply",
    autoAssignment: "Distribusi Chat CS",
    usersAndRoles: "Staf & Peran",
    apiAndWebhook: "API & Webhook",
    auditLogs: "Audit Log",
    consoleLanguage: "Bahasa Konsol",
    interfaceTheme: "Tema Antarmuka",
    lightTheme: "Terang (Light Theme)",
    darkTheme: "Gelap (Dark Theme)",
    platformInfo: "Informasi Konsol",
    dbStatus: "Status DB Utama",
    redisStatus: "Status Redis Queue",
    webhookConfig: "Konfigurasi Webhook",
    webhookUrl: "Webhook URL",
    webhookSecret: "Webhook Secret (HMAC Signature)",
    subscribedEvents: "Event yang Disubskripsi",
    saveSettings: "Simpan Pengaturan",
    testWebhook: "Uji Webhook",
    apiKeyConfig: "Konfigurasi API Key",
    apiKeyName: "Nama API Key",
    generateKey: "Buat Key Baru",
    activeKeys: "API Key Aktif",
    keyName: "Nama",
    keyPrefix: "Prefiks Key",
    lastUsed: "Terakhir Digunakan",
    createdAt: "Dibuat Pada",
    actions: "Aksi",
    revoke: "Revoke",
    auditTitle: "Log Aktivitas Keamanan & Manajemen",
    userColumn: "Pelaku",
    actionColumn: "Aksi",
    targetColumn: "Target",
    ipColumn: "IP Address",
    timeColumn: "Waktu",
  },
  en: {
    general: "General",
    businessHours: "Business Hours & Auto-Reply",
    autoAssignment: "CS Auto-Assignment",
    usersAndRoles: "Users & Roles",
    apiAndWebhook: "API & Webhook",
    auditLogs: "Audit Logs",
    consoleLanguage: "Console Language",
    interfaceTheme: "Interface Theme",
    lightTheme: "Light Theme",
    darkTheme: "Dark Theme",
    platformInfo: "Console Info",
    dbStatus: "Main DB Status",
    redisStatus: "Redis Queue Status",
    webhookConfig: "Webhook Configuration",
    webhookUrl: "Webhook URL",
    webhookSecret: "Webhook Secret (HMAC Signature)",
    subscribedEvents: "Subscribed Events",
    saveSettings: "Save Settings",
    testWebhook: "Test Webhook",
    apiKeyConfig: "API Key Configuration",
    apiKeyName: "API Key Name",
    generateKey: "Generate New Key",
    activeKeys: "Active API Keys",
    keyName: "Name",
    keyPrefix: "Key Prefix",
    lastUsed: "Last Used",
    createdAt: "Created At",
    actions: "Actions",
    revoke: "Revoke",
    auditTitle: "Management & Security Activity Logs",
    userColumn: "User",
    actionColumn: "Action",
    targetColumn: "Target",
    ipColumn: "IP Address",
    timeColumn: "Time",
  }
};

type ActiveTab = 'general' | 'business_hours' | 'auto_assignment' | 'users' | 'api' | 'audit';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('general');
  const [lang, setLang] = useState<'id' | 'en'>('id');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Load language and theme preference
  useEffect(() => {
    const savedLang = localStorage.getItem('console-lang') as 'id' | 'en';
    if (savedLang) setLang(savedLang);

    const savedTheme = localStorage.getItem('console-theme') as 'light' | 'dark';
    if (savedTheme) {
      setTheme(savedTheme);
    } else {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    }
  }, []);

  // Sync translation strings
  const t = dict[lang];

  // Handler for locale change
  const handleLangChange = (newLang: 'id' | 'en') => {
    setLang(newLang);
    localStorage.setItem('console-lang', newLang);
    // Dispatch a storage event to force shell update
    window.dispatchEvent(new Event('local-settings-changed'));
  };

  // Handler for theme change
  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    localStorage.setItem('console-theme', newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    window.dispatchEvent(new Event('local-settings-changed'));
  };

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin']}>
        <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
          <PageHeader
            eyebrow="Admin"
            title="Settings"
            description="Fondasi pengaturan tenant, user management, role permission, webhook, API key, dan audit settings."
          />

          {/* TAB HEADERS */}
          <div className="flex gap-1.5 rounded-xl bg-surface/85 p-1.5 border border-line/65 shadow-xs overflow-x-auto whitespace-nowrap -mx-4 sm:mx-0 scrollbar-hide">
            <button
              onClick={() => setActiveTab('general')}
              className={`flex items-center gap-2 rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 outline-none touch-manipulation ${
                activeTab === 'general'
                  ? 'bg-white text-accent shadow-xs scale-[1.02]'
                  : 'text-ink/65 hover:text-ink hover:bg-white/45'
              }`}
            >
              <Settings size={15} className={activeTab === 'general' ? 'text-accent' : 'text-ink/45'} />
              <span>{t.general}</span>
            </button>
            <button
              onClick={() => setActiveTab('business_hours')}
              className={`flex items-center gap-2 rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 outline-none touch-manipulation ${
                activeTab === 'business_hours'
                  ? 'bg-white text-accent shadow-xs scale-[1.02]'
                  : 'text-ink/65 hover:text-ink hover:bg-white/45'
              }`}
            >
              <Clock size={15} className={activeTab === 'business_hours' ? 'text-accent' : 'text-ink/45'} />
              <span>{t.businessHours}</span>
            </button>
            <button
              onClick={() => setActiveTab('auto_assignment')}
              className={`flex items-center gap-2 rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 outline-none touch-manipulation ${
                activeTab === 'auto_assignment'
                  ? 'bg-white text-accent shadow-xs scale-[1.02]'
                  : 'text-ink/65 hover:text-ink hover:bg-white/45'
              }`}
            >
              <Zap size={15} className={activeTab === 'auto_assignment' ? 'text-accent' : 'text-ink/45'} />
              <span>{t.autoAssignment}</span>
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2 rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 outline-none touch-manipulation ${
                activeTab === 'users'
                  ? 'bg-white text-accent shadow-xs scale-[1.02]'
                  : 'text-ink/65 hover:text-ink hover:bg-white/45'
              }`}
            >
              <Users size={15} className={activeTab === 'users' ? 'text-accent' : 'text-ink/45'} />
              <span>{t.usersAndRoles}</span>
            </button>
            <button
              onClick={() => setActiveTab('api')}
              className={`flex items-center gap-2 rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 outline-none touch-manipulation ${
                activeTab === 'api'
                  ? 'bg-white text-accent shadow-xs scale-[1.02]'
                  : 'text-ink/65 hover:text-ink hover:bg-white/45'
              }`}
            >
              <Webhook size={15} className={activeTab === 'api' ? 'text-accent' : 'text-ink/45'} />
              <span>{t.apiAndWebhook}</span>
            </button>
            <button
              onClick={() => setActiveTab('audit')}
              className={`flex items-center gap-2 rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 outline-none touch-manipulation ${
                activeTab === 'audit'
                  ? 'bg-white text-accent shadow-xs scale-[1.02]'
                  : 'text-ink/65 hover:text-ink hover:bg-white/45'
              }`}
            >
              <FileText size={15} className={activeTab === 'audit' ? 'text-accent' : 'text-ink/45'} />
              <span>{t.auditLogs}</span>
            </button>
          </div>

          {/* TAB CONTENTS */}
          <div className="bg-white rounded-xl border border-line shadow-sm p-5 sm:p-6 min-h-[400px] transition-all duration-300 hover:shadow-md">
            {activeTab === 'general' && (
              <GeneralTab
                t={t}
                lang={lang}
                onLangChange={handleLangChange}
                theme={theme}
                onThemeChange={handleThemeChange}
              />
            )}
            {activeTab === 'business_hours' && <BusinessHoursTab t={t} lang={lang} />}
            {activeTab === 'auto_assignment' && <AutoAssignmentTab t={t} lang={lang} />}
            {activeTab === 'users' && <UsersTab t={t} />}
            {activeTab === 'api' && <ApiWebhookTab t={t} />}
            {activeTab === 'audit' && <AuditLogsTab t={t} />}
          </div>
        </div>
      </RoleGate>
    </DashboardShell>
  );
}

// ─── GENERAL TAB ─────────────────────────────────────────────────────────────
type TabProps = {
  t: typeof dict['id'];
  lang: 'id' | 'en';
  onLangChange: (l: 'id' | 'en') => void;
  theme: 'light' | 'dark';
  onThemeChange: (t: 'light' | 'dark') => void;
};

function GeneralTab({ t, lang, onLangChange, theme, onThemeChange }: TabProps) {
  return (
    <div className="w-full flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-bold text-ink flex items-center gap-2">
          <Globe size={16} className="text-accent shrink-0" />
          {t.consoleLanguage}
        </label>
        <select
          value={lang}
          onChange={(e) => onLangChange(e.target.value as 'id' | 'en')}
          className="w-full rounded-md border border-line px-3 py-2 text-sm bg-white focus:border-accent focus:outline-none touch-manipulation"
        >
          <option value="id">Bahasa Indonesia</option>
          <option value="en">English (US)</option>
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-bold text-ink flex items-center gap-2">
          {theme === 'dark' ? <Moon size={16} className="text-accent shrink-0" /> : <Sun size={16} className="text-accent shrink-0" />}
          {t.interfaceTheme}
        </label>
        <select
          value={theme}
          onChange={(e) => onThemeChange(e.target.value as 'light' | 'dark')}
          className="w-full rounded-md border border-line px-3 py-2 text-sm bg-white focus:border-accent focus:outline-none touch-manipulation"
        >
          <option value="light">{t.lightTheme}</option>
          <option value="dark">{t.darkTheme}</option>
        </select>
      </div>

      <div className="border-t border-line pt-5 mt-3 flex flex-col gap-3">
        <h3 className="text-sm font-bold text-ink flex items-center gap-2 uppercase tracking-wide">
          <Database size={15} className="text-accent shrink-0" />
          {t.platformInfo}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface/50 p-4 flex flex-col gap-1 transition-all duration-300 hover:border-accent/40">
            <span className="text-xs text-ink/50">{t.dbStatus}</span>
            <span className="text-sm font-bold text-accent dark:text-accent/90 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent animate-pulse shrink-0" />
              CONNECTED
            </span>
          </div>
          <div className="rounded-xl border border-line bg-surface/50 p-4 flex flex-col gap-1 transition-all duration-300 hover:border-accent/40">
            <span className="text-xs text-ink/50">{t.redisStatus}</span>
            <span className="text-sm font-bold text-accent dark:text-accent/90 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent animate-pulse shrink-0" />
              ACTIVE
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── USERS & ROLES TAB ───────────────────────────────────────────────────────
function UsersTab({ t }: { t: typeof dict['id'] }) {
  const { data: usersRes } = useGetUsersQuery({ page: 1, limit: 10 });
  const users = usersRes?.data ?? [];
  const total = usersRes?.meta?.total ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-line pb-4">
        <div className="flex-1">
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            <Shield size={18} className="text-accent shrink-0" />
            Manajemen Peran & Pengguna
          </h3>
          <p className="text-xs text-ink/65 mt-1">
            Lihat daftar staf aktif dan hak akses peran yang ditugaskan.
          </p>
        </div>
        <Link
          href="/users"
          className="inline-flex items-center justify-center gap-1.5 self-stretch sm:self-auto rounded-md bg-accent px-4 py-2.5 sm:py-2 text-xs font-bold text-white hover:bg-accent/90 shadow transition-all touch-manipulation"
        >
          Kelola User Management
          <ArrowRight size={14} />
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Role Permissions Matrix Summary */}
        <div className="md:col-span-1 rounded-xl border border-line bg-surface/50 p-5 flex flex-col gap-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-ink/65 flex items-center gap-1.5">
            <ShieldAlert size={14} className="text-warning shrink-0" />
            Hak Akses Peran (RBAC)
          </h4>
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-line/50 pb-2">
              <span className="font-semibold shrink-0">ADMIN</span>
              <span className="text-ink/60 text-right sm:text-left">Akses Penuh Sistem & Pengaturan</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-line/50 pb-2">
              <span className="font-semibold shrink-0">CS</span>
              <span className="text-ink/60 text-right sm:text-left">Shared Inbox & CRM Customer</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-line/50 pb-2">
              <span className="font-semibold shrink-0">MARKETING</span>
              <span className="text-ink/60 text-right sm:text-left">Import Contacts & Template Blast</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-line/50 pb-2">
              <span className="font-semibold shrink-0">HRD</span>
              <span className="text-ink/60 text-right sm:text-left">Pantau SLA CS & CRUD Team</span>
            </div>
          </div>
        </div>

        {/* User Summary List */}
        <div className="md:col-span-2 border border-line rounded-xl overflow-hidden flex flex-col transition-all duration-300 hover:shadow-md">
          <div className="bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 px-4 py-3.5 border-b border-line text-xs font-bold uppercase tracking-wider text-ink/60 flex justify-between">
            <span>Staf Konsol Terdaftar</span>
            <span>Total: {total}</span>
          </div>
          <div className="divide-y divide-line flex-1 overflow-x-auto">
            {users.slice(0, 5).map((u) => (
              <div key={u.id} className="px-4 py-3 flex justify-between items-center text-xs gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink truncate">{u.name}</p>
                  <p className="text-[10px] text-ink/50 truncate">{u.email}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                  u.role === 'admin'
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : u.role === 'hrd'
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      : u.role === 'marketing'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-accent/10 text-accent border border-accent/20 dark:border-accent/40 dark:bg-accent/25 dark:text-accent/90'
                }`}>
                  {u.role.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── API & WEBHOOK TAB ───────────────────────────────────────────────────────
function ApiWebhookTab({ t }: { t: typeof dict['id'] }) {
  // Webhook states
  const { data: webhookRes, refetch: refetchWebhook } = useGetWebhookQuery();
  const [updateWebhook, { isLoading: isUpdatingWebhook }] = useUpdateWebhookMutation();
  const [testWebhook, { isLoading: isTestingWebhook }] = useTestWebhookMutation();

  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [webhookActive, setWebhookActive] = useState(false);
  const [events, setEvents] = useState<string[]>([]);

  // Sync webhook response
  useEffect(() => {
    if (webhookRes?.data) {
      setWebhookUrl(webhookRes.data.url || '');
      setWebhookSecret(webhookRes.data.secret || '');
      setWebhookActive(webhookRes.data.is_active || false);
      setEvents(webhookRes.data.events || []);
    }
  }, [webhookRes]);

  // Toggle events selection
  const handleEventToggle = (event: string) => {
    setEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event]
    );
  };

  // Save webhook settings
  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateWebhook({
        url: webhookUrl,
        secret: webhookSecret,
        is_active: webhookActive,
        events
      }).unwrap();
      alert('Konfigurasi webhook berhasil disimpan.');
      refetchWebhook();
    } catch (err: any) {
      alert(getFriendlyErrorMessage(err, 'Gagal menyimpan konfigurasi webhook.'));
    }
  };

  // Test webhook URL connection
  const handleTestWebhook = async () => {
    if (!webhookUrl) {
      alert('Silakan isi Webhook URL terlebih dahulu.');
      return;
    }
    try {
      await testWebhook({ url: webhookUrl, secret: webhookSecret }).unwrap();
      alert('Tes koneksi berhasil! Server webhook Anda aktif dan merespons dengan benar.');
    } catch (err: any) {
      alert(getFriendlyErrorMessage(err, 'Uji koneksi webhook gagal. Pastikan alamat URL dapat dihubungi.'));
    }
  };

  // API Key states
  const { data: keysRes, refetch: refetchKeys } = useGetAPIKeysQuery();
  const [createKey, { isLoading: isCreatingKey }] = useCreateAPIKeyMutation();
  const [deleteKey] = useDeleteAPIKeyMutation();
  const [revokingKeyId, setRevokingKeyId] = useState<number | null>(null);

  const [newKeyName, setNewKeyName] = useState('');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const keys = keysRes?.data ?? [];

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName) return;
    try {
      const res = await createKey({ name: newKeyName }).unwrap();
      setGeneratedKey(res.data.key);
      setNewKeyName('');
      refetchKeys();
    } catch (err) {
      alert('Gagal membuat API Key.');
    }
  };

  const handleRevokeKey = async (id: number) => {
    if (confirm('Apakah Anda yakin ingin membatalkan/mencabut API Key ini secara permanen?')) {
      setRevokingKeyId(id);
      try {
        await deleteKey(id).unwrap();
        refetchKeys();
      } catch (err) {
        alert('Gagal mencabut API Key.');
      } finally {
        setRevokingKeyId(null);
      }
    }
  };

  const handleCopyKey = () => {
    if (generatedKey) {
      navigator.clipboard.writeText(generatedKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="grid gap-8 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-line">
      {/* WEBHOOK SECTION */}
      <div className="flex flex-col gap-5 pr-0 md:pr-6 pb-6 md:pb-0">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <Webhook size={18} className="text-accent shrink-0" />
          {t.webhookConfig}
        </h3>

        <form onSubmit={handleSaveWebhook} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-ink/75">{t.webhookUrl}</label>
            <input
              type="url"
              required
              placeholder="https://webhook.site/endpoint"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full rounded-md border border-line px-3 py-1.5 sm:py-2 text-sm focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-ink/75">{t.webhookSecret}</label>
            <input
              type="password"
              placeholder="Masukkan secret token untuk signature"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              className="w-full rounded-md border border-line px-3 py-1.5 sm:py-2 text-sm focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink/75">{t.subscribedEvents}</label>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-xs text-ink/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={events.includes('message:inbound')}
                  onChange={() => handleEventToggle('message:inbound')}
                  className="rounded border-line text-accent focus:ring-accent w-4 h-4"
                />
                Pesan Masuk (`message:inbound`)
              </label>
              <label className="flex items-center gap-2 text-xs text-ink/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={events.includes('message:outbound')}
                  onChange={() => handleEventToggle('message:outbound')}
                  className="rounded border-line text-accent focus:ring-accent w-4 h-4"
                />
                Pesan Keluar (`message:outbound`)
              </label>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={webhookActive}
                onChange={() => setWebhookActive(!webhookActive)}
                className="rounded border-line text-accent focus:ring-accent w-4 h-4"
              />
              Aktifkan Webhook Forwarder
            </label>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 border-t border-line pt-4 mt-2">
            <button
              type="submit"
              disabled={isUpdatingWebhook}
              className="w-full sm:flex-1 rounded-md bg-accent text-center py-2.5 sm:py-2 text-sm font-bold text-white hover:bg-accent/90 shadow disabled:opacity-50 touch-manipulation flex items-center justify-center gap-1.5 transition-colors"
            >
              {isUpdatingWebhook && <Loader2 size={15} className="animate-spin" />}
              <span>{isUpdatingWebhook ? 'Menyimpan...' : t.saveSettings}</span>
            </button>
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={isTestingWebhook}
              className="w-full sm:flex-1 rounded-md border border-line text-center py-2.5 sm:py-2 text-sm font-semibold text-ink/75 hover:bg-surface flex items-center justify-center gap-1.5 disabled:opacity-50 touch-manipulation transition-colors"
            >
              <RefreshCw size={14} className={isTestingWebhook ? 'animate-spin' : ''} />
              <span>{t.testWebhook}</span>
            </button>
          </div>
        </form>
      </div>

      {/* API KEY SECTION */}
      <div className="flex flex-col gap-5 pl-0 md:pl-6 pt-6 md:pt-0">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <Key size={18} className="text-accent" />
          {t.apiKeyConfig}
        </h3>

        {/* Generate Form */}
        <form onSubmit={handleGenerateKey} className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-ink/75">{t.apiKeyName}</label>
          <div className="flex flex-col sm:flex-row gap-2 items-center w-full">
            <input
              type="text"
              required
              placeholder="e.g. Integrasi CRM Prod"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              className="flex-1 w-full rounded-md border border-line px-3 h-10 text-sm focus:border-accent focus:outline-none bg-white text-ink"
            />
            <button
              type="submit"
              disabled={isCreatingKey}
              className="w-full sm:w-auto h-10 rounded-md bg-accent px-4 text-xs sm:text-sm font-bold text-white hover:bg-accent/90 shadow disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0 transition-all duration-200"
            >
              {isCreatingKey && <Loader2 size={15} className="animate-spin" />}
              <span>{t.generateKey}</span>
            </button>
          </div>
        </form>

        {/* Safe Copy block */}
        {generatedKey && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
              <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle size={14} className="shrink-0" />
                Simpan API Key Anda Sekarang!
              </span>
              <button
                onClick={handleCopyKey}
                className="flex items-center gap-1 text-[10px] font-bold text-amber-900 border border-amber-200 px-2 py-1 rounded hover:bg-amber-100/50 touch-manipulation"
              >
                {copied ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
                {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            <p className="text-[10px] text-amber-700 leading-normal">
              API Key di bawah hanya akan ditampilkan **satu kali ini**. Harap salin dan simpan di tempat aman sebelum menutup halaman.
            </p>
            <div className="overflow-x-auto max-w-full">
              <code className="rounded border border-amber-300 bg-amber-100/40 px-2.5 py-1.5 text-xs text-amber-950 select-all font-mono font-bold whitespace-nowrap inline-block">
                {generatedKey}
              </code>
            </div>
          </div>
        )}

        {/* Existing Keys Table */}
        <div className="border border-line rounded-xl overflow-hidden flex flex-col transition-all duration-300 hover:shadow-md">
          <div className="bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 px-4 py-3.5 border-b border-line text-xs font-bold uppercase tracking-wider text-ink/60">
            {t.activeKeys}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-ink/50">
                  <th className="px-4 py-2">{t.keyName}</th>
                  <th className="px-4 py-2">{t.keyPrefix}</th>
                  <th className="px-4 py-2">{t.lastUsed}</th>
                  <th className="px-4 py-2 text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {keys.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-5 text-center text-ink/40">
                      Belum ada API Key aktif.
                    </td>
                  </tr>
                ) : (
                  keys.map((k) => (
                    <tr key={k.ID} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-semibold text-ink">{k.name}</td>
                      <td className="px-4 py-3 font-mono text-ink/70">{k.prefix}</td>
                      <td className="px-4 py-3 text-ink/65">
                        {k.last_used_at
                          ? new Date(k.last_used_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={revokingKeyId === k.ID}
                          onClick={() => handleRevokeKey(k.ID)}
                          title={t.revoke}
                          className="text-red-600 hover:text-red-700 p-1 rounded hover:bg-red-50 inline-flex items-center justify-center border border-red-100 disabled:opacity-50 transition-colors"
                        >
                          {revokingKeyId === k.ID ? (
                            <Loader2 size={13} className="animate-spin text-red-600" />
                          ) : (
                            <Trash2 size={13} />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── AUDIT LOGS TAB ──────────────────────────────────────────────────────────
function AuditLogsTab({ t }: { t: typeof dict['id'] }) {
  const [page, setPage] = useState(1);
  const { data: auditRes, isLoading } = useGetAuditLogsQuery({ page, limit: 10 });

  const logs = auditRes?.data ?? [];
  const total = auditRes?.meta?.total ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <ShieldAlert size={18} className="text-accent" />
          {t.auditTitle}
        </h3>
        <p className="text-xs text-ink/65 mt-1">
          Menampilkan catatan aktivitas operator dalam melacak perubahan keamanan, pengaturan, dan login.
        </p>
      </div>

      {isLoading ? (
        <div className="border border-line rounded-lg overflow-hidden shadow-xs bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface text-[10px] font-bold uppercase tracking-wider text-ink/60">
                  <th className="px-4 py-3 w-[150px]">{t.timeColumn}</th>
                  <th className="px-4 py-3">{t.userColumn}</th>
                  <th className="px-4 py-3">{t.actionColumn}</th>
                  <th className="px-4 py-3">{t.targetColumn}</th>
                  <th className="px-4 py-3 w-[120px]">{t.ipColumn}</th>
                </tr>
              </thead>
              <tbody>
                <AuditLogTableRowSkeleton rows={5} />
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="border border-line rounded-xl overflow-hidden flex flex-col justify-between shadow-sm bg-white transition-all duration-300 hover:shadow-md">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 text-[10px] font-bold uppercase tracking-wider text-ink/60">
                  <th className="px-4 py-3 w-[150px]">{t.timeColumn}</th>
                  <th className="px-4 py-3">{t.userColumn}</th>
                  <th className="px-4 py-3">{t.actionColumn}</th>
                  <th className="px-4 py-3">{t.targetColumn}</th>
                  <th className="px-4 py-3 w-[120px]">{t.ipColumn}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-medium text-ink/75">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-ink/40">
                      Belum ada audit log terekam.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.ID} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 text-ink/50">
                        {new Date(log.CreatedAt).toLocaleString('id-ID', {
                          dateStyle: 'short',
                          timeStyle: 'medium',
                        })}
                      </td>
                      <td className="px-4 py-3 font-semibold text-ink">{log.user_email}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded px-2 py-0.5 text-[9px] font-bold tracking-wider ${
                          log.action.includes('REVOKE') || log.action.includes('DELETE')
                            ? 'bg-red-50 text-red-700 border border-red-100'
                            : log.action.includes('CREATE') || log.action.includes('UPDATE')
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                              : 'bg-slate-100 text-slate-700'
                        }`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink/70 font-mono text-[10px] break-all">{log.target}</td>
                      <td className="px-4 py-3 font-mono text-ink/60">{log.ip_address}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            total={total}
            limit={10}
            onPageChange={(p) => setPage(p)}
          />
        </div>
      )}
    </div>
  );
}

// ─── BUSINESS HOURS TAB ───────────────────────────────────────────────────────
function BusinessHoursTab({ t, lang }: { t: typeof dict['id']; lang: 'id' | 'en' }) {
  const { data: bhRes, isLoading } = useGetBusinessHoursQuery();
  const [updateBH, { isLoading: isSaving }] = useUpdateBusinessHoursMutation();
  const [testBH, { isLoading: isTesting, data: testRes }] = useTestBusinessHoursMutation();

  const [form, setForm] = useState<Partial<BusinessHourSetting>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (bhRes?.data) {
      setForm(bhRes.data);
    }
  }, [bhRes]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await updateBH(form).unwrap();
      setNotice(lang === 'id' ? 'Jadwal jam kerja & pesan auto-reply berhasil disimpan.' : 'Business hours & auto-reply settings saved successfully.');
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    }
  }

  async function handleTest() {
    setNotice(null);
    setError(null);
    try {
      await testBH().unwrap();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-sm text-ink/50">
        <Loader2 className="animate-spin mr-2" size={18} />
        {lang === 'id' ? 'Memuat konfigurasi jam kerja...' : 'Loading business hours...'}
      </div>
    );
  }

  type DayScheduleConfig = {
    name: string;
    enabledKey: keyof BusinessHourSetting;
    startKey: keyof BusinessHourSetting;
    endKey: keyof BusinessHourSetting;
  };

  const dayRows: DayScheduleConfig[] = [
    { name: lang === 'id' ? 'Senin' : 'Monday', enabledKey: 'monday_enabled', startKey: 'monday_start', endKey: 'monday_end' },
    { name: lang === 'id' ? 'Selasa' : 'Tuesday', enabledKey: 'tuesday_enabled', startKey: 'tuesday_start', endKey: 'tuesday_end' },
    { name: lang === 'id' ? 'Rabu' : 'Wednesday', enabledKey: 'wednesday_enabled', startKey: 'wednesday_start', endKey: 'wednesday_end' },
    { name: lang === 'id' ? 'Kamis' : 'Thursday', enabledKey: 'thursday_enabled', startKey: 'thursday_start', endKey: 'thursday_end' },
    { name: lang === 'id' ? 'Jumat' : 'Friday', enabledKey: 'friday_enabled', startKey: 'friday_start', endKey: 'friday_end' },
    { name: lang === 'id' ? 'Sabtu' : 'Saturday', enabledKey: 'saturday_enabled', startKey: 'saturday_start', endKey: 'saturday_end' },
    { name: lang === 'id' ? 'Minggu' : 'Sunday', enabledKey: 'sunday_enabled', startKey: 'sunday_start', endKey: 'sunday_end' },
  ];

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 border-b border-line pb-4">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <Clock size={18} className="text-accent" />
          {lang === 'id' ? 'Jadwal Jam Kerja & Pesan Otomatis (Out of Office)' : 'Business Hours & Out of Office Auto-Reply'}
        </h3>
        <p className="text-xs text-ink/60">
          {lang === 'id'
            ? 'Atur jadwal jam operasional tim Anda. Pesan auto-reply akan otomatis terkirim saat pelanggan menghubungi di luar jam kerja ini.'
            : 'Set your team operating hours. Auto-reply will automatically respond when customers message outside these hours.'}
        </p>
      </div>

      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-800 flex items-center gap-2">
          <AlertTriangle size={16} className="text-red-600 shrink-0" />
          {error}
        </div>
      )}

      {/* Main Master Switches */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface/40 p-4 flex items-center justify-between">
          <div>
            <span className="text-sm font-bold text-ink block">{lang === 'id' ? 'Status Auto-Reply' : 'Auto-Reply Status'}</span>
            <span className="text-xs text-ink/50">{lang === 'id' ? 'Kirim pesan otomatis saat di luar jam kerja' : 'Send auto-reply when outside hours'}</span>
          </div>
          <input
            type="checkbox"
            checked={!!form.is_auto_reply_active}
            onChange={(e) => setForm({ ...form, is_auto_reply_active: e.target.checked })}
            className="h-5 w-5 accent-accent cursor-pointer"
          />
        </div>

        <div className="rounded-xl border border-line bg-surface/40 p-4 flex flex-col gap-1">
          <label className="text-sm font-bold text-ink">{lang === 'id' ? 'Zona Waktu (Timezone)' : 'Timezone'}</label>
          <input
            type="text"
            value={form.timezone || 'Asia/Jakarta'}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            className="rounded-md border border-line px-3 py-1.5 text-xs bg-white focus:border-accent focus:outline-none"
            placeholder="Asia/Jakarta"
          />
        </div>
      </div>

      {/* Weekly Schedule Table */}
      <div className="flex flex-col gap-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-ink/50">
          {lang === 'id' ? 'Jadwal Jam Kerja Mingguan' : 'Weekly Working Hours'}
        </h4>
        <div className="rounded-xl border border-line overflow-hidden">
          <div className="divide-y divide-line">
            {dayRows.map((day) => {
              const isEnabled = !!form[day.enabledKey];
              const startTime = (form[day.startKey] as string) || '08:30';
              const endTime = (form[day.endKey] as string) || '17:30';

              return (
                <div key={day.name} className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 gap-3 hover:bg-surface/30 transition-colors">
                  <div className="flex items-center gap-3 w-36 shrink-0">
                    <input
                      type="checkbox"
                      checked={isEnabled}
                      onChange={(e) => setForm({ ...form, [day.enabledKey]: e.target.checked })}
                      className="h-4 w-4 accent-accent cursor-pointer"
                      id={`day-${day.name}`}
                    />
                    <label htmlFor={`day-${day.name}`} className="text-sm font-semibold text-ink cursor-pointer">
                      {day.name}
                    </label>
                  </div>

                  {isEnabled ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-ink/50">{lang === 'id' ? 'Buka:' : 'Open:'}</span>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setForm({ ...form, [day.startKey]: e.target.value })}
                        className="rounded border border-line bg-white px-2 py-1 text-xs font-medium focus:border-accent focus:outline-none"
                      />
                      <span className="text-ink/40">—</span>
                      <span className="text-ink/50">{lang === 'id' ? 'Tutup:' : 'Close:'}</span>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setForm({ ...form, [day.endKey]: e.target.value })}
                        className="rounded border border-line bg-white px-2 py-1 text-xs font-medium focus:border-accent focus:outline-none"
                      />
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-ink/40 italic">
                      {lang === 'id' ? 'Libur / Tutup' : 'Closed / Off'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Out of Office Message Template */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-bold text-ink">
          {lang === 'id' ? 'Teks Pesan Balasan Otomatis (Out of Office)' : 'Out of Office Message Template'}
        </label>
        <textarea
          rows={3}
          value={form.out_of_office_message || ''}
          onChange={(e) => setForm({ ...form, out_of_office_message: e.target.value })}
          className="rounded-lg border border-line p-3 text-sm bg-white focus:border-accent focus:outline-none leading-relaxed"
          placeholder="Halo! Terima kasih telah menghubungi kami. Saat ini kami sedang berada di luar jam operasional..."
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-ink/50 gap-2">
          <span>{lang === 'id' ? 'Jeda Anti-Spam (Cooldown):' : 'Anti-Spam Cooldown:'}</span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={10}
              max={1440}
              value={form.cooldown_minutes || 360}
              onChange={(e) => setForm({ ...form, cooldown_minutes: Number(e.target.value) })}
              className="w-20 rounded border border-line px-2 py-1 text-xs bg-white text-right"
            />
            <span>{lang === 'id' ? 'menit (default: 360 mnt / 6 jam)' : 'minutes (default: 360 min)'}</span>
          </div>
        </div>
      </div>

      {/* Action Buttons & Simulation Test */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-line">
        <button
          type="button"
          onClick={handleTest}
          disabled={isTesting}
          className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface/70 px-4 py-2.5 text-xs font-bold text-ink/75 hover:bg-surface hover:text-ink transition-colors"
        >
          {isTesting ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          {lang === 'id' ? 'Uji Simulasi Jam Kerja Sekarang' : 'Test Business Hours Status Now'}
        </button>

        <button
          type="submit"
          disabled={isSaving}
          className="flex items-center justify-center gap-2 rounded-lg bg-accent px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-accent/90 transition-colors disabled:opacity-50"
        >
          {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          {t.saveSettings}
        </button>
      </div>

      {/* Test Simulation Result Drawer / Banner */}
      {testRes?.data && (
        <div className={`rounded-xl border p-4 text-xs flex flex-col gap-1.5 transition-all animate-in fade-in ${
          testRes.data.is_within_hours
            ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
            : 'bg-amber-50/80 border-amber-200 text-amber-900'
        }`}>
          <div className="flex items-center gap-2 font-bold text-sm">
            <span className={`h-2.5 w-2.5 rounded-full ${testRes.data.is_within_hours ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
            {testRes.data.is_within_hours
              ? (lang === 'id' ? 'STATUS SAAT INI: DALAM JAM OPERASIONAL' : 'CURRENT STATUS: WITHIN BUSINESS HOURS')
              : (lang === 'id' ? 'STATUS SAAT INI: DI LUAR JAM OPERASIONAL (Auto-Reply Aktif)' : 'CURRENT STATUS: OUTSIDE BUSINESS HOURS (Auto-Reply Active)')}
          </div>
          <p className="text-[11px] opacity-80">
            Waktu Server: {new Date(testRes.data.server_time).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium' })}
          </p>
          {!testRes.data.is_within_hours && testRes.data.out_of_office_message && (
            <div className="mt-1 rounded-lg bg-white/70 p-2.5 border border-amber-200/60 font-mono text-[11px]">
              "{testRes.data.out_of_office_message}"
            </div>
          )}
        </div>
      )}
    </form>
  );
}

// ─── AUTO ASSIGNMENT TAB ──────────────────────────────────────────────────────
function AutoAssignmentTab({ t, lang }: { t: typeof dict['id']; lang: 'id' | 'en' }) {
  const { data: aaRes, isLoading } = useGetAutoAssignmentQuery();
  const [updateAA, { isLoading: isSaving }] = useUpdateAutoAssignmentMutation();

  const [enabled, setEnabled] = useState(true);
  const [strategy, setStrategy] = useState('round_robin');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (aaRes?.data) {
      setEnabled(aaRes.data.is_enabled);
      setStrategy(aaRes.data.strategy || 'round_robin');
    }
  }, [aaRes]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await updateAA({ is_enabled: enabled, strategy }).unwrap();
      setNotice(lang === 'id' ? 'Pengaturan distribusi chat CS berhasil disimpan.' : 'Auto-assignment settings saved successfully.');
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-sm text-ink/50">
        <Loader2 className="animate-spin mr-2" size={18} />
        {lang === 'id' ? 'Memuat pengaturan distribusi...' : 'Loading auto assignment...'}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6 max-w-2xl">
      <div className="flex flex-col gap-1 border-b border-line pb-4">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <Zap size={18} className="text-accent" />
          {lang === 'id' ? 'Distribusi Chat Otomatis (Auto-Assignment)' : 'Customer Chat Auto-Assignment'}
        </h3>
        <p className="text-xs text-ink/60">
          {lang === 'id'
            ? 'Secara otomatis membagikan percakapan pelanggan baru kepada agen Customer Service yang berstatus ONLINE.'
            : 'Automatically assign incoming customer chats to ONLINE Customer Service agents.'}
        </p>
      </div>

      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-800 flex items-center gap-2">
          <AlertTriangle size={16} className="text-red-600 shrink-0" />
          {error}
        </div>
      )}

      {/* Switch Toggle */}
      <div className="rounded-xl border border-line bg-surface/40 p-4 flex items-center justify-between">
        <div>
          <span className="text-sm font-bold text-ink block">
            {lang === 'id' ? 'Aktifkan Pembagian Chat Otomatis' : 'Enable Auto-Assignment'}
          </span>
          <span className="text-xs text-ink/50">
            {lang === 'id'
              ? 'Jika nonaktif, chat baru akan tetap masuk antrean Unassigned'
              : 'If disabled, new chats remain in the Unassigned queue'}
          </span>
        </div>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="h-5 w-5 accent-accent cursor-pointer"
        />
      </div>

      {/* Strategy Selector */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-bold text-ink">
          {lang === 'id' ? 'Metode / Strategi Pembagian' : 'Distribution Strategy'}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`cursor-pointer rounded-xl border p-3.5 flex flex-col gap-1 transition-all ${
            strategy === 'round_robin'
              ? 'border-accent bg-accent/5 ring-1 ring-accent'
              : 'border-line bg-white hover:bg-surface/50'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                <RefreshCw size={13} className="text-accent" />
                Round-Robin (Bergantian)
              </span>
              <input
                type="radio"
                name="strategy"
                value="round_robin"
                checked={strategy === 'round_robin'}
                onChange={(e) => setStrategy(e.target.value)}
                className="accent-accent cursor-pointer"
              />
            </div>
            <p className="text-[11px] text-ink/60 mt-1">
              {lang === 'id'
                ? 'Chat dibagikan bergantian secara merata antar agen CS yang berstatus Online.'
                : 'Chats are distributed equally in turn among online CS agents.'}
            </p>
          </label>
        </div>
      </div>

      {/* Logic Guide Banner */}
      <div className="rounded-xl border border-line/80 bg-surface/30 p-4 text-xs flex flex-col gap-1.5">
        <span className="font-bold text-ink flex items-center gap-1.5">
          <Shield size={14} className="text-accent" />
          {lang === 'id' ? 'Aturan Kerja Algoritma Auto-Assign:' : 'Auto-Assign Logic Rules:'}
        </span>
        <ul className="list-disc list-inside text-ink/70 text-[11px] space-y-1">
          <li>Hanya agen dengan role <strong>Customer Service (CS)</strong> yang berstatus <strong>Online</strong> yang akan menerima limpahan chat.</li>
          <li>Agen yang sedang berstatus <strong>Istirahat (Away)</strong>, <strong>Sibuk (Busy)</strong>, atau <strong>Offline</strong> otomatis dilewati oleh sistem.</li>
          <li>Pelanggan lama yang sudah memiliki CS penanggung jawab tetap akan dihubungkan ke CS tersebut.</li>
        </ul>
      </div>

      <div className="flex justify-end pt-3 border-t border-line">
        <button
          type="submit"
          disabled={isSaving}
          className="flex items-center justify-center gap-2 rounded-lg bg-accent px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-accent/90 transition-colors disabled:opacity-50"
        >
          {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          {t.saveSettings}
        </button>
      </div>
    </form>
  );
}

