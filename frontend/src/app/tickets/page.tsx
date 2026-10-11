'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  MessageSquare,
  Plus,
  Search,
  Ticket as TicketIcon,
  TrendingDown,
  TrendingUp,
  User,
  UserCheck,
  X,
  Loader2,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Pagination } from '@/components/common/Pagination';
import { TicketTableRowSkeleton } from '@/components/common/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppSelector } from '@/store/hooks';
import {
  useGetTicketsQuery,
  useGetTicketStatsQuery,
  useGetTicketDetailQuery,
  useCreateTicketMutation,
  useAssignTicketMutation,
  useResolveTicketMutation,
  useCloseTicketMutation,
  useCreateTicketCommentMutation,
  useDeleteTicketCommentMutation,
  type TicketResponse,
  type TicketStats,
} from '@/store/api/ticketApi';
import { useGetUsersQuery } from '@/store/api/userApi';

const priorityClass: Record<string, string> = {
  low: 'bg-slate-100 text-slate-700 border-slate-200',
  medium: 'bg-blue-50 text-blue-700 border-blue-200',
  high: 'bg-orange-50 text-orange-700 border-orange-200',
  urgent: 'bg-red-50 text-red-700 border-red-200',
};

const statusClass: Record<string, string> = {
  open: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  resolved: 'bg-green-50 text-green-700 border-green-200',
  closed: 'bg-slate-100 text-slate-500 border-slate-200',
};

const slaClass: Record<string, string> = {
  on_track: 'bg-green-50 text-green-700 border-green-200',
  at_risk: 'bg-amber-50 text-amber-700 border-amber-200',
  breached: 'bg-red-50 text-red-700 border-red-200',
};

function StatCard({ label, value, icon: Icon, colorClass }: {
  label: string;
  value: number;
  icon: any;
  colorClass: string;
}) {
  let border = 'hover:border-accent/45';
  let topLine = 'bg-gradient-to-r from-accent/80 to-accent';
  let iconBox = 'bg-gradient-to-br from-accent/80 to-accent text-white shadow-sm shadow-accent/15 dark:shadow-none';
  let valText = 'text-ink';

  if (colorClass.includes('green')) {
    border = 'hover:border-emerald-500/40';
    topLine = 'bg-gradient-to-r from-emerald-400 to-emerald-500';
    iconBox = 'bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-sm shadow-emerald-100 dark:shadow-none';
    valText = 'text-emerald-600 dark:text-emerald-400';
  } else if (colorClass.includes('blue')) {
    border = 'hover:border-sky-500/40';
    topLine = 'bg-gradient-to-r from-sky-400 to-sky-500';
    iconBox = 'bg-gradient-to-br from-sky-400 to-sky-600 text-white shadow-sm shadow-sky-100 dark:shadow-none';
    valText = 'text-sky-600 dark:text-sky-400';
  } else if (colorClass.includes('amber') || colorClass.includes('orange')) {
    border = 'hover:border-amber-500/40';
    topLine = 'bg-gradient-to-r from-amber-400 to-amber-500';
    iconBox = 'bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-sm shadow-amber-100 dark:shadow-none';
    valText = 'text-amber-600 dark:text-amber-400';
  } else if (colorClass.includes('red')) {
    border = 'hover:border-red-500/40';
    topLine = 'bg-gradient-to-r from-red-400 to-red-500';
    iconBox = 'bg-gradient-to-br from-red-400 to-red-600 text-white shadow-sm shadow-red-100 dark:shadow-none';
    valText = 'text-red-600 dark:text-red-400';
  }

  return (
    <div className={`group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${border}`}>
      <div className={`absolute top-0 left-0 w-full h-[4px] ${topLine}`} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">{label}</p>
          <p className={`mt-2 text-2xl font-extrabold tracking-tight ${valText}`}>{value}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-300 group-hover:scale-110 ${iconBox}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

export default function TicketsPage() {
  const { lang, t: trans } = useTranslation();
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.role === 'admin' || user?.role === 'cs';
  const [activeTab, setActiveTab] = useState<'list' | 'create' | 'stats'>('list');
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);

  // List state
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create form state
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState('medium');
  const [formCategory, setFormCategory] = useState('general');

  // Comment state
  const [commentText, setCommentText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);

  // API Queries
  const { data: ticketsRes, isLoading, refetch } = useGetTicketsQuery({
    page,
    perPage: 20,
    status: statusFilter || undefined,
    priority: priorityFilter || undefined,
    search: search || undefined,
  });

  const { data: statsRes } = useGetTicketStatsQuery(undefined, { skip: activeTab !== 'stats' });
  const { data: usersRes } = useGetUsersQuery();
  const { data: detailRes, isLoading: loadingDetail } = useGetTicketDetailQuery(selectedTicketId ?? 0, {
    skip: !selectedTicketId,
  });

  const [createTicket, { isLoading: creating }] = useCreateTicketMutation();
  const [assignTicket, { isLoading: assigningTicket }] = useAssignTicketMutation();
  const [resolveTicket, { isLoading: resolvingTicket }] = useResolveTicketMutation();
  const [closeTicket, { isLoading: closingTicket }] = useCloseTicketMutation();
  const [createComment, { isLoading: creatingComment }] = useCreateTicketCommentMutation();
  const [deleteComment] = useDeleteTicketCommentMutation();
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);

  const tickets = ticketsRes?.data ?? [];
  const meta = ticketsRes?.meta;
  const stats: TicketStats | undefined = statsRes?.data;
  const operators = usersRes?.data ?? [];
  const detail = detailRes?.data;
  const comments = detail?.comments ?? [];

  const tabs = [
    { id: 'list', label: lang === 'id' ? 'Daftar Tiket' : 'Ticket List', icon: TicketIcon },
    ...(isAdmin ? [{ id: 'create', label: lang === 'id' ? 'Buat Tiket' : 'Create Ticket', icon: Plus }] : []),
    { id: 'stats', label: lang === 'id' ? 'Statistik' : 'Statistics', icon: TrendingUp },
  ];

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!formTitle.trim()) return;
    try {
      await createTicket({
        title: formTitle.trim(),
        description: formDescription.trim(),
        priority: formPriority,
        category: formCategory,
      }).unwrap();
      setFormTitle('');
      setFormDescription('');
      setFormPriority('medium');
      setFormCategory('general');
      setActiveTab('list');
      refetch();
    } catch (err) {
      console.error('Failed to create ticket:', err);
    }
  }

  async function handleAssign(ticketId: number, userId: number) {
    try {
      await assignTicket({ id: ticketId, assigned_to: userId }).unwrap();
    } catch (err) {
      console.error('Failed to assign ticket:', err);
    }
  }

  async function handleResolve(ticketId: number) {
    try {
      await resolveTicket(ticketId).unwrap();
    } catch (err) {
      console.error('Failed to resolve ticket:', err);
    }
  }

  async function handleClose(ticketId: number) {
    try {
      await closeTicket(ticketId).unwrap();
    } catch (err) {
      console.error('Failed to close ticket:', err);
    }
  }

  async function handleAddComment() {
    if (!selectedTicketId || !commentText.trim()) return;
    try {
      await createComment({
        ticketId: selectedTicketId,
        content: commentText.trim(),
        isInternal: isInternalNote,
      }).unwrap();
      setCommentText('');
      setIsInternalNote(false);
    } catch (err) {
      console.error('Failed to add comment:', err);
    }
  }

  async function handleDeleteComment(commentId: number) {
    if (!selectedTicketId) return;
    setDeletingCommentId(commentId);
    try {
      await deleteComment({ ticketId: selectedTicketId, commentId }).unwrap();
    } catch (err) {
      console.error('Failed to delete comment:', err);
    } finally {
      setDeletingCommentId(null);
    }
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'cs', 'hrd']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={lang === 'id' ? 'Operasional' : 'Operations'}
            title={lang === 'id' ? 'Manajemen Tiket' : 'Ticket Management'}
            description={lang === 'id'
              ? 'Kelola tiket dukungan pelanggan, lacak SLA, dan koordinasi tim CS.'
              : 'Manage customer support tickets, track SLA, and coordinate CS team.'}
          />

          {/* Tabs */}
          <div className="flex gap-1.5 rounded-xl bg-surface/85 p-1.5 border border-line/65 w-fit shadow-xs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200 outline-none ${
                    isActive
                      ? 'bg-white text-accent shadow-xs scale-[1.02]'
                      : 'text-ink/60 hover:text-ink hover:bg-white/45'
                  }`}
                >
                  <Icon size={14} className={isActive ? 'text-accent' : 'text-ink/40'} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab: List */}
          {activeTab === 'list' && (
            <div className="flex flex-col gap-4">
              {/* Filters */}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search size={16} className="text-ink/40 shrink-0" />
                  <input
                    type="text"
                    placeholder={lang === 'id' ? 'Cari tiket...' : 'Search tickets...'}
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    className="h-9 w-full rounded-md border border-line px-3 text-sm outline-none focus:border-accent"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                  className="h-9 rounded-md border border-line px-3 text-sm text-ink/80 outline-none focus:border-accent"
                >
                  <option value="">{lang === 'id' ? 'Semua Status' : 'All Status'}</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <select
                  value={priorityFilter}
                  onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
                  className="h-9 rounded-md border border-line px-3 text-sm text-ink/80 outline-none focus:border-accent"
                >
                  <option value="">{lang === 'id' ? 'Semua Prioritas' : 'All Priority'}</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              {/* Table */}
              <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 border-b border-line text-xs font-bold text-ink/70 uppercase tracking-wide">
                      <tr>
                        <th className="px-4 py-3 text-left">ID</th>
                        <th className="px-4 py-3 text-left">{lang === 'id' ? 'Judul' : 'Title'}</th>
                        <th className="px-4 py-3 text-left">{lang === 'id' ? 'Prioritas' : 'Priority'}</th>
                        <th className="px-4 py-3 text-left">{lang === 'id' ? 'Status' : 'Status'}</th>
                        <th className="px-4 py-3 text-left">SLA</th>
                        <th className="px-4 py-3 text-left">{lang === 'id' ? 'Kategori' : 'Category'}</th>
                        <th className="px-4 py-3 text-left">{lang === 'id' ? 'Ditugaskan' : 'Assigned'}</th>
                        <th className="px-4 py-3 text-left">{lang === 'id' ? 'Tenggat' : 'Due At'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {isLoading && <TicketTableRowSkeleton rows={5} />}
                      {!isLoading && tickets.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-ink/60">
                            {lang === 'id' ? 'Belum ada tiket.' : 'No tickets found.'}
                          </td>
                        </tr>
                      )}
                      {tickets.map((ticket) => (
                        <tr
                          key={ticket.id}
                          onClick={() => setSelectedTicketId(ticket.id)}
                          className="cursor-pointer hover:bg-surface/50 transition-colors"
                        >
                          <td className="px-4 py-3 text-ink/50 font-mono">#{ticket.id}</td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-ink line-clamp-1">{ticket.title}</div>
                            <div className="text-xs text-ink/50 mt-0.5">{ticket.created_by_name || '-'}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${priorityClass[ticket.priority]}`}>
                              {ticket.priority}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${statusClass[ticket.status]}`}>
                              {ticket.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${slaClass[ticket.sla_status]}`}>
                              {ticket.sla_status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-ink/70 capitalize">{ticket.category}</td>
                          <td className="px-4 py-3 text-ink/70">
                            {ticket.assigned_to_name || <span className="text-ink/40">{lang === 'id' ? 'Belum' : 'Unassigned'}</span>}
                          </td>
                          <td className="px-4 py-3 text-ink/70">
                            {ticket.due_at ? formatDate(ticket.due_at) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {meta && meta.total > 0 && (
                  <Pagination
                    page={page}
                    total={meta.total}
                    limit={20}
                    onPageChange={(p) => setPage(p)}
                  />
                )}
              </div>
            </div>
          )}

          {/* Tab: Create */}
          {activeTab === 'create' && isAdmin && (
            <div className="rounded-xl border border-line bg-white p-6 shadow-sm w-full transition-all duration-300 hover:shadow-md">
              <h2 className="text-lg font-semibold text-ink mb-4">
                {lang === 'id' ? 'Buat Tiket Baru' : 'Create New Ticket'}
              </h2>
              <form onSubmit={handleCreate} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink/75 mb-1">
                    {lang === 'id' ? 'Judul Tiket' : 'Ticket Title'} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder={lang === 'id' ? 'Contoh: Masalah login pelanggan' : 'Example: Customer login issue'}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink/75 mb-1">
                    {lang === 'id' ? 'Deskripsi' : 'Description'}
                  </label>
                  <textarea
                    rows={4}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder={lang === 'id' ? 'Jelaskan masalah pelanggan...' : 'Describe the customer issue...'}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-accent resize-none"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-ink/75 mb-1">
                      {lang === 'id' ? 'Prioritas' : 'Priority'}
                    </label>
                    <select
                      value={formPriority}
                      onChange={(e) => setFormPriority(e.target.value)}
                      className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-accent"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink/75 mb-1">
                      {lang === 'id' ? 'Kategori' : 'Category'}
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-accent"
                    >
                      <option value="general">{lang === 'id' ? 'Umum' : 'General'}</option>
                      <option value="billing">Billing</option>
                      <option value="technical">{lang === 'id' ? 'Teknis' : 'Technical'}</option>
                      <option value="complaint">{lang === 'id' ? 'Keluhan' : 'Complaint'}</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={() => setActiveTab('list')}
                    className="rounded-md border border-line px-4 py-2 text-sm font-medium hover:bg-surface"
                  >
                    {lang === 'id' ? 'Batal' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !formTitle.trim()}
                    className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                  >
                    {creating ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>{lang === 'id' ? 'Membuat...' : 'Creating...'}</span>
                      </>
                    ) : (
                      <span>{lang === 'id' ? 'Buat Tiket' : 'Create Ticket'}</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Tab: Stats */}
          {activeTab === 'stats' && (
            <div className="flex flex-col gap-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard
                  label={lang === 'id' ? 'Total Tiket' : 'Total Tickets'}
                  value={stats?.total ?? 0}
                  icon={TicketIcon}
                  colorClass="bg-slate-100 text-slate-600"
                />
                <StatCard
                  label="Open"
                  value={stats?.open ?? 0}
                  icon={Clock}
                  colorClass="bg-slate-100 text-slate-600"
                />
                <StatCard
                  label="In Progress"
                  value={stats?.in_progress ?? 0}
                  icon={TrendingUp}
                  colorClass="bg-blue-100 text-blue-600"
                />
                <StatCard
                  label="Resolved"
                  value={stats?.resolved ?? 0}
                  icon={CheckCircle2}
                  colorClass="bg-green-100 text-green-600"
                />
                <StatCard
                  label="Closed"
                  value={stats?.closed ?? 0}
                  icon={MessageSquare}
                  colorClass="bg-slate-100 text-slate-500"
                />
              </div>
              <div>
                <h3 className="text-base font-semibold text-ink mb-3">
                  {lang === 'id' ? 'Status SLA' : 'SLA Status'}
                </h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    label="On Track"
                    value={stats?.sla_on_track ?? 0}
                    icon={TrendingUp}
                    colorClass="bg-green-100 text-green-600"
                  />
                  <StatCard
                    label="At Risk"
                    value={stats?.sla_at_risk ?? 0}
                    icon={AlertTriangle}
                    colorClass="bg-amber-100 text-amber-600"
                  />
                  <StatCard
                    label="Breached"
                    value={stats?.sla_breached ?? 0}
                    icon={TrendingDown}
                    colorClass="bg-red-100 text-red-600"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Detail Drawer */}
        {selectedTicketId && detail && (
          <div className="fixed inset-0 z-30 flex justify-end" onClick={() => setSelectedTicketId(null)}>
            <div className="absolute inset-0 bg-black/30" />
            <div
              className="relative w-full max-w-lg overflow-y-auto bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-6 py-4">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    {lang === 'id' ? 'Detail Tiket' : 'Ticket Details'}
                  </h2>
                  <p className="text-xs text-ink/50 mt-0.5">
                    #{detail.ticket.id} {lang === 'id' ? 'dibuat' : 'created'} {formatDate(detail.ticket.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicketId(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-ink/40 hover:bg-surface hover:text-ink"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Content */}
              <div className="flex flex-col gap-6 p-6">
                {/* Title & Description */}
                <div>
                  <h3 className="font-semibold text-ink text-base">{detail.ticket.title}</h3>
                  {detail.ticket.description && (
                    <p className="mt-2 text-sm text-ink/70 whitespace-pre-wrap">{detail.ticket.description}</p>
                  )}
                </div>

                {/* Meta Info */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-xs text-ink/50 uppercase tracking-wider">{lang === 'id' ? 'Prioritas' : 'Priority'}</span>
                    <span className={`ml-2 inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${priorityClass[detail.ticket.priority]}`}>
                      {detail.ticket.priority}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-ink/50 uppercase tracking-wider">{lang === 'id' ? 'Status' : 'Status'}</span>
                    <span className={`ml-2 inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${statusClass[detail.ticket.status]}`}>
                      {detail.ticket.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-ink/50 uppercase tracking-wider">{lang === 'id' ? 'Kategori' : 'Category'}</span>
                    <p className="mt-1 text-ink capitalize">{detail.ticket.category}</p>
                  </div>
                  <div>
                    <span className="text-xs text-ink/50 uppercase tracking-wider">SLA</span>
                    <span className={`ml-2 inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${slaClass[detail.ticket.sla_status]}`}>
                      {detail.ticket.sla_status.replace('_', ' ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-ink/50 uppercase tracking-wider">{lang === 'id' ? 'Ditugaskan' : 'Assigned'}</span>
                    <p className="mt-1 text-ink">{detail.ticket.assigned_to_name || <span className="text-ink/40">{lang === 'id' ? 'Belum ditugaskan' : 'Unassigned'}</span>}</p>
                  </div>
                  <div>
                    <span className="text-xs text-ink/50 uppercase tracking-wider">{lang === 'id' ? 'Tenggat' : 'Due At'}</span>
                    <p className="mt-1 text-ink">{detail.ticket.due_at ? formatDate(detail.ticket.due_at) : '-'}</p>
                  </div>
                </div>

                {/* Actions */}
                {isAdmin && detail.ticket.status !== 'closed' && (
                  <div className="border-t border-line pt-4">
                    <h4 className="text-xs font-semibold text-ink/50 uppercase tracking-wider mb-3">
                      {lang === 'id' ? 'Aksi' : 'Actions'}
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {detail.ticket.status === 'open' && (
                        <select
                          onChange={(e) => e.target.value && handleAssign(detail.ticket.id, Number(e.target.value))}
                          className="h-9 rounded-md border border-line px-3 text-sm outline-none focus:border-accent"
                        >
                          <option value="">{lang === 'id' ? 'Tugaskan Agen...' : 'Assign Agent...'}</option>
                          {operators.map((op) => (
                            <option key={op.id} value={op.id}>{op.name}</option>
                          ))}
                        </select>
                      )}
                      {(detail.ticket.status === 'open' || detail.ticket.status === 'in_progress') && (
                        <button
                          type="button"
                          disabled={resolvingTicket}
                          onClick={() => handleResolve(detail.ticket.id)}
                          className="flex h-9 items-center gap-1.5 rounded-md border border-green-200 px-3 text-sm text-green-700 hover:bg-green-50 disabled:opacity-50 transition-colors"
                        >
                          {resolvingTicket ? <Loader2 size={14} className="animate-spin text-green-700" /> : <CheckCircle2 size={14} />} <span>Resolve</span>
                        </button>
                      )}
                      {(['open', 'in_progress', 'resolved'] as const).includes(detail.ticket.status) && (
                        <button
                          type="button"
                          disabled={closingTicket}
                          onClick={() => handleClose(detail.ticket.id)}
                          className="flex h-9 items-center gap-1.5 rounded-md border border-slate-200 px-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                        >
                          {closingTicket ? <Loader2 size={14} className="animate-spin text-slate-700" /> : <X size={14} />} <span>Close</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Comments */}
                <div className="border-t border-line pt-4">
                  <h4 className="text-xs font-semibold text-ink/50 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <MessageSquare size={14} />
                    {lang === 'id' ? 'Komentar & Catatan' : 'Comments & Notes'}
                  </h4>

                  {/* Comment List */}
                  <div className="flex flex-col gap-3 mb-4 max-h-64 overflow-y-auto">
                    {comments.length === 0 && (
                      <p className="text-xs text-ink/40 py-4 text-center">
                        {lang === 'id' ? 'Belum ada komentar.' : 'No comments yet.'}
                      </p>
                    )}
                    {comments.map((comment) => (
                      <div
                        key={comment.id}
                        className={`rounded-lg p-3 text-sm ${comment.is_internal ? 'bg-amber-50 border border-amber-100' : 'bg-surface/50 border border-line'}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-ink text-xs">{comment.author_name}</span>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingCommentId === comment.id}
                              onClick={() => handleDeleteComment(comment.id)}
                              className="text-ink/40 hover:text-red-500 disabled:opacity-50 transition-colors"
                            >
                              {deletingCommentId === comment.id ? <Loader2 size={12} className="animate-spin text-red-500" /> : <X size={12} />}
                            </button>
                          )}
                        </div>
                        {comment.is_internal && (
                          <span className="text-[10px] font-semibold text-amber-600 uppercase tracking-wider mb-1 block">
                            {lang === 'id' ? 'Catatan Internal' : 'Internal Note'}
                          </span>
                        )}
                        <p className="text-ink/80 whitespace-pre-wrap">{comment.content}</p>
                        <span className="text-[10px] text-ink/40 mt-1 block">{formatDate(comment.created_at)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Add Comment Form */}
                  {isAdmin && detail.ticket.status !== 'closed' && (
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-2 text-xs text-ink/70 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isInternalNote}
                          onChange={(e) => setIsInternalNote(e.target.checked)}
                          className="rounded border-line"
                        />
                        {lang === 'id' ? 'Catatan internal (hanya agen)' : 'Internal note (agents only)'}
                      </label>
                      <div className="flex gap-2">
                        <textarea
                          rows={2}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder={lang === 'id' ? 'Tulis komentar...' : 'Write a comment...'}
                          className="flex-1 rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-accent resize-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddComment}
                          disabled={creatingComment || !commentText.trim()}
                          className="h-10 w-10 shrink-0 flex items-center justify-center rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                        >
                          {creatingComment ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </RoleGate>
    </DashboardShell>
  );
}
