'use client';

import { Activity, MessageSquare, Send, Smartphone, Users, Award, CheckCircle, XCircle, Trash2, FileText, ArrowRight, Zap, Info, Shield, Loader2 } from 'lucide-react';
import { useState, FormEvent, useEffect } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Skeleton, CardSkeleton } from '@/components/common/Skeleton';
import { useAppSelector } from '@/store/hooks';
import { useGetDashboardStatsQuery } from '@/store/api/dashboardApi';
import { useTranslation } from '@/hooks/useTranslation';
import { useGetHRDNotesQuery, useCreateHRDNoteMutation, useDeleteHRDNoteMutation, useGetTeamsQuery } from '@/store/api/teamApi';
import { useGetUsersQuery } from '@/store/api/userApi';
import { AntiBanWidget } from '@/components/antiban';

export default function DashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const { data: statsRes, isLoading, isError } = useGetDashboardStatsQuery();
  const stats = statsRes?.data;
  const { lang, t: trans } = useTranslation();

  // Greeting integration
  const [currentDate, setCurrentDate] = useState('');
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    const hours = new Date().getHours();
    let greet = '';
    if (lang === 'id') {
      if (hours < 11) greet = 'Selamat Pagi';
      else if (hours < 15) greet = 'Selamat Siang';
      else if (hours < 18) greet = 'Selamat Sore';
      else greet = 'Selamat Malam';
    } else {
      if (hours < 12) greet = 'Good Morning';
      else if (hours < 17) greet = 'Good Afternoon';
      else greet = 'Good Evening';
    }
    setGreeting(greet);

    const options: Intl.DateTimeFormatOptions = { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    };
    setCurrentDate(new Date().toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', options));
  }, [lang]);

  // HRD Internal Notes integration
  const skipHrdQueries = user?.role !== 'hrd';
  const { data: notesRes } = useGetHRDNotesQuery(undefined, { skip: skipHrdQueries });
  const { data: teamsRes } = useGetTeamsQuery(undefined, { skip: skipHrdQueries });
  const { data: usersRes } = useGetUsersQuery(undefined, { skip: skipHrdQueries });

  const [createNote, { isLoading: creatingNote }] = useCreateHRDNoteMutation();
  const [deleteNote] = useDeleteHRDNoteMutation();

  const [noteTargetType, setNoteTargetType] = useState<'team' | 'user'>('team');
  const [noteTargetTeamID, setNoteTargetTeamID] = useState('');
  const [noteTargetUserID, setNoteTargetUserID] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteNotice, setNoteNotice] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null);
  const [hrdTab, setHrdTab] = useState<'monitoring' | 'roadmap'>('monitoring');

  async function handleCreateNote(e: FormEvent) {
    e.preventDefault();
    setNoteNotice(null);
    setNoteError(null);

    if (!noteContent.trim()) {
      setNoteError(lang === 'id' ? 'Konten catatan wajib diisi.' : 'Note content is required.');
      return;
    }

    const target_team_id = noteTargetType === 'team' ? (noteTargetTeamID ? Number(noteTargetTeamID) : undefined) : undefined;
    const target_user_id = noteTargetType === 'user' ? (noteTargetUserID ? Number(noteTargetUserID) : undefined) : undefined;

    if (noteTargetType === 'team' && !target_team_id) {
      setNoteError(lang === 'id' ? 'Silakan pilih tim tujuan.' : 'Please select a target team.');
      return;
    }
    if (noteTargetType === 'user' && !target_user_id) {
      setNoteError(lang === 'id' ? 'Silakan pilih staf tujuan.' : 'Please select a target staff member.');
      return;
    }

    try {
      await createNote({
        target_type: noteTargetType,
        target_team_id,
        target_user_id,
        content: noteContent.trim(),
      }).unwrap();
      setNoteContent('');
      setNoteTargetTeamID('');
      setNoteTargetUserID('');
      setNoteNotice(trans('hrdNoteSuccessCreate') as string);
    } catch (err) {
      setNoteError(lang === 'id' ? 'Gagal menyimpan catatan evaluasi.' : 'Failed to save evaluation note.');
    }
  }

  async function handleDeleteNote(id: number) {
    if (!window.confirm(trans('hrdNoteConfirmDelete') as string)) return;
    setNoteNotice(null);
    setNoteError(null);
    setDeletingNoteId(id);

    try {
      await deleteNote(id).unwrap();
      setNoteNotice(trans('hrdNoteSuccessDelete') as string);
    } catch (err) {
      setNoteError(lang === 'id' ? 'Gagal menghapus catatan evaluasi.' : 'Failed to delete evaluation note.');
    } finally {
      setDeletingNoteId(null);
    }
  }

  // Sidebar components
  const QuickActionsWidget = () => (
    <div className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
      <div className="flex items-center justify-between border-b border-line/60 pb-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-sky-600 text-white shadow-sm shadow-sky-100 dark:shadow-none">
            <Zap size={16} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-ink">{lang === 'id' ? 'Akses Cepat' : 'Quick Actions'}</h3>
            <p className="text-[11px] text-ink/50 leading-none mt-0.5">{lang === 'id' ? 'Tindakan operasional instan' : 'Instant operations'}</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-ink/60">
          Pintasan
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          href="/inbox"
          className="group flex flex-col items-start rounded-xl border border-line/70 bg-surface/30 p-3 transition-colors hover:bg-surface hover:border-sky-400/50 hover:shadow-2xs"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-sky-500 text-white mb-2 shadow-xs">
            <MessageSquare size={17} />
          </div>
          <span className="text-xs font-bold text-ink group-hover:text-sky-600 dark:group-hover:text-sky-400">Kotak Masuk</span>
          <span className="text-[10px] text-ink/50 mt-0.5 line-clamp-1">Tangani chat pelanggan</span>
        </Link>
        <Link
          href="/campaigns"
          className="group flex flex-col items-start rounded-xl border border-line/70 bg-surface/30 p-3 transition-colors hover:bg-surface hover:border-purple-400/50 hover:shadow-2xs"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-purple-400 to-purple-500 text-white mb-2 shadow-xs">
            <Send size={17} />
          </div>
          <span className="text-xs font-bold text-ink group-hover:text-purple-600 dark:group-hover:text-purple-400">Kampanye Blast</span>
          <span className="text-[10px] text-ink/50 mt-0.5 line-clamp-1">Kirim broadcast massal</span>
        </Link>
        <Link
          href="/devices"
          className="group flex flex-col items-start rounded-xl border border-line/70 bg-surface/30 p-3 transition-colors hover:bg-surface hover:border-accent/50 hover:shadow-2xs"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-accent/80 to-accent text-white mb-2 shadow-xs">
            <Smartphone size={17} />
          </div>
          <span className="text-xs font-bold text-ink group-hover:text-accent">Perangkat</span>
          <span className="text-[10px] text-ink/50 mt-0.5 line-clamp-1">Scan QR & gateway</span>
        </Link>
        <Link
          href="/contacts"
          className="group flex flex-col items-start rounded-xl border border-line/70 bg-surface/30 p-3 transition-colors hover:bg-surface hover:border-teal-400/50 hover:shadow-2xs"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-teal-400 to-teal-500 text-white mb-2 shadow-xs">
            <Users size={17} />
          </div>
          <span className="text-xs font-bold text-ink group-hover:text-teal-600 dark:group-hover:text-teal-400">Kontak CRM</span>
          <span className="text-[10px] text-ink/50 mt-0.5 line-clamp-1">Kelola & impor data</span>
        </Link>
      </div>
    </div>
  );

  return (
    <DashboardShell>
      <RoleGate>
        <div className="flex flex-col gap-6">
          {/* Executive Overview Greeting Banner */}
          <div className="relative overflow-hidden rounded-2xl border border-line bg-white p-5 shadow-xs transition-all">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex flex-col gap-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-accent/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                    <Shield size={11} />
                    {user?.role ? user.role.toUpperCase() : 'USER'} CONSOLE
                  </span>
                  <span className="hidden sm:inline text-xs text-ink/30">•</span>
                  <span className="text-xs text-ink/50 hidden sm:inline">
                    {lang === 'id' ? 'Cluster Operasional Aktif' : 'Operational Cluster Active'}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
                  {greeting ? `${greeting}, ${user?.name || 'User'}` : (lang === 'id' ? 'Selamat Datang!' : 'Welcome!')} 👋
                </h1>
                <p className="text-xs text-ink/65 leading-relaxed">
                  {lang === 'id'
                    ? 'Pantau performa layanan WhatsApp, manajemen perangkat, dan produktivitas tim secara real-time.'
                    : 'Monitor WhatsApp service performance, device management, and team productivity in real-time.'}
                </p>
              </div>

              {/* Status and Date Quick Badges */}
              <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-2 shrink-0">
                {currentDate && (
                  <div className="flex items-center gap-2 text-xs font-medium text-ink/70 bg-surface/80 px-3 py-1.5 rounded-lg border border-line/60">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{currentDate}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-700 bg-emerald-50/80 px-2.5 py-1 rounded-lg border border-emerald-200/60">
                  <span>Engine v2.4 Ready</span>
                  <span className="text-emerald-400">|</span>
                  <span>99.9% Uptime</span>
                </div>
              </div>
            </div>
          </div>

          {isLoading && (
            <div className="flex flex-col gap-6">
              {(user?.role === 'admin' || user?.role === 'cs') && (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              )}
              {user?.role === 'marketing' && (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              )}
              {user?.role === 'hrd' && (
                <div className="grid gap-6 xl:grid-cols-3">
                  <div className="flex flex-col gap-6 xl:col-span-2">
                    <div className="rounded-md border border-line bg-white p-5 shadow-sm space-y-4">
                      <Skeleton variant="text" className="h-4 w-48" />
                      <div className="space-y-3">
                        <Skeleton variant="rect" className="h-10 w-full" />
                        <Skeleton variant="rect" className="h-10 w-full" />
                        <Skeleton variant="rect" className="h-10 w-full" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-6">
                    <div className="rounded-md border border-line bg-white p-5 shadow-sm space-y-4">
                      <Skeleton variant="text" className="h-4 w-32" />
                      <div className="space-y-3">
                        <Skeleton variant="rect" className="h-12 w-full" />
                        <Skeleton variant="rect" className="h-12 w-full" />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {isError && (
            <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/20 dark:border-red-900/50 px-5 py-4 text-sm text-red-700 dark:text-red-400">
              {lang === 'id'
                ? 'Gagal memuat statistik. Pastikan server backend Anda online.'
                : 'Failed to load dashboard statistics. Make sure the backend server is online.'}
            </div>
          )}

          {!isLoading && !isError && stats && (
            <>
              {/* ─── CASE: ADMIN / CS ───────────────────────────────────────────── */}
              {(user?.role === 'admin' || user?.role === 'cs') && (
                <>
                  <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Link
                      href="/devices"
                      className={`group relative overflow-hidden rounded-xl border bg-white p-5 shadow-xs transition-colors ${
                        stats.activeDevices === 0
                          ? 'border-amber-300 ring-1 ring-amber-100/70 hover:border-amber-400'
                          : 'border-line hover:border-accent/40'
                      }`}
                    >
                      <div className={`absolute top-0 left-0 w-full h-[4px] ${
                        stats.activeDevices === 0 ? 'bg-amber-500' : 'bg-gradient-to-r from-accent/80 to-accent'
                      }`} />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Device Aktif' : 'Active Devices'}
                            </p>
                            {stats.activeDevices === 0 ? (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 border border-amber-200">
                                {lang === 'id' ? 'Perlu Scan QR' : 'Needs QR'}
                              </span>
                            ) : (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 border border-emerald-200">
                                Online
                              </span>
                            )}
                          </div>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.activeDevices}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {stats.activeDevices === 0
                              ? (lang === 'id' ? 'Belum ada nomor terhubung' : 'No active number connected')
                              : (lang === 'id' ? 'Perangkat WhatsApp terhubung' : 'Connected WhatsApp devices')}
                          </p>
                        </div>
                        <div className={`flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-xs ${
                          stats.activeDevices === 0
                            ? 'bg-gradient-to-br from-amber-400 to-amber-600 shadow-amber-100 dark:shadow-none'
                            : 'bg-gradient-to-br from-accent/80 to-accent shadow-accent/10 dark:shadow-none'
                        }`}>
                          <Smartphone size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{stats.activeDevices === 0 ? (lang === 'id' ? 'Hubungkan Sekarang' : 'Connect Now') : (lang === 'id' ? 'Lihat Perangkat' : 'View Devices')}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>

                    <Link
                      href="/contacts"
                      className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-accent/40"
                    >
                      <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-teal-400 to-teal-500" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Total Kontak' : 'Total Contacts'}
                            </p>
                            <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[9px] font-bold text-teal-700 border border-teal-200">
                              CRM Sync
                            </span>
                          </div>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.totalContacts}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {lang === 'id' ? 'Kontak terdaftar di CRM' : 'Registered CRM contacts'}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-teal-600 text-white shadow-xs">
                          <Users size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{lang === 'id' ? 'Lihat Kontak' : 'View Contacts'}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>

                    <Link
                      href="/inbox"
                      className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-sky-500/40"
                    >
                      <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-sky-400 to-sky-500" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Pesan Hari Ini' : 'Messages Today'}
                            </p>
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 border border-sky-200">
                              Trafik 24 Jam
                            </span>
                          </div>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.todayMessages}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {lang === 'id' ? 'Volume lalu lintas pesan' : 'Message traffic volume'}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-sky-600 text-white shadow-xs">
                          <MessageSquare size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{lang === 'id' ? 'Buka Inbox' : 'Open Inbox'}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>

                    <Link
                      href="/campaigns"
                      className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-purple-500/40"
                    >
                      <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-purple-400 to-purple-500" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Campaign Aktif' : 'Active Campaigns'}
                            </p>
                            <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[9px] font-bold text-purple-700 border border-purple-200">
                              Antrean Blast
                            </span>
                          </div>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.runningCampaigns}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {lang === 'id' ? 'Kampanye blast berjalan' : 'Running blast campaigns'}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-purple-400 to-purple-600 text-white shadow-xs">
                          <Send size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{lang === 'id' ? 'Lihat Kampanye' : 'View Campaigns'}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>
                  </section>

                  {/* 2-Column Section for AntiBan and Sidebars */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                      <AntiBanWidget />
                    </div>
                    <div className="lg:col-span-1 flex flex-col gap-6">
                      <QuickActionsWidget />
                    </div>
                  </div>
                </>
              )}

              {/* ─── CASE: MARKETING ───────────────────────────────────────────── */}
              {user?.role === 'marketing' && (
                <>
                  <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <Link
                      href="/contacts"
                      className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-accent/40"
                    >
                      <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-accent/80 to-accent" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                            {lang === 'id' ? 'Total Kontak (CRM)' : 'Total CRM Contacts'}
                          </p>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.totalContacts}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {lang === 'id' ? 'Jumlah basis data kontak' : 'Total contact databases'}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-accent/80 to-accent text-white shadow-xs">
                          <Users size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{lang === 'id' ? 'Lihat CRM' : 'View CRM'}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>

                    <Link
                      href="/templates"
                      className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-amber-500/40"
                    >
                      <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-amber-400 to-amber-500" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                            {lang === 'id' ? 'Template Pesan' : 'Message Templates'}
                          </p>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.totalTemplates}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {lang === 'id' ? 'Template pesan yang siap pakai' : 'Ready-to-use message templates'}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-xs">
                          <Award size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{lang === 'id' ? 'Lihat Template' : 'View Templates'}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>

                    <Link
                      href="/campaigns"
                      className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-purple-500/40"
                    >
                      <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-purple-400 to-purple-500" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                            {lang === 'id' ? 'Pesan Terkirim Manual' : 'Manual Messages Sent'}
                          </p>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{stats.totalManualMessagesSent}</p>
                          <p className="mt-1.5 text-xs font-semibold text-ink/60">
                            {lang === 'id' ? 'Jumlah kiriman pesan manual' : 'Messages sent manually'}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-purple-400 to-purple-600 text-white shadow-xs">
                          <Send size={22} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-1 text-[11px] font-bold text-accent transition-colors group-hover:text-accent/80">
                        <span>{lang === 'id' ? 'Lihat Kampanye' : 'View Campaigns'}</span>
                        <ArrowRight size={11} />
                      </div>
                    </Link>
                  </section>

                  {/* 2-Column Section for Marketing details and Sidebars */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                      <div className="rounded-xl border border-line bg-white p-6 shadow-sm transition-all duration-300 hover:shadow-md">
                        <div className="flex items-center gap-3 border-b border-line/60 pb-3.5 mb-4">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                            <Activity size={20} />
                          </div>
                          <div>
                            <h3 className="font-bold text-ink text-base">
                              {lang === 'id' ? 'Selamat Bekerja, Tim Marketing!' : 'Have a Great Work, Marketing Team!'}
                            </h3>
                            <p className="text-xs text-ink/50 leading-none mt-0.5">Operasional CRM & Kampanye Blast</p>
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-ink/70 leading-relaxed">
                          {lang === 'id' 
                            ? 'Gunakan menu navigasi untuk mengelola Kampanye Blast baru, mengunggah kontak pelanggan secara massal, atau memantau keefektifan Template Pesan yang siap digunakan oleh tim CS.'
                            : 'Use the navigation menu to manage new Blast Campaigns, upload customer contacts in bulk, or monitor the effectiveness of Message Templates ready for the CS team.'}
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                          <Link
                            href="/campaigns"
                            className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent/90 transition-colors shadow-sm"
                          >
                            <Send size={14} />
                            {lang === 'id' ? 'Buat Kampanye Blast' : 'Create Blast Campaign'}
                          </Link>
                          <Link
                            href="/contacts"
                            className="flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-xs font-bold text-ink/80 hover:bg-slate-50 transition-colors"
                          >
                            <Users size={14} />
                            {lang === 'id' ? 'Kelola Database Kontak' : 'Manage Contact Database'}
                          </Link>
                        </div>
                      </div>
                    </div>
                    <div className="lg:col-span-1 flex flex-col gap-6">
                      <QuickActionsWidget />
                    </div>
                  </div>
                </>
              )}

              {/* ─── CASE: HRD (TEAM ACTIVITY OVERVIEW) ────────────────────────── */}
              {user?.role === 'hrd' && (
                <div className="flex flex-col gap-6">
                  {/* Tabs Navigation */}
                  <div className="flex border-b border-line">
                    <button
                      onClick={() => setHrdTab('monitoring')}
                      className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-all border-b-2 whitespace-nowrap -mb-px ${
                        hrdTab === 'monitoring'
                          ? 'border-accent text-accent font-bold'
                          : 'border-transparent text-ink/50 hover:text-ink hover:bg-slate-50/50'
                      }`}
                    >
                      <Activity size={16} />
                      {lang === 'id' ? 'Aktivitas & Performa' : 'Activity & Performance'}
                    </button>
                    <button
                      onClick={() => setHrdTab('roadmap')}
                      className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-all border-b-2 whitespace-nowrap -mb-px ${
                        hrdTab === 'roadmap'
                          ? 'border-accent text-accent font-bold'
                          : 'border-transparent text-ink/50 hover:text-ink hover:bg-slate-50/50'
                      }`}
                    >
                      <Award size={16} />
                      {lang === 'id' ? 'Status Implementasi' : 'Implementation Status'}
                    </button>
                  </div>

                  {hrdTab === 'monitoring' && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                      {/* Left block - Tables & lists */}
                      <div className="flex flex-col gap-6 lg:col-span-2">
                        
                        {/* CS SLA average response time table */}
                        <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
                          <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                            <h2 className="text-base font-bold text-ink">
                              {lang === 'id' ? 'Kecepatan Respons Agen CS (SLA)' : 'CS Agent Response Speed (SLA)'}
                            </h2>
                            <p className="text-xs text-ink/50 mt-1">
                              {lang === 'id'
                                ? 'Rata-rata waktu respons sejak pesan pelanggan masuk pertama kali.'
                                : 'Average response time since client first messaged.'}
                            </p>
                          </div>
                          <div className="divide-y divide-line/60">
                            {(stats.csResponseTimes ?? []).length === 0 ? (
                              <div className="px-5 py-8 text-sm text-ink/45 text-center flex flex-col items-center justify-center">
                                <Info className="h-7 w-7 text-ink/30 mb-2" />
                                {lang === 'id' ? 'Belum ada data SLA CS yang terekam.' : 'No CS SLA records registered.'}
                              </div>
                            ) : (
                              (stats.csResponseTimes ?? []).map((cs) => (
                                <div key={cs.csName} className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50/50 transition-colors">
                                  <span className="text-xs sm:text-sm font-semibold text-ink/80">{cs.csName}</span>
                                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] sm:text-xs font-bold border transition-all duration-300 ${
                                    cs.avgResponseTimeSeconds < 60
                                      ? 'bg-accent/10 dark:bg-accent/20 text-accent dark:text-accent/90 border-accent/20 dark:border-accent/50'
                                      : cs.avgResponseTimeSeconds < 300
                                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/50'
                                        : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/50'
                                  }`}>
                                    {cs.avgResponseTimeSeconds.toFixed(1)} {lang === 'id' ? 'detik' : 'seconds'}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Marketing productivity stats table */}
                        <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
                          <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                            <h2 className="text-base font-bold text-ink">
                              {lang === 'id' ? 'Produktivitas Tim Marketing' : 'Marketing Team Productivity'}
                            </h2>
                            <p className="text-xs text-ink/50 mt-1">
                              {lang === 'id'
                                ? 'Jumlah kontak yang dibuat/diimpor dan pesan manual yang dikirim.'
                                : 'Number of contacts created/imported and manual messages sent.'}
                            </p>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                              <thead>
                                <tr className="border-b border-line bg-slate-50/50 dark:bg-slate-900/20 text-xs font-semibold uppercase tracking-wider text-ink/50">
                                  <th className="px-5 py-3.5">{lang === 'id' ? 'Nama Marketing' : 'Marketing Name'}</th>
                                  <th className="px-5 py-3.5 text-center">{lang === 'id' ? 'Kontak Diinput' : 'Contacts Created'}</th>
                                  <th className="px-5 py-3.5 text-center">{lang === 'id' ? 'Pesan Manual' : 'Manual Messages'}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line/60">
                                {(stats.marketingActivities ?? []).length === 0 ? (
                                  <tr>
                                    <td colSpan={3} className="px-5 py-8 text-center text-sm text-ink/45">
                                      <div className="flex flex-col items-center justify-center">
                                        <Info className="h-7 w-7 text-ink/30 mb-2" />
                                        {lang === 'id' ? 'Tidak ada staf marketing aktif.' : 'No active marketing staff found.'}
                                      </div>
                                    </td>
                                  </tr>
                                ) : (
                                  (stats.marketingActivities ?? []).map((m) => (
                                    <tr key={m.marketingName} className="hover:bg-slate-50/50 transition-colors">
                                      <td className="px-5 py-3.5 font-semibold text-ink/80">{m.marketingName}</td>
                                      <td className="px-5 py-3.5 text-center text-accent dark:text-accent/90 font-bold">{m.contactsCreated}</td>
                                      <td className="px-5 py-3.5 text-center text-purple-700 dark:text-purple-400 font-bold">{m.messagesSent}</td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Daily activity message counts */}
                        <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
                          <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                            <h2 className="text-base font-bold text-ink">
                              {lang === 'id' ? 'Volume Pesan Tim (7 Hari)' : 'Team Message Volume (7 Days)'}
                            </h2>
                            <p className="text-xs text-ink/50 mt-1">
                              {lang === 'id' ? 'Agregat pesan masuk dan keluar harian.' : 'Aggregated daily inbound and outbound volume.'}
                            </p>
                          </div>
                          <div className="flex flex-col gap-3.5 px-5 py-4">
                            {(stats.dailyMessageActivity ?? []).map((day) => (
                              <div key={day.date} className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between text-xs text-ink/70">
                                  <span className="font-semibold text-ink/80">{day.date}</span>
                                  <span className="flex items-center gap-2">
                                    <span className="flex items-center gap-1 text-[10px] text-ink/50">
                                      <span className="h-1.5 w-1.5 rounded-full bg-sky-400 inline-block"></span>
                                      Masuk: {day.inbound}
                                    </span>
                                    <span className="flex items-center gap-1 text-[10px] text-ink/50">
                                      <span className="h-1.5 w-1.5 rounded-full bg-purple-400 inline-block"></span>
                                      Keluar: {day.outbound}
                                    </span>
                                  </span>
                                </div>
                                <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/80">
                                  <div 
                                    className="bg-sky-400 transition-all duration-500 ease-out"
                                    style={{ width: `${(day.inbound + day.outbound) > 0 ? (day.inbound / (day.inbound + day.outbound)) * 100 : 0}%` }}
                                  />
                                  <div 
                                    className="bg-purple-400 transition-all duration-500 ease-out" 
                                    style={{ width: `${(day.inbound + day.outbound) > 0 ? (day.outbound / (day.inbound + day.outbound)) * 100 : 0}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                            <div className="mt-1 flex items-center justify-center gap-4 text-[10px] text-ink/40 font-bold tracking-wider uppercase border-t border-line/45 pt-3">
                              <div className="flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-sky-400"></span>
                                <span>{lang === 'id' ? 'Inbound (Masuk)' : 'Inbound'}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-purple-400"></span>
                                <span>{lang === 'id' ? 'Outbound (Keluar)' : 'Outbound'}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                      </div>

                      {/* Right block - WhatsApp Devices & Notes */}
                      <div className="flex flex-col gap-6">
                        {/* Device connectivity status */}
                        <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
                          <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                            <h2 className="text-base font-bold text-ink">
                              {lang === 'id' ? 'Status Perangkat WhatsApp' : 'WhatsApp Device Status'}
                            </h2>
                            <p className="text-xs text-ink/50 mt-1">
                              {lang === 'id' ? 'Status tautan koneksi perangkat pengirim.' : 'Link connection status of sending devices.'}
                            </p>
                          </div>
                          <div className="divide-y divide-line/60">
                            {(stats.deviceStatuses ?? []).length === 0 ? (
                              <div className="px-5 py-8 text-sm text-ink/45 text-center flex flex-col items-center justify-center">
                                <Info className="h-7 w-7 text-ink/30 mb-2" />
                                {lang === 'id' ? 'Tidak ada device terdaftar.' : 'No registered devices found.'}
                              </div>
                            ) : (
                              (stats.deviceStatuses ?? []).map((dev) => (
                                <div key={dev.deviceName} className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50/50 transition-colors">
                                  <div>
                                    <p className="text-xs sm:text-sm font-semibold text-ink/80">{dev.deviceName}</p>
                                    <p className="text-[10px] sm:text-xs text-ink/50 mt-0.5">{dev.phone || (lang === 'id' ? 'Tanpa nomor' : 'No phone number')}</p>
                                  </div>
                                  <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 border text-[10px] sm:text-xs font-bold transition-all duration-300 ${
                                    dev.isConnected
                                      ? 'bg-accent/10 dark:bg-accent/20 text-accent dark:text-accent/90 border-accent/20 dark:border-accent/50'
                                      : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/50'
                                  }`}>
                                    {dev.isConnected ? (
                                      <>
                                        <span className="relative flex h-2 w-2">
                                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent/70 opacity-75"></span>
                                          <span className="relative inline-flex rounded-full h-2 w-2 bg-accent"></span>
                                        </span>
                                        {lang === 'id' ? 'Tersambung' : 'Connected'}
                                      </>
                                    ) : (
                                      <>
                                        <span className="inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                                        Offline
                                      </>
                                    )}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* HRD Internal Notes Widget */}
                        <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden flex flex-col w-full transition-all duration-300 hover:shadow-md">
                          <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                            <h2 className="text-base font-bold text-ink">
                              {trans('hrdNoteTitle')}
                            </h2>
                            <p className="text-xs text-ink/50 mt-1">
                              {trans('hrdNoteDesc')}
                            </p>
                          </div>

                          {/* Notes list */}
                          <div className="divide-y divide-line/60 max-h-64 overflow-y-auto bg-slate-50/50 p-4 flex flex-col gap-3.5 custom-scrollbar">
                            {noteNotice ? <div className="rounded-lg border border-green-200 bg-green-50 px-3.5 py-2 text-xs text-green-700 font-semibold">{noteNotice}</div> : null}
                            {noteError ? <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 font-semibold">{noteError}</div> : null}

                            {(!notesRes?.data || notesRes.data.length === 0) ? (
                              <div className="py-6 text-center text-xs text-ink/45 flex flex-col items-center justify-center">
                                <Info className="h-7 w-7 text-ink/30 mb-1.5" />
                                {trans('hrdNoteEmpty')}
                              </div>
                            ) : (
                              notesRes.data.map((note) => {
                                const teamName = note.target_type === 'team' ? (teamsRes?.data?.find(t => t.id === note.target_team_id)?.name) : null;
                                const userName = note.target_type === 'user' ? (usersRes?.data?.find(u => u.id === note.target_user_id)?.name) : null;
                                return (
                                  <div key={note.id} className="rounded-lg border border-line bg-white p-3.5 shadow-sm flex justify-between gap-3 items-start transition-all hover:border-line/90">
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="rounded bg-accent/10 px-2 py-0.5 text-[9px] font-bold uppercase text-accent tracking-wider leading-none">
                                          {note.target_type === 'team' ? (lang === 'id' ? 'Tim' : 'Team') : (lang === 'id' ? 'Staf' : 'Staff')}
                                        </span>
                                        <span className="text-xs font-bold text-ink/80 truncate">
                                          {note.target_type === 'team' ? (teamName || 'Tim ' + note.target_team_id) : (userName || 'Staf ' + note.target_user_id)}
                                        </span>
                                      </div>
                                      <p className="mt-2 text-xs text-ink/75 whitespace-pre-wrap leading-relaxed">
                                        {note.content}
                                      </p>
                                      <span className="mt-2 inline-block text-[9px] text-ink/40 font-mono">
                                        {new Date(note.createdAt).toLocaleDateString()}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={deletingNoteId === note.id}
                                      onClick={() => handleDeleteNote(note.id)}
                                      className="rounded-md p-1.5 text-ink/40 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition-colors"
                                      title={lang === 'id' ? 'Hapus Catatan' : 'Delete Note'}
                                    >
                                      {deletingNoteId === note.id ? <Loader2 size={14} className="animate-spin text-red-600" /> : <Trash2 size={14} />}
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          {/* Add new note form */}
                          <form onSubmit={handleCreateNote} className="border-t border-line p-4 flex flex-col gap-3 bg-white">
                            <div className="flex gap-2">
                              <label className="flex items-center gap-1.5 text-xs text-ink/70 cursor-pointer">
                                <input
                                  type="radio"
                                  name="noteTargetType"
                                  value="team"
                                  checked={noteTargetType === 'team'}
                                  onChange={() => setNoteTargetType('team')}
                                  className="accent-accent"
                                />
                                {lang === 'id' ? 'Evaluasi Tim' : 'Team Evaluation'}
                              </label>
                              <label className="flex items-center gap-1.5 text-xs text-ink/70 cursor-pointer">
                                <input
                                  type="radio"
                                  name="noteTargetType"
                                  value="user"
                                  checked={noteTargetType === 'user'}
                                  onChange={() => setNoteTargetType('user')}
                                  className="accent-accent"
                                />
                                {lang === 'id' ? 'Evaluasi Personal' : 'Personal Evaluation'}
                              </label>
                            </div>

                            {noteTargetType === 'team' ? (
                              <select
                                value={noteTargetTeamID}
                                onChange={(e) => setNoteTargetTeamID(e.target.value)}
                                className="h-9 rounded-md border border-line bg-white px-3 text-xs text-ink focus:border-accent focus:outline-hidden"
                              >
                                <option value="">-- {lang === 'id' ? 'Pilih Tim' : 'Select Team'} --</option>
                                {(teamsRes?.data ?? []).map((t) => (
                                  <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                              </select>
                            ) : (
                              <select
                                value={noteTargetUserID}
                                onChange={(e) => setNoteTargetUserID(e.target.value)}
                                className="h-9 rounded-md border border-line bg-white px-3 text-xs text-ink focus:border-accent focus:outline-hidden"
                              >
                                <option value="">-- {lang === 'id' ? 'Pilih Staf' : 'Select Staff'} --</option>
                                {(usersRes?.data ?? []).map((u) => (
                                  <option key={u.id} value={u.id}>{u.name} ({u.role?.toUpperCase()})</option>
                                ))}
                              </select>
                            )}

                            <textarea
                              rows={3}
                              value={noteContent}
                              onChange={(e) => setNoteContent(e.target.value)}
                              placeholder={lang === 'id' ? 'Tulis evaluasi, misal: respon time CS-A lambat...' : 'Write evaluation, e.g. CS-A response time slow...'}
                              className="rounded-md border border-line bg-white p-2.5 text-xs text-ink focus:border-accent focus:outline-hidden resize-none"
                            />

                            <button
                              type="submit"
                              disabled={creatingNote || !noteContent.trim()}
                              className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-bold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors shadow-sm"
                            >
                              {creatingNote ? (
                                <>
                                  <Loader2 size={14} className="animate-spin" />
                                  <span>{trans('loading')}</span>
                                </>
                              ) : (
                                <>
                                  <FileText size={14} />
                                  <span>{trans('hrdNoteBtnAdd')}</span>
                                </>
                              )}
                            </button>
                          </form>
                        </div>

                      </div>
                    </div>
                  )}

                  {hrdTab === 'roadmap' && (
                    <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        { label: 'Role & RBAC MVP', desc: lang === 'id' ? 'Manajemen peran & otorisasi multi-role' : 'Multi-role authorization & management', icon: Shield, status: lang === 'id' ? 'Selesai' : 'Completed' },
                        { label: 'Manual Messaging Marketing', desc: lang === 'id' ? 'Kirim template pesan pemasaran manual' : 'Manual marketing template message sending', icon: Send, status: lang === 'id' ? 'Selesai' : 'Completed' },
                        { label: 'Shared Inbox CS', desc: lang === 'id' ? 'Kotak masuk bersama tim CS Agen' : 'Shared inbox for CS agent team', icon: MessageSquare, status: lang === 'id' ? 'Selesai' : 'Completed' },
                        { label: 'Team Activity Overview HRD', desc: lang === 'id' ? 'Pemantauan aktivitas dan performa tim' : 'Team performance & activity monitoring', icon: Activity, status: lang === 'id' ? 'Selesai' : 'Completed' }
                      ].map((item) => (
                        <div key={item.label} className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-xs transition-colors hover:border-accent/45">
                          <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-accent/80 to-accent" />
                          <div className="flex items-start justify-between gap-3 mb-4">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-accent/80 to-accent text-white shadow-xs">
                              <item.icon size={22} />
                            </div>
                            <span className="rounded-full bg-accent/10 text-accent font-bold px-2.5 py-0.5 text-[9px] uppercase tracking-wider">
                              {item.status}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-ink group-hover:text-accent transition-colors">{item.label}</h3>
                          <p className="text-ink/50 mt-1.5 text-[11px] leading-relaxed">{item.desc}</p>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              )}
            </>
          )}


        </div>
      </RoleGate>
    </DashboardShell>
  );
}
