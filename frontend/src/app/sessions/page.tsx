'use client';

import { useState } from 'react';
import { Key, Loader2, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Pagination } from '@/components/common/Pagination';
import { SessionTableRowSkeleton } from '@/components/common/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import { useGetSessionsQuery, useRevokeSessionMutation } from '@/store/api/sessionApi';

export default function SessionsPage() {
  const [page, setPage] = useState(1);
  const { data: sessionsRes, isLoading, refetch } = useGetSessionsQuery({ page, limit: 10 }, {
    pollingInterval: 10000,
  });
  const [revokeSession] = useRevokeSessionMutation();
  const [revokingId, setRevokingId] = useState<number | null>(null);
  const { lang, t: trans } = useTranslation();

  const sessions = sessionsRes?.data ?? [];
  const total = sessionsRes?.meta?.total ?? 0;

  async function handleRevoke(id: number) {
    const confirmMsg = lang === 'id'
      ? 'Apakah Anda yakin ingin membatalkan/mencabut sesi login ini? Pengguna akan ter-logout paksa.'
      : 'Are you sure you want to revoke this session? The user will be force-logged out.';
    if (confirm(confirmMsg)) {
      setRevokingId(id);
      try {
        await revokeSession(id).unwrap();
        refetch();
      } catch (err) {
        alert(lang === 'id' ? 'Gagal mencabut sesi.' : 'Failed to revoke session.');
      } finally {
        setRevokingId(null);
      }
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow="Admin"
            title={trans('sessTitle')}
            description={trans('sessDesc')}
          />

          {isLoading ? (
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm text-ink">
                <thead>
                  <tr className="border-b border-line bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 text-xs font-bold uppercase tracking-wider text-ink/60">
                    <th className="px-5 py-3 w-12 text-center">{trans('colNo')}</th>
                    <th className="px-5 py-3">{trans('colName')}</th>
                    <th className="px-5 py-3">{trans('colEmail')}</th>
                    <th className="px-5 py-3">{trans('colRole')}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Waktu Masuk' : 'Login Time'}</th>
                    <th className="px-5 py-3">{trans('colExpiry')}</th>
                    <th className="px-5 py-3 text-right">{trans('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  <SessionTableRowSkeleton rows={4} />
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-md">
              <table className="w-full text-left text-sm text-ink">
                <thead>
                  <tr className="border-b border-line bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 text-xs font-bold uppercase tracking-wider text-ink/60">
                    <th className="px-5 py-3 w-12 text-center">{trans('colNo')}</th>
                    <th className="px-5 py-3">{trans('colName')}</th>
                    <th className="px-5 py-3">{trans('colEmail')}</th>
                    <th className="px-5 py-3">{trans('colRole')}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Waktu Masuk' : 'Login Time'}</th>
                    <th className="px-5 py-3">{trans('colExpiry')}</th>
                    <th className="px-5 py-3 text-right">{trans('colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sessions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-sm text-ink/45">
                        {lang === 'id' ? 'Tidak ada sesi login aktif saat ini.' : 'No active sessions available.'}
                      </td>
                    </tr>
                  ) : (
                    sessions.map((s, index) => (
                      <tr key={s.id} className="hover:bg-slate-50/50">
                        <td className="px-5 py-3.5 text-center font-semibold text-ink/45">{(page - 1) * 10 + index + 1}</td>
                        <td className="px-5 py-3.5 font-semibold text-ink">{s.userName}</td>
                        <td className="px-5 py-3.5 text-ink/75">{s.userEmail}</td>
                        <td className="px-5 py-3.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            s.userRole === 'admin' 
                              ? 'bg-red-50 text-red-700 border border-red-200' 
                              : s.userRole === 'hrd'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : s.userRole === 'marketing'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-accent/10 text-accent border border-accent/20 dark:border-accent/40 dark:bg-accent/25 dark:text-accent/90'
                          }`}>
                            {s.userRole.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-ink/60">
                          {new Date(s.createdAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-ink/60">
                          {new Date(s.expiresAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={revokingId === s.id}
                            onClick={() => handleRevoke(s.id)}
                            title={lang === 'id' ? 'Cabut Sesi' : 'Revoke Session'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-100 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                          >
                            {revokingId === s.id ? (
                              <Loader2 size={14} className="animate-spin text-red-600" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <Pagination
                page={page}
                total={total}
                limit={10}
                onPageChange={(newPage) => setPage(newPage)}
              />
            </div>
          )}
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
