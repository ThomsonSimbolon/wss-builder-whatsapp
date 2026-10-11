'use client';

import { useState } from 'react';
import { MessageCircle, Plus, Trash2, Edit, X, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { Pagination } from '@/components/common/Pagination';
import { QuickReplyCardSkeleton } from '@/components/common/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useGetQuickRepliesQuery,
  useCreateQuickReplyMutation,
  useUpdateQuickReplyMutation,
  useDeleteQuickReplyMutation,
} from '@/store/api/quickReplyApi';

export default function QuickRepliesPage() {
  const [page, setPage] = useState(1);
  const { data: qrsRes, isLoading, refetch } = useGetQuickRepliesQuery({ page, limit: 10 });
  const [createQR, { isLoading: creatingQR }] = useCreateQuickReplyMutation();
  const [updateQR, { isLoading: updatingQR }] = useUpdateQuickReplyMutation();
  const [deleteQR] = useDeleteQuickReplyMutation();
  const [deletingQRId, setDeletingQRId] = useState<number | null>(null);
  const { lang, t: trans } = useTranslation();

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);

  // Form states
  const [shortcut, setShortcut] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const quickReplies = qrsRes?.data ?? [];
  const total = qrsRes?.meta?.total ?? 0;

  function openCreateModal() {
    setEditId(null);
    setShortcut('');
    setMessage('');
    setCategory('');
    setErrorMsg('');
    setShowModal(true);
  }

  function openEditModal(qr: any) {
    setEditId(qr.id);
    setShortcut(qr.shortcut);
    setMessage(qr.message);
    setCategory(qr.category || '');
    setErrorMsg('');
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    const cleanedShortcut = shortcut.startsWith('/') ? shortcut.substring(1) : shortcut;

    try {
      if (editId) {
        await updateQR({ id: editId, shortcut: cleanedShortcut, message, category }).unwrap();
      } else {
        await createQR({ shortcut: cleanedShortcut, message, category }).unwrap();
      }
      setShowModal(false);
      refetch();
    } catch (err: any) {
      setErrorMsg(err?.data?.message || (lang === 'id' ? 'Gagal menyimpan quick reply.' : 'Failed to save quick reply.'));
    }
  }

  async function handleDelete(id: number) {
    const confirmMsg = lang === 'id' 
      ? 'Apakah Anda yakin ingin menghapus quick reply ini?' 
      : 'Are you sure you want to delete this quick reply?';
    if (confirm(confirmMsg)) {
      setDeletingQRId(id);
      try {
        await deleteQR(id).unwrap();
        refetch();
      } catch (err) {
        alert(lang === 'id' ? 'Gagal menghapus.' : 'Failed to delete.');
      } finally {
        setDeletingQRId(null);
      }
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'cs']}>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <PageHeader
              eyebrow="CS & Admin"
              title={trans('qrTitle')}
              description={trans('qrDesc')}
            />
            <button
              onClick={openCreateModal}
              className="flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white shadow hover:bg-accent/90"
            >
              <Plus size={16} />
              {trans('qrAddBtn')}
            </button>
          </div>

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <QuickReplyCardSkeleton />
              <QuickReplyCardSkeleton />
              <QuickReplyCardSkeleton />
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {quickReplies.length === 0 ? (
                  <div className="col-span-full rounded-xl border border-line bg-white py-12 text-center text-sm text-ink/45 transition-all duration-300 hover:shadow-md">
                    {lang === 'id' ? 'Belum ada template balasan cepat.' : 'No quick reply templates available.'}
                  </div>
                ) : (
                  quickReplies.map((qr, index) => (
                    <div key={qr.id} className="group relative overflow-hidden flex flex-col justify-between rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md hover:border-accent/40">
                      <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-accent/80 to-accent" />
                      <div>
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink/35">#{(page - 1) * 10 + index + 1}</span>
                            <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-bold text-accent border border-accent/20 dark:border-accent/50">
                              /{qr.shortcut}
                            </span>
                          </div>
                          {qr.category && (
                            <span className="text-[10px] text-ink/45 font-medium uppercase tracking-wider">
                              {qr.category}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-ink/80 leading-relaxed whitespace-pre-wrap">{qr.message}</p>
                      </div>

                      <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-50 pt-3">
                        <button
                          onClick={() => openEditModal(qr)}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink/60 hover:bg-surface hover:text-ink"
                          title={lang === 'id' ? 'Edit Template' : 'Edit Template'}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={deletingQRId === qr.id}
                          onClick={() => handleDelete(qr.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-red-100 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                          title={lang === 'id' ? 'Hapus Template' : 'Delete Template'}
                        >
                          {deletingQRId === qr.id ? (
                            <Loader2 size={14} className="animate-spin text-red-600" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-xl border border-line overflow-hidden shadow-sm transition-all duration-300 hover:shadow-md">
                <Pagination
                  page={page}
                  total={total}
                  limit={10}
                  onPageChange={(newPage) => setPage(newPage)}
                />
              </div>
            </div>
          )}

          {/* EDIT/CREATE MODAL */}
          {showModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <MessageCircle size={18} className="text-accent" />
                    {editId 
                      ? (lang === 'id' ? 'Edit Template Balasan' : 'Edit Reply Template') 
                      : (lang === 'id' ? 'Buat Template Balasan' : 'Create Reply Template')}
                  </h3>
                  <button onClick={() => setShowModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  {errorMsg && (
                    <div className="rounded bg-red-50 p-2.5 text-xs text-red-700 border border-red-150">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{lang === 'id' ? 'Shortcut (Kata Kunci)' : 'Shortcut (Keyword)'}</label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-sm text-ink/40 font-bold">/</span>
                      <input
                        type="text"
                        required
                        value={shortcut}
                        onChange={(e) => setShortcut(e.target.value)}
                        placeholder="contoh: halo"
                        className="w-full rounded border border-line pl-6 pr-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <p className="text-[10px] text-ink/45 mt-0.5">
                      {lang === 'id' ? 'Jangan gunakan spasi atau karakter khusus.' : 'Do not use spaces or special characters.'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{lang === 'id' ? 'Kategori (Opsional)' : 'Category (Optional)'}</label>
                    <input
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder={lang === 'id' ? 'contoh: Salam, Penjualan' : 'e.g., Greetings, Sales'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('qrFormContent')}</label>
                    <textarea
                      required
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={lang === 'id' ? 'Masukkan template jawaban Anda...' : 'Enter your reply template...'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creatingQR || updatingQR}
                      className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {creatingQR || updatingQR ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{trans('loading')}</span>
                        </>
                      ) : (
                        <span>{trans('btnSave')}</span>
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
