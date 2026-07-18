'use client';

import { useState } from 'react';
import { Users, Edit, X, User } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import { useGetCustomersQuery, useUpdateCustomerMutation } from '@/store/api/customerApi';
import { useGetUsersQuery } from '@/store/api/userApi';
import { Pagination } from '@/components/common/Pagination';

export default function CustomersPage() {
  const [page, setPage] = useState(1);
  const { data: custsRes, isLoading, refetch } = useGetCustomersQuery({ page, limit: 10 });
  const { data: usersRes } = useGetUsersQuery();
  const [updateCustomer] = useUpdateCustomerMutation();
  const { lang, t: trans } = useTranslation();

  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedCustId, setSelectedCustId] = useState<number | null>(null);

  // Edit states
  const [assignedCSID, setAssignedCSID] = useState<string>('');
  const [notes, setNotes] = useState('');

  const customers = custsRes?.data ?? [];
  const total = custsRes?.meta?.total ?? 0;
  // Filter only CS or Admin users for assignment
  const csAgents = (usersRes?.data ?? []).filter((u) => u.role === 'cs' || u.role === 'admin');

  function openEditModal(cust: any) {
    setSelectedCustId(cust.id);
    setAssignedCSID(cust.assigned_cs_id ? String(cust.assigned_cs_id) : '');
    setNotes(cust.notes || '');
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
            <div className="rounded-md border border-line bg-white py-8 text-center text-sm text-ink/65">
              {lang === 'id' ? 'Memuat data pelanggan...' : 'Loading customer data...'}
            </div>
          ) : (
            <div className="rounded-md border border-line bg-white shadow-sm overflow-hidden flex flex-col justify-between">
              <table className="w-full text-left text-sm text-ink">
                <thead>
                  <tr className="border-b border-line bg-surface text-xs font-semibold uppercase tracking-wider text-ink/60">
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
                          {c.contact?.name || (lang === 'id' ? 'Pelanggan Baru' : 'New Customer')}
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
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Users size={18} className="text-accent" />
                    {lang === 'id' ? 'Perbarui Profil Pelanggan' : 'Update Customer Profile'}
                  </h3>
                  <button onClick={() => setShowEditModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleUpdate} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{lang === 'id' ? 'Delegasikan Agen CS' : 'Assign CS Agent'}</label>
                    <select
                      value={assignedCSID}
                      onChange={(e) => setAssignedCSID(e.target.value)}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none bg-white"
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
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowEditModal(false)}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90"
                    >
                      {lang === 'id' ? 'Simpan Perubahan' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
