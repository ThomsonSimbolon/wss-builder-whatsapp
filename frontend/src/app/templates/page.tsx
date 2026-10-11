'use client';

import { FileText, Loader2, Plus, ShieldAlert, Trash2, Eye, Clipboard, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { TemplateCardSkeleton } from '@/components/common/Skeleton';
import { useAppSelector } from '@/store/hooks';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useGetTemplatesQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
  MessageTemplate,
} from '@/store/api/templateApi';

type ApiError = {
  data?: { error?: { message?: string } };
  error?: string;
};

function getErrorMessage(error: unknown, fallback: string) {
  const apiError = error as ApiError;
  return apiError?.data?.error?.message ?? apiError?.error ?? fallback;
}

export default function TemplatesPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const isWriteAllowed = currentUser?.role === 'admin' || currentUser?.role === 'cs' || currentUser?.role === 'marketing';
  const { lang, t: trans } = useTranslation();

  // API Queries & Mutations
  const { data: templatesData, isLoading: loadingTemplates } = useGetTemplatesQuery();
  const [createTemplate, { isLoading: creating }] = useCreateTemplateMutation();
  const [updateTemplate, { isLoading: updating }] = useUpdateTemplateMutation();
  const [deleteTemplate] = useDeleteTemplateMutation();

  // Component States
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState<MessageTemplate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const templates = templatesData?.data ?? [];

  const selectedTemplate = useMemo(() => {
    return templates.find((t) => t.id === selectedTemplateId);
  }, [templates, selectedTemplateId]);

  async function handleCreateTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();
    const content = String(formData.get('content') ?? '').trim();
    const category = String(formData.get('category') ?? '').trim();

    if (!name || !content) {
      setError(lang === 'id' ? 'Nama dan isi template wajib diisi.' : 'Template name and content are required.');
      return;
    }

    try {
      await createTemplate({ name, content, category }).unwrap();
      form.reset();
      setShowCreateModal(false);
      setNotice(lang === 'id' ? 'Template baru berhasil disimpan.' : 'New template saved successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menyimpan template.' : 'Failed to save template.'));
    }
  }

  async function handleUpdateTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!templateToEdit) return;
    setError(null);
    setNotice(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();
    const content = String(formData.get('content') ?? '').trim();
    const category = String(formData.get('category') ?? '').trim();

    if (!name || !content) {
      setError(lang === 'id' ? 'Nama dan isi template wajib diisi.' : 'Template name and content are required.');
      return;
    }

    try {
      await updateTemplate({ id: templateToEdit.id, name, content, category }).unwrap();
      setShowEditModal(false);
      setTemplateToEdit(null);
      setNotice(lang === 'id' ? 'Template berhasil diperbarui.' : 'Template updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal memperbarui template.' : 'Failed to update template.'));
    }
  }

  async function handleDeleteTemplate(id: number) {
    setError(null);
    setNotice(null);
    const confirmMsg = lang === 'id'
      ? 'Apakah Anda yakin ingin menghapus template ini?'
      : 'Are you sure you want to delete this template?';

    if (!window.confirm(confirmMsg)) return;

    setDeletingId(id);
    try {
      await deleteTemplate(id).unwrap();
      if (selectedTemplateId === id) setSelectedTemplateId(null);
      setNotice(lang === 'id' ? 'Template berhasil dihapus.' : 'Template deleted successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menghapus template.' : 'Failed to delete template.'));
    } finally {
      setDeletingId(null);
    }
  }

  function handleCopyContent(text: string) {
    navigator.clipboard.writeText(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'cs', 'marketing']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={lang === 'id' ? 'Pustaka' : 'Library'}
            title={trans('tplTitle')}
            description={trans('tplDesc')}
            actions={
              isWriteAllowed ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setShowCreateModal(true);
                  }}
                  className="flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white shadow-sm hover:bg-accent/90"
                >
                  <Plus size={16} /> {trans('tplAddBtn')}
                </button>
              ) : undefined
            }
          />

          {notice ? <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div> : null}
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

          <section className="grid gap-6 xl:grid-cols-[1fr_420px]">
            {/* Left panel: Templates list */}
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
              <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                <h2 className="text-base font-bold text-ink">{lang === 'id' ? 'Daftar Template' : 'Template List'}</h2>
                <p className="mt-1 text-sm text-ink/65">
                  {lang === 'id' ? 'Pilih template untuk melihat konten lengkap.' : 'Select a template to view the full content.'}
                </p>
              </div>

              <div className="p-5">
                {loadingTemplates ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TemplateCardSkeleton />
                    <TemplateCardSkeleton />
                    <TemplateCardSkeleton />
                    <TemplateCardSkeleton />
                  </div>
                ) : null}
                {!loadingTemplates && templates.length === 0 ? (
                  <div className="text-sm text-ink/60 py-8 text-center">
                    {lang === 'id' ? 'Belum ada template pesan.' : 'No message templates available.'}
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  {templates.map((tpl) => {
                    const isSelected = tpl.id === selectedTemplateId;
                    return (
                      <div
                        key={tpl.id}
                        onClick={() => {
                          setSelectedTemplateId(tpl.id);
                          setError(null);
                        }}
                        className={`cursor-pointer rounded-lg border p-4 shadow-sm transition-all hover:border-accent/40 ${
                          isSelected ? 'border-accent bg-accent/5 ring-1 ring-accent' : 'border-line bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                            <FileText size={18} />
                          </div>
                          {isWriteAllowed ? (
                            <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => {
                                  setTemplateToEdit(tpl);
                                  setError(null);
                                  setShowEditModal(true);
                                }}
                                className="rounded p-1 text-ink/40 hover:bg-surface hover:text-ink"
                                title={lang === 'id' ? 'Edit Template' : 'Edit Template'}
                              >
                                <Eye size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === tpl.id}
                                onClick={() => handleDeleteTemplate(tpl.id)}
                                className="rounded p-1 text-ink/40 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition-colors"
                                title={lang === 'id' ? 'Hapus Template' : 'Delete Template'}
                              >
                                {deletingId === tpl.id ? <Loader2 size={15} className="animate-spin text-red-600" /> : <Trash2 size={15} />}
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <h3 className="mt-3 font-semibold text-ink truncate">{tpl.name}</h3>
                        {tpl.category && (
                          <span className="mt-1 inline-block rounded bg-surface px-1.5 py-0.5 text-[9px] font-bold uppercase text-ink/65 tracking-wider">
                            {tpl.category}
                          </span>
                        )}
                        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink/60">{tpl.content}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right panel: Details preview */}
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
              {selectedTemplate ? (
                <div className="flex flex-col h-full">
                  <div className="flex items-center justify-between border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                    <div>
                      <h2 className="text-base font-bold text-ink">{selectedTemplate.name}</h2>
                      {selectedTemplate.category && (
                        <p className="mt-1 text-xs text-ink/65">
                          {lang === 'id' ? 'Kategori:' : 'Category:'} <span className="font-bold text-accent">{selectedTemplate.category}</span>
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyContent(selectedTemplate.content)}
                      className="flex h-9 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs font-medium text-ink/75 hover:bg-surface shadow-xs"
                    >
                      <Clipboard size={14} /> {copySuccess ? (lang === 'id' ? 'Berhasil!' : 'Copied!') : (lang === 'id' ? 'Salin' : 'Copy')}
                    </button>
                  </div>

                  <div className="p-5 flex-1 bg-surface/30">
                    <div className="rounded-lg border border-line bg-white p-4 shadow-sm text-sm text-ink leading-relaxed whitespace-pre-wrap min-h-64">
                      {selectedTemplate.content}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex h-full min-h-64 flex-col items-center justify-center p-6 text-center text-ink/50">
                  <FileText size={32} className="text-ink/35 mb-2" />
                  <p className="text-sm">
                    {lang === 'id' ? 'Pilih template di samping untuk melihat detail.' : 'Select a template on the left to view details.'}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* CREATE MODAL */}
          {showCreateModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <FileText size={18} className="text-accent" />
                    {lang === 'id' ? 'Buat Template Baru' : 'Create New Template'}
                  </h3>
                  <button onClick={() => setShowCreateModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreateTemplate} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('tplFormTitle')}</label>
                    <input
                      name="name"
                      type="text"
                      required
                      placeholder={lang === 'id' ? 'Nama template (misal: salam_pembuka)' : 'Template name (e.g., greeting)'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Kategori (Opsional)' : 'Category (Optional)'}
                    </label>
                    <input
                      name="category"
                      type="text"
                      placeholder="Promosi, CS, Billing"
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('tplFormBody')}</label>
                    <textarea
                      name="content"
                      rows={5}
                      required
                      placeholder={lang === 'id' ? 'Tuliskan isi pesan template...' : 'Enter template message content...'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                    <p className="text-[10px] text-ink/45 mt-0.5">
                      {lang === 'id' ? 'Gunakan variabel seperti {{name}} untuk personalisasi pesan dinamis.' : 'Use variables like {{name}} for dynamic message personalization.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {creating ? (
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

          {/* EDIT MODAL */}
          {showEditModal && templateToEdit && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <FileText size={18} className="text-accent" />
                    {lang === 'id' ? 'Edit Template Pesan' : 'Edit Message Template'}
                  </h3>
                  <button onClick={() => { setShowEditModal(false); setTemplateToEdit(null); }} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleUpdateTemplate} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('tplFormTitle')}</label>
                    <input
                      name="name"
                      type="text"
                      required
                      defaultValue={templateToEdit.name}
                      placeholder={lang === 'id' ? 'Nama template' : 'Template name'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Kategori (Opsional)' : 'Category (Optional)'}
                    </label>
                    <input
                      name="category"
                      type="text"
                      defaultValue={templateToEdit.category || ''}
                      placeholder="Promosi, CS, Billing"
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('tplFormBody')}</label>
                    <textarea
                      name="content"
                      rows={5}
                      required
                      defaultValue={templateToEdit.content}
                      placeholder={lang === 'id' ? 'Tuliskan isi pesan template...' : 'Enter template message content...'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                    <p className="text-[10px] text-ink/45 mt-0.5">
                      {lang === 'id' ? 'Gunakan variabel seperti {{name}} untuk personalisasi pesan dinamis.' : 'Use variables like {{name}} for dynamic message personalization.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => { setShowEditModal(false); setTemplateToEdit(null); }}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={updating}
                      className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {updating ? (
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
