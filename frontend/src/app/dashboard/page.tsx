'use client';

import { Activity, MessageSquare, Send, Smartphone, Users, Award, CheckCircle, XCircle, Trash2, FileText } from 'lucide-react';
import { useState, FormEvent } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Skeleton, CardSkeleton } from '@/components/common/Skeleton';
import { useAppSelector } from '@/store/hooks';
import { useGetDashboardStatsQuery } from '@/store/api/dashboardApi';
import { useTranslation } from '@/hooks/useTranslation';
import { useGetHRDNotesQuery, useCreateHRDNoteMutation, useDeleteHRDNoteMutation, useGetTeamsQuery } from '@/store/api/teamApi';
import { useGetUsersQuery } from '@/store/api/userApi';

export default function DashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const { data: statsRes, isLoading, isError } = useGetDashboardStatsQuery();
  const stats = statsRes?.data;
  const { lang, t: trans } = useTranslation();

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

    try {
      await deleteNote(id).unwrap();
      setNoteNotice(trans('hrdNoteSuccessDelete') as string);
    } catch (err) {
      setNoteError(lang === 'id' ? 'Gagal menghapus catatan evaluasi.' : 'Failed to delete evaluation note.');
    }
  }

  return (
    <DashboardShell>
      <RoleGate>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={user?.role ? user.role.toUpperCase() : 'USER'}
            title={lang === 'id' ? 'Dashboard Utama' : 'Main Dashboard'}
            description={
              lang === 'id'
                ? 'Pantau performa layanan WhatsApp, manajemen perangkat, dan produktivitas tim secara real-time.'
                : 'Monitor WhatsApp service performance, device management, and team productivity in real-time.'
            }
          />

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
            <div className="rounded-md border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {lang === 'id'
                ? 'Gagal memuat statistik. Pastikan server backend Anda online.'
                : 'Failed to load dashboard statistics. Make sure the backend server is online.'}
            </div>
          )}

          {!isLoading && !isError && stats && (
            <>
              {/* ─── CASE: ADMIN / CS ───────────────────────────────────────────── */}
              {(user?.role === 'admin' || user?.role === 'cs') && (
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Device Aktif' : 'Active Devices'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.activeDevices}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                        <Smartphone size={20} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Total Kontak' : 'Total Contacts'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.totalContacts}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/10 text-accent">
                        <Users size={20} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Pesan Hari Ini' : 'Messages Today'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.todayMessages}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-50 text-blue-600">
                        <MessageSquare size={20} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Campaign Aktif' : 'Active Campaigns'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.runningCampaigns}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-purple-50 text-purple-600">
                        <Send size={20} />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* ─── CASE: MARKETING ───────────────────────────────────────────── */}
              {user?.role === 'marketing' && (
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Total Kontak (CRM)' : 'Total CRM Contacts'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.totalContacts}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                        <Users size={20} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Template Pesan' : 'Message Templates'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.totalTemplates}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/10 text-accent">
                        <Award size={20} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-ink/60">
                          {lang === 'id' ? 'Pesan Terkirim Manual' : 'Manual Messages Sent'}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-ink">{stats.totalManualMessagesSent}</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-purple-50 text-purple-600">
                        <Send size={20} />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* ─── CASE: HRD (TEAM ACTIVITY OVERVIEW) ────────────────────────── */}
              {user?.role === 'hrd' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

                  {/* Left block - Tables & lists */}
                  <div className="flex flex-col gap-6 lg:col-span-2">
                    
                    {/* CS SLA average response time table */}
                    <div className="rounded-md border border-line bg-white shadow-sm">
                      <div className="border-b border-line px-5 py-4">
                        <h2 className="text-base font-semibold text-ink">
                          {lang === 'id' ? 'Kecepatan Respons Agen CS (SLA)' : 'CS Agent Response Speed (SLA)'}
                        </h2>
                        <p className="text-xs text-ink/60">
                          {lang === 'id'
                            ? 'Rata-rata waktu respons sejak pesan pelanggan masuk pertama kali.'
                            : 'Average response time since client first messaged.'}
                        </p>
                      </div>
                      <div className="divide-y divide-line">
                        {(stats.csResponseTimes ?? []).length === 0 ? (
                          <div className="px-5 py-6 text-sm text-ink/45 text-center">
                            {lang === 'id' ? 'Belum ada data SLA CS yang terekam.' : 'No CS SLA records registered.'}
                          </div>
                        ) : (
                          (stats.csResponseTimes ?? []).map((cs) => (
                            <div key={cs.csName} className="flex items-center justify-between px-5 py-3.5">
                              <span className="text-xs sm:text-sm font-semibold text-ink">{cs.csName}</span>
                              <span className={`rounded-full px-2 sm:px-3 py-0.5 sm:py-1 text-[10px] sm:text-xs font-bold ${
                                cs.avgResponseTimeSeconds < 60
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : cs.avgResponseTimeSeconds < 300
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                              }`}>
                                {cs.avgResponseTimeSeconds.toFixed(1)} {lang === 'id' ? 'detik' : 'seconds'}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Marketing productivity stats table */}
                    <div className="rounded-md border border-line bg-white shadow-sm">
                      <div className="border-b border-line px-5 py-4">
                        <h2 className="text-base font-semibold text-ink">
                          {lang === 'id' ? 'Produktivitas Tim Marketing' : 'Marketing Team Productivity'}
                        </h2>
                        <p className="text-xs text-ink/60">
                          {lang === 'id'
                            ? 'Jumlah kontak yang dibuat/diimpor dan pesan manual yang dikirim.'
                            : 'Number of contacts created/imported and manual messages sent.'}
                        </p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-line bg-surface text-xs font-semibold uppercase tracking-wider text-ink/60">
                              <th className="px-5 py-3">{lang === 'id' ? 'Nama Marketing' : 'Marketing Name'}</th>
                              <th className="px-5 py-3 text-center">{lang === 'id' ? 'Kontak Diinput' : 'Contacts Created'}</th>
                              <th className="px-5 py-3 text-center">{lang === 'id' ? 'Pesan Manual' : 'Manual Messages'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {(stats.marketingActivities ?? []).length === 0 ? (
                              <tr>
                                <td colSpan={3} className="px-5 py-6 text-center text-sm text-ink/45">
                                  {lang === 'id' ? 'Tidak ada staf marketing aktif.' : 'No active marketing staff found.'}
                                </td>
                              </tr>
                            ) : (
                              (stats.marketingActivities ?? []).map((m) => (
                                <tr key={m.marketingName} className="hover:bg-slate-50/50">
                                  <td className="px-5 py-3.5 font-semibold text-ink">{m.marketingName}</td>
                                  <td className="px-5 py-3.5 text-center text-emerald-700 font-bold">{m.contactsCreated}</td>
                                  <td className="px-5 py-3.5 text-center text-purple-700 font-bold">{m.messagesSent}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* Right block - Devices, Daily timeline, and HRD notes */}
                  <div className="flex flex-col gap-6">
                    {/* Device connectivity status */}
                    <div className="rounded-md border border-line bg-white shadow-sm">
                      <div className="border-b border-line px-5 py-4">
                        <h2 className="text-base font-semibold text-ink">
                          {lang === 'id' ? 'Status Koneksi Device WhatsApp' : 'WhatsApp Device Connectivity Status'}
                        </h2>
                        <p className="text-xs text-ink/60">
                          {lang === 'id' ? 'Status tautan koneksi perangkat pengirim.' : 'Link connection status of sending devices.'}
                        </p>
                      </div>
                      <div className="overflow-x-auto divide-y divide-line">
                        {(stats.deviceStatuses ?? []).length === 0 ? (
                          <div className="px-5 py-6 text-sm text-ink/45 text-center">
                            {lang === 'id' ? 'Tidak ada device terdaftar.' : 'No registered devices found.'}
                          </div>
                        ) : (
                          (stats.deviceStatuses ?? []).map((dev) => (
                            <div key={dev.deviceName} className="flex items-center justify-between px-5 py-3.5">
                              <div>
                                <p className="text-xs sm:text-sm font-semibold text-ink">{dev.deviceName}</p>
                                <p className="text-[10px] sm:text-xs text-ink/60">{dev.phone || (lang === 'id' ? 'Tanpa nomor' : 'No phone number')}</p>
                              </div>
                              <span className={`flex items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-xs font-bold ${
                                dev.isConnected
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-red-50 text-red-700 border border-red-200'
                              }`}>
                                {dev.isConnected ? (
                                  <>
                                    <CheckCircle size={12} className="text-emerald-600" /> {lang === 'id' ? 'Tersambung' : 'Connected'}
                                  </>
                                ) : (
                                  <>
                                    <XCircle size={12} className="text-red-600" /> Offline
                                  </>
                                )}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Daily activity message counts */}
                    <div className="rounded-md border border-line bg-white shadow-sm">
                      <div className="border-b border-line px-5 py-4">
                        <h2 className="text-base font-semibold text-ink">
                          {lang === 'id' ? 'Volume Pesan Tim (7 Hari Terakhir)' : 'Team Message Volume (Last 7 Days)'}
                        </h2>
                        <p className="text-xs text-ink/60">
                          {lang === 'id' ? 'Volume harian pesan masuk dan keluar secara agregat.' : 'Aggregate daily volume of inbound and outbound messages.'}
                        </p>
                      </div>
                      <div className="flex flex-col gap-3 px-5 py-4">
                        {(stats.dailyMessageActivity ?? []).map((day) => (
                          <div key={day.date} className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-xs text-ink/70">
                              <span className="font-semibold">{day.date}</span>
                              <span>In: {day.inbound} | Out: {day.outbound}</span>
                            </div>
                            <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                              <div 
                                className="bg-sky-500 transition-all duration-300"
                                style={{ width: `${(day.inbound + day.outbound) > 0 ? (day.inbound / (day.inbound + day.outbound)) * 100 : 0}%` }}
                              />
                              <div 
                                className="bg-violet-500 transition-all duration-300" 
                                style={{ width: `${(day.inbound + day.outbound) > 0 ? (day.outbound / (day.inbound + day.outbound)) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* HRD Internal Notes Widget */}
                    <div className="rounded-md border border-line bg-white shadow-sm flex flex-col w-full">
                      <div className="border-b border-line px-3 sm:px-5 py-3 sm:py-4">
                        <h2 className="text-sm sm:text-base font-semibold text-ink">
                          {trans('hrdNoteTitle')}
                        </h2>
                        <p className="text-[10px] sm:text-xs text-ink/60 mt-0.5">
                          {trans('hrdNoteDesc')}
                        </p>
                      </div>

                      {/* Notes list */}
                      <div className="divide-y divide-line max-h-64 overflow-y-auto bg-slate-50/30 p-2 sm:p-4 flex flex-col gap-3">
                        {noteNotice ? <div className="rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-xs text-green-700">{noteNotice}</div> : null}
                        {noteError ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">{noteError}</div> : null}

                        {(!notesRes?.data || notesRes.data.length === 0) ? (
                          <div className="p-4 text-center text-xs text-ink/45">
                            {trans('hrdNoteEmpty')}
                          </div>
                        ) : (
                          notesRes.data.map((note) => {
                            const teamName = note.target_type === 'team' ? (teamsRes?.data?.find(t => t.id === note.target_team_id)?.name) : null;
                            const userName = note.target_type === 'user' ? (usersRes?.data?.find(u => u.id === note.target_user_id)?.name) : null;
                            return (
                              <div key={note.id} className="rounded-lg border border-line bg-white p-3 shadow-xs flex justify-between gap-3 items-start">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-accent tracking-wider">
                                      {note.target_type === 'team' ? (lang === 'id' ? 'Tim' : 'Team') : (lang === 'id' ? 'Staf' : 'Staff')}
                                    </span>
                                    <span className="text-xs font-semibold text-ink/80 truncate">
                                      {note.target_type === 'team' ? (teamName || 'Tim ' + note.target_team_id) : (userName || 'Staf ' + note.target_user_id)}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-xs text-ink/80 whitespace-pre-wrap leading-relaxed">
                                    {note.content}
                                  </p>
                                  <span className="mt-1.5 inline-block text-[10px] text-ink/40 font-mono">
                                    {new Date(note.createdAt).toLocaleDateString()}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNote(note.id)}
                                  className="rounded p-1 text-ink/40 hover:bg-red-50 hover:text-red-600 transition-colors"
                                  title={lang === 'id' ? 'Hapus Catatan' : 'Delete Note'}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Add new note form */}
                      <form onSubmit={handleCreateNote} className="border-t border-line p-2 sm:p-4 flex flex-col gap-3 bg-white">
                        <div className="flex gap-2">
                          <label className="flex-1 flex items-center gap-1.5 cursor-pointer text-xs text-ink/75 font-semibold">
                            <input 
                              type="radio" 
                              name="noteTargetType" 
                              checked={noteTargetType === 'team'} 
                              onChange={() => { setNoteTargetType('team'); setNoteTargetTeamID(''); }}
                            />
                            {trans('hrdNoteFormTypeTeam')}
                          </label>
                          <label className="flex-1 flex items-center gap-1.5 cursor-pointer text-xs text-ink/75 font-semibold">
                            <input 
                              type="radio" 
                              name="noteTargetType" 
                              checked={noteTargetType === 'user'} 
                              onChange={() => { setNoteTargetType('user'); setNoteTargetUserID(''); }}
                            />
                            {trans('hrdNoteFormTypeStaff')}
                          </label>
                        </div>

                        {noteTargetType === 'team' ? (
                          <select
                            value={noteTargetTeamID}
                            onChange={(e) => setNoteTargetTeamID(e.target.value)}
                            className="h-8 rounded border border-line px-3 text-xs bg-white focus:border-accent outline-none"
                            required
                          >
                            <option value="">-- {trans('hrdNoteFormSelectTeam')} --</option>
                            {(teamsRes?.data ?? []).map((t) => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </select>
                        ) : (
                          <select
                            value={noteTargetUserID}
                            onChange={(e) => setNoteTargetUserID(e.target.value)}
                            className="h-8 rounded border border-line px-3 text-xs bg-white focus:border-accent outline-none"
                            required
                          >
                            <option value="">-- {trans('hrdNoteFormSelectStaff')} --</option>
                            {(usersRes?.data ?? []).map((u) => (
                              <option key={u.id} value={u.id}>{u.name} ({u.role.toUpperCase()})</option>
                            ))}
                          </select>
                        )}

                        <textarea
                          rows={2}
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                          placeholder={trans('hrdNoteFormPlaceholder') as string}
                          className="rounded border border-line p-2 text-xs outline-none focus:border-accent resize-none leading-relaxed bg-white text-ink"
                          required
                        />

                        <button
                          type="submit"
                          disabled={creatingNote || !noteContent.trim()}
                          className="flex h-8 items-center justify-center gap-1.5 rounded bg-accent px-4 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                        >
                          <FileText size={13} />
                          {creatingNote ? trans('loading') : trans('hrdNoteBtnAdd')}
                        </button>
                      </form>
                    </div>

                  </div>
                </div>
              )}
            </>
          )}

          {/* Status Implementasi */}
          <section className="rounded-md border border-line bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <Activity size={20} className="text-accent" />
              <h2 className="text-base font-semibold text-ink">
                {lang === 'id' ? 'Status Implementasi Platform' : 'Platform Implementation Status'}
              </h2>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-4">
              {[
                { label: 'Role & RBAC MVP', status: lang === 'id' ? 'Selesai' : 'Completed' },
                { label: 'Manual Messaging Marketing', status: lang === 'id' ? 'Selesai' : 'Completed' },
                { label: 'Shared Inbox CS', status: lang === 'id' ? 'Selesai' : 'Completed' },
                { label: 'Team Activity Overview HRD', status: lang === 'id' ? 'Selesai' : 'Completed' }
              ].map((item) => (
                <div key={item.label} className="flex flex-col gap-1 rounded-md border border-line bg-surface px-4 py-3 text-sm">
                  <span className="text-ink/60 text-xs font-semibold">{item.label}</span>
                  <span className="mt-1 font-bold text-emerald-700">{item.status}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
