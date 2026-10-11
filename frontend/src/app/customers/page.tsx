'use client';

import { useState } from 'react';
import { Users, Edit, X, User, MessageSquare, Ticket, MessageCircle, Send, Clock, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import { useGetCustomersQuery, useUpdateCustomerMutation, useGetCustomerTimelineQuery } from '@/store/api/customerApi';
import { useGetUsersQuery } from '@/store/api/userApi';
import { Pagination } from '@/components/common/Pagination';
import { CustomerTableRowSkeleton } from '@/components/common/Skeleton';

export default function CustomersPage() {
  const [page, setPage] = useState(1);
  const { data: custsRes, isLoading, refetch } = useGetCustomersQuery({ page, limit: 10 });
  const { data: usersRes } = useGetUsersQuery();
  const [updateCustomer, { isLoading: updatingCustomer }] = useUpdateCustomerMutation();
  const { lang, t: trans } = useTranslation();

  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedCustId, setSelectedCustId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'timeline'>('profile');

  // Edit states
  const [assignedCSID, setAssignedCSID] = useState<string>('');
  const [notes, setNotes] = useState('');

  const { data: timelineRes, isLoading: loadingTimeline } = useGetCustomerTimelineQuery(
    selectedCustId ?? 0,
    { skip: !selectedCustId || activeTab !== 'timeline' }
  );
  const timelineEvents = timelineRes?.data ?? [];

  const customers = custsRes?.data ?? [];
  const total = custsRes?.meta?.total ?? 0;
  // Filter only CS or Admin users for assignment
  const csAgents = (usersRes?.data ?? []).filter((u) => u.role === 'cs' || u.role === 'admin');

  function openEditModal(cust: any) {
    setSelectedCustId(cust.id);
    setAssignedCSID(cust.assigned_cs_id ? String(cust.assigned_cs_id) : '');
    setNotes(cust.notes || '');
    setActiveTab('profile');
    setShowEditModal(true);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCustId) return;

    try {
      const csId = assignedCSID ? Number(assignedCSID) : undefined;
      await updateCustomer({ id: selectedCustId, assigned_cs_id: csId, notes }).unwrap();
      setShowEditModal(false);
      setSelectedCustId(null);
      refetch();
    } catch (err) {
      alert(lang === 'id' ? 'Gagal memperbarui data customer.' : 'Failed to update customer data.');
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'cs', 'hrd']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow="CRM"
            title={trans('custTitle')}
            description={trans('custDesc')}
          />

          {isLoading ? (
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm text-ink">
                <thead>
                  <tr className="border-b border-line bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 text-xs font-bold uppercase tracking-wider text-ink/60">
                    <th className="px-5 py-3 w-12 text-center">{trans('colNo')}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Pelanggan' : 'Customer'}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Nomor WhatsApp' : 'WhatsApp Number'}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Agen CS' : 'CS Agent'}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Catatan' : 'Notes'}</th>
                    <th className="px-5 py-3 text-right">{trans('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  <CustomerTableRowSkeleton rows={5} />
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-md">
              <table className="w-full text-left text-sm text-ink">
                <thead>
                  <tr className="border-b border-line bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 text-xs font-bold uppercase tracking-wider text-ink/60">
                    <th className="px-5 py-3 w-12 text-center">{trans('colNo')}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Pelanggan' : 'Customer'}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Nomor WhatsApp' : 'WhatsApp Number'}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Agen CS' : 'CS Agent'}</th>
                    <th className="px-5 py-3">{lang === 'id' ? 'Catatan' : 'Notes'}</th>
                    <th className="px-5 py-3 text-right">{trans('colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {customers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-sm text-ink/45">
                        {lang === 'id' ? 'Belum ada data pelanggan yang berinteraksi.' : 'No interacting customer data yet.'}
                      </td>
                    </tr>
                  ) : (
                    customers.map((c, index) => (
                      <tr key={c.id} className="hover:bg-slate-50/50">
                        <td className="px-5 py-3.5 text-center font-semibold text-ink/45">{(page - 1) * 10 + index + 1}</td>
                         <td className="px-5 py-3.5 font-semibold text-ink">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="hover:text-accent hover:underline text-left font-semibold cursor-pointer outline-none"
                          >
                            {c.contact?.name || (lang === 'id' ? 'Pelanggan Baru' : 'New Customer')}
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-ink/75">
                          {c.contact?.phoneNumber || (lang === 'id' ? 'Tanpa Nomor' : 'No Number')}
                        </td>
                        <td className="px-5 py-3.5">
                          {c.assigned_cs ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-100 rounded px-2 py-0.5">
                              <User size={12} />
                              {c.assigned_cs.name}
                            </span>
                          ) : (
                            <span className="text-xs text-ink/40 font-medium">Unassigned</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 max-w-xs truncate text-ink/60 text-xs">
                          {c.notes || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => openEditModal(c)}
                            title={lang === 'id' ? 'Edit Customer' : 'Edit Customer'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink/60 hover:bg-surface hover:text-ink"
                          >
                            <Edit size={14} />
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

          {/* EDIT CUSTOMER MODAL */}
          {showEditModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4 shrink-0">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Users size={18} className="text-accent" />
                    {lang === 'id' ? 'Detail Profil Pelanggan' : 'Customer Details'}
                  </h3>
                  <button onClick={() => setShowEditModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                {/* Tabs */}
                <div className="flex gap-2 border-b border-line pb-2 mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className={`pb-1 text-xs font-semibold px-2 border-b-2 transition-all ${
                      activeTab === 'profile'
                        ? 'border-accent text-accent'
                        : 'border-transparent text-ink/60 hover:text-ink'
                    }`}
                  >
                    {lang === 'id' ? 'Profil & Delegasi' : 'Profile & Assignment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('timeline')}
                    className={`pb-1 text-xs font-semibold px-2 border-b-2 transition-all ${
                      activeTab === 'timeline'
                        ? 'border-accent text-accent'
                        : 'border-transparent text-ink/60 hover:text-ink'
                    }`}
                  >
                    {lang === 'id' ? 'Timeline Aktivitas' : 'Activity Timeline'}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto min-h-0 pr-1">
                  {activeTab === 'profile' ? (
                    <form onSubmit={handleUpdate} className="flex flex-col gap-4">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-semibold text-ink/75">{lang === 'id' ? 'Delegasikan Agen CS' : 'Assign CS Agent'}</label>
                        <select
                          value={assignedCSID}
                          onChange={(e) => setAssignedCSID(e.target.value)}
                          className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none bg-white w-full"
                        >
                          <option value="">-- {lang === 'id' ? 'Biarkan Kosong (Unassigned)' : 'Leave Empty (Unassigned)'} --</option>
                          {csAgents.map((agent) => (
                            <option key={agent.id} value={agent.id}>
                              {agent.name} ({agent.role.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-semibold text-ink/75">{lang === 'id' ? 'Catatan CRM / Pelanggan' : 'CRM / Customer Notes'}</label>
                        <textarea
                          rows={4}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder={lang === 'id' ? 'Masukkan catatan mengenai ketertarikan produk pelanggan, isu SLA, dsb...' : 'Enter comments on customer product interests, SLA issues, etc...'}
                          className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none w-full"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowEditModal(false)}
                          className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                        >
                          {trans('btnCancel')}
                        </button>
                        <button
                          type="submit"
                          disabled={updatingCustomer}
                          className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                        >
                          {updatingCustomer ? (
                            <>
                              <Loader2 size={14} className="animate-spin" />
                              <span>{trans('loading')}</span>
                            </>
                          ) : (
                            <span>{lang === 'id' ? 'Simpan Perubahan' : 'Save Changes'}</span>
                          )}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-4 max-h-[350px] overflow-y-auto pr-1">
                        {loadingTimeline ? (
                          <div className="text-center text-xs text-ink/50 py-8">
                            {lang === 'id' ? 'Memuat timeline...' : 'Loading timeline...'}
                          </div>
                        ) : timelineEvents.length === 0 ? (
                          <div className="text-center text-xs text-ink/40 py-8">
                            {lang === 'id' ? 'Belum ada aktivitas tercatat.' : 'No recorded activity yet.'}
                          </div>
                        ) : (
                          <div className="relative border-l-2 border-slate-100 pl-4 ml-3 space-y-5">
                            {timelineEvents.map((evt) => {
                              let icon = <MessageSquare size={14} />;
                              let colorClass = 'bg-blue-50 text-blue-600 border-blue-100';
                              
                              if (evt.type === 'ticket') {
                                icon = <Ticket size={14} />;
                                colorClass = 'bg-rose-50 text-rose-600 border-rose-100';
                              } else if (evt.type === 'message') {
                                if (evt.status === 'inbound') {
                                  icon = <MessageCircle size={14} />;
                                  colorClass = 'bg-emerald-50 text-emerald-600 border-emerald-100';
                                } else if (evt.status === 'internal') {
                                  icon = <Clock size={14} />;
                                  colorClass = 'bg-amber-50 text-amber-600 border-amber-100';
                                } else {
                                  icon = <Send size={14} />;
                                  colorClass = 'bg-sky-50 text-sky-600 border-sky-100';
                                }
                              }

                              return (
                                <div key={`${evt.type}-${evt.id}`} className="relative flex flex-col gap-1 pr-1">
                                  <div className={`absolute -left-[25px] top-0.5 flex h-5.5 w-5.5 items-center justify-center rounded-full border bg-white ${colorClass}`}>
                                    {icon}
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-ink">
                                      {evt.title}
                                    </span>
                                    <span className="text-[10px] text-ink/45 shrink-0">
                                      {new Date(evt.created_at).toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                                    </span>
                                  </div>
                                  <p className="text-xs text-ink/65 leading-relaxed whitespace-pre-wrap">
                                    {evt.description}
                                  </p>
                                  {evt.actor && (
                                    <div className="text-[10px] text-ink/45 flex items-center gap-1 font-medium">
                                      <span className="font-semibold text-ink/60">{evt.actor}</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end border-t border-line pt-4 mt-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowEditModal(false)}
                          className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                        >
                          {lang === 'id' ? 'Tutup' : 'Close'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
