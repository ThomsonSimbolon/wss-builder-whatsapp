'use client';

import { useState } from 'react';
import { Shield, Plus, Key, Trash2, X, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Pagination } from '@/components/common/Pagination';
import { UserTableRowSkeleton } from '@/components/common/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useGetUsersQuery,
  useCreateUserMutation,
  useDeleteUserMutation,
  useResetPasswordUserMutation,
} from '@/store/api/userApi';

export default function UsersPage() {
  const [page, setPage] = useState(1);
  const { data: usersRes, isLoading, refetch } = useGetUsersQuery({ page, limit: 10 });
  const [createUser, { isLoading: creatingUser }] = useCreateUserMutation();
  const [deleteUser] = useDeleteUserMutation();
  const [resetPassword, { isLoading: resettingPassword }] = useResetPasswordUserMutation();
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const { lang, t: trans } = useTranslation();

  const [showAddModal, setShowAddModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('cs');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const users = usersRes?.data ?? [];
  const total = usersRes?.meta?.total ?? 0;

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    try {
      await createUser({ name, email, role, password }).unwrap();
      setShowAddModal(false);
      setName('');
      setEmail('');
      setRole('cs');
      setPassword('');
      refetch();
    } catch (err: any) {
      setErrorMsg(err?.data?.message || (lang === 'id' ? 'Gagal membuat pengguna baru.' : 'Failed to create new user.'));
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUserId) return;

    try {
      await resetPassword({ id: selectedUserId, password: newPassword }).unwrap();
      setShowResetModal(false);
      setNewPassword('');
      setSelectedUserId(null);
      alert(lang === 'id' ? 'Password berhasil di-reset.' : 'Password reset successfully.');
    } catch (err: any) {
      alert(err?.data?.message || (lang === 'id' ? 'Gagal mereset password.' : 'Failed to reset password.'));
    }
  }

  async function handleDeleteUser(id: string) {
    const confirmText = lang === 'id'
      ? 'Apakah Anda yakin ingin menghapus akun staf ini?'
      : 'Are you sure you want to delete this staff account?';
    if (!window.confirm(confirmText)) return;

    setDeletingUserId(id);
    try {
      await deleteUser(id).unwrap();
      refetch();
    } catch (err: any) {
      alert(err?.data?.message || (lang === 'id' ? 'Gagal menghapus staf.' : 'Failed to delete staff.'));
    } finally {
      setDeletingUserId(null);
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin']}>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <PageHeader
              eyebrow="Admin"
              title={trans('userTitle')}
              description={trans('userDesc')}
            />
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white shadow hover:bg-accent/90"
            >
              <Plus size={16} />
              {trans('userAddBtn')}
            </button>
          </div>

          {isLoading ? (
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm text-ink">
                <thead>
                  <tr className="border-b border-line bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30 text-xs font-bold uppercase tracking-wider text-ink/60">
                    <th className="px-5 py-3 w-12 text-center">{trans('colNo')}</th>
                    <th className="px-5 py-3">{trans('colName')}</th>
                    <th className="px-5 py-3">{trans('colEmail')}</th>
                    <th className="px-5 py-3">{trans('colRole')}</th>
                    <th className="px-5 py-3 text-right">{trans('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  <UserTableRowSkeleton rows={5} />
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
                    <th className="px-5 py-3 text-right">{trans('colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-sm text-ink/45">
                        {lang === 'id' ? 'Belum ada staf terdaftar.' : 'No staff registered yet.'}
                      </td>
                    </tr>
                  ) : (
                    users.map((u, index) => (
                      <tr key={u.id} className="hover:bg-slate-50/50">
                        <td className="px-5 py-3.5 text-center font-semibold text-ink/45">{(page - 1) * 10 + index + 1}</td>
                        <td className="px-5 py-3.5 font-semibold">{u.name}</td>
                        <td className="px-5 py-3.5 text-ink/75">{u.email}</td>
                        <td className="px-5 py-3.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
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
                        </td>
                        <td className="px-5 py-3.5 text-right flex items-center justify-end gap-2">
                          <button
                            onClick={() => {
                              setSelectedUserId(String(u.id));
                              setShowResetModal(true);
                            }}
                            title={lang === 'id' ? 'Reset Password' : 'Reset Password'}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink/60 hover:bg-surface hover:text-ink"
                          >
                            <Key size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={deletingUserId === String(u.id)}
                            onClick={() => handleDeleteUser(String(u.id))}
                            title={lang === 'id' ? 'Hapus User' : 'Delete User'}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-red-100 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                          >
                            {deletingUserId === String(u.id) ? (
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

          {/* ADD MODAL */}
          {showAddModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Shield size={18} className="text-accent" />
                    {trans('userAddTitle')}
                  </h3>
                  <button onClick={() => setShowAddModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
                  {errorMsg && (
                    <div className="rounded bg-red-50 p-2.5 text-xs text-red-700 border border-red-150">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{trans('userFormName')}</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={lang === 'id' ? 'Masukkan nama' : 'Enter full name'}
                      className="rounded-md border border-line px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{trans('colEmail')}</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="staf@email.com"
                      className="rounded-md border border-line px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Peran / Hak Akses' : 'Access Role'}
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="rounded-md border border-line px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                    >
                      <option value="cs">{trans('userRoleCs')}</option>
                      <option value="marketing">{trans('userRoleMkt')}</option>
                      <option value="hrd">{trans('userRoleHrd')}</option>
                      <option value="admin">{trans('userRoleAdm')}</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{trans('userAddPassword')}</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={lang === 'id' ? 'Min. 6 karakter' : 'Min. 6 characters'}
                      className="rounded-md border border-line px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creatingUser}
                      className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {creatingUser ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{lang === 'id' ? 'Menyimpan...' : 'Saving...'}</span>
                        </>
                      ) : (
                        <span>{lang === 'id' ? 'Simpan User' : 'Save User'}</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* RESET PASSWORD MODAL */}
          {showResetModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Key size={18} className="text-amber-600" />
                    {trans('userResetTitle')}
                  </h3>
                  <button onClick={() => setShowResetModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{trans('userResetNewPassword')}</label>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={lang === 'id' ? 'Min. 6 karakter' : 'Min. 6 characters'}
                      className="rounded-md border border-line px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                    <button
                      type="button"
                      onClick={() => setShowResetModal(false)}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={resettingPassword}
                      className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {resettingPassword ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{trans('loading')}</span>
                        </>
                      ) : (
                        <span>{trans('btnResetPassword')}</span>
                      )}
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
