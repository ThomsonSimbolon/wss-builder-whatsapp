'use client';

import { Eye, FileSpreadsheet, Loader2, Plus, Star, Search, ShieldAlert, Upload, Users, Send, X, Download } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import { Contact, useCreateContactMutation, useGetContactsQuery, useImportContactsMutation, useSendManualMessageMutation, useUpdateContactMutation } from '@/store/api/contactApi';
import { Segment, useCreateSegmentMutation, useGetSegmentsQuery, usePreviewSegmentMutation } from '@/store/api/segmentApi';
import { useGetDevicesQuery } from '@/store/api/deviceApi';
import { useGetTemplatesQuery } from '@/store/api/templateApi';
import { useAppSelector } from '@/store/hooks';
import { Pagination } from '@/components/common/Pagination';
import { getFriendlyErrorMessage } from '@/utils/friendlyError';

type PreviewResult = {
  segmentId: string;
  total: number;
  sample: { id: string; name: string | null; phoneNumber: string }[];
};

function getErrorMessage(error: unknown, fallback: string) {
  return getFriendlyErrorMessage(error, fallback);
}

function parseLabels(value: string) {
  return value
    .split(',')
    .map((label) => label.trim())
    .filter(Boolean);
}

function parseSegmentFilters(formData: FormData) {
  const search = String(formData.get('segmentSearch') ?? '').trim();
  const labels = parseLabels(String(formData.get('segmentLabels') ?? ''));
  const customKey = String(formData.get('customKey') ?? '').trim();
  const customValue = String(formData.get('customValue') ?? '').trim();
  const optOutValue = String(formData.get('optOut') ?? 'ANY');

  const filters: Record<string, unknown> = {};
  if (search) filters.search = search;
  if (labels.length) filters.labelNames = labels;
  if (customKey && customValue) filters.customFields = { [customKey]: customValue };
  if (optOutValue === 'TRUE') filters.optOut = true;
  if (optOutValue === 'FALSE') filters.optOut = false;

  return filters;
}

export default function ContactsPage() {
  const user = useAppSelector((state) => state.auth.user);
  const isWriteAllowed = user?.role === 'admin' || user?.role === 'marketing' || user?.role === 'hrd';
  const { lang, t: trans } = useTranslation();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [exportingContacts, setExportingContacts] = useState(false);
  
  // Modal states
  const [showSendModal, setShowSendModal] = useState(false);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [sendingManual, setSendingManual] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const queryArgs = useMemo(() => ({
    search: search.trim() || undefined,
    page,
    limit: 10,
  }), [search, page]);
  const { data: contactsData, isFetching: loadingContacts, isError: contactsError } = useGetContactsQuery(queryArgs);
  const { data: segmentsData, isFetching: loadingSegments } = useGetSegmentsQuery();
  
  // New queries & mutations
  const { data: devicesData } = useGetDevicesQuery();
  const { data: templatesData } = useGetTemplatesQuery();
  const [sendManualMessage] = useSendManualMessageMutation();

  const [createContact, { isLoading: creatingContact }] = useCreateContactMutation();
  const [updateContact] = useUpdateContactMutation();
  const [importContacts, { isLoading: importingContacts }] = useImportContactsMutation();
  const [createSegment, { isLoading: creatingSegment }] = useCreateSegmentMutation();
  const [previewSegment, { isLoading: previewingSegment }] = usePreviewSegmentMutation();

  const contacts = contactsData?.data ?? [];
  const segments = segmentsData?.data ?? [];

  async function handleCreateContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const phoneNumber = String(formData.get('phoneNumber') ?? '').trim();
    const name = String(formData.get('name') ?? '').trim();
    const labels = parseLabels(String(formData.get('labels') ?? ''));

    if (!phoneNumber) {
      setError(lang === 'id' ? 'Nomor WhatsApp wajib diisi.' : 'WhatsApp number is required.');
      return;
    }

    try {
      await createContact({ phoneNumber, name, labels }).unwrap();
      form.reset();
      setNotice(lang === 'id' ? 'Kontak berhasil dibuat.' : 'Contact created successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal membuat kontak.' : 'Failed to create contact.'));
    }
  }

  async function handleImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!selectedFile) {
      setError(lang === 'id' ? 'Pilih file Excel/CSV terlebih dahulu.' : 'Please select an Excel/CSV file first.');
      return;
    }

    try {
      const result = await importContacts(selectedFile).unwrap();
      setNotice(lang === 'id' ? `Kontak berhasil diimport. Total baris: ${result.data?.imported ?? 0}` : `Contacts imported successfully. Total rows: ${result.data?.imported ?? 0}`);
      setSelectedFile(null);
      const input = document.getElementById('csv-file-input') as HTMLInputElement;
      if (input) input.value = '';
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal mengimport kontak.' : 'Failed to import contacts.'));
    }
  }

  async function handleCreateSegment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('segmentName') ?? '').trim();
    const filters = parseSegmentFilters(formData);

    if (!name) {
      setError(lang === 'id' ? 'Nama segment wajib diisi.' : 'Segment name is required.');
      return;
    }

    try {
      await createSegment({ name, filters }).unwrap();
      form.reset();
      setNotice(lang === 'id' ? 'Segment baru berhasil dibuat.' : 'New segment created successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal membuat segment.' : 'Failed to create segment.'));
    }
  }

  async function handlePreview(segment: Segment) {
    setError(null);
    setNotice(null);
    setPreview(null);

    try {
      const result = await previewSegment(segment.id).unwrap();
      setPreview({
        segmentId: String(segment.id),
        total: result.data.total,
        sample: result.data.sample,
      });
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal memuat preview segment.' : 'Failed to load segment preview.'));
    }
  }

  function handleOpenSendModal(contact: Contact) {
    setError(null);
    setNotice(null);
    setSelectedContact(contact);
    setSelectedDeviceId('');
    setSelectedTemplateId('');
    setShowSendModal(true);
  }

  function handleTemplateChange(templateId: string) {
    setSelectedTemplateId(templateId);
  }

  async function handleSendManualMessage() {
    if (!selectedContact || !selectedDeviceId || !selectedTemplateId) return;
    setError(null);
    setNotice(null);
    setSendingManual(true);

    try {
      await sendManualMessage({
        id: selectedContact.id,
        deviceId: Number(selectedDeviceId),
        templateId: Number(selectedTemplateId),
      }).unwrap();
      
      setNotice(lang === 'id' ? `Pesan manual berhasil dikirim ke ${selectedContact.name || selectedContact.phoneNumber}.` : `Manual message successfully sent to ${selectedContact.name || selectedContact.phoneNumber}.`);
      setShowSendModal(false);
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal mengirim pesan manual. Pastikan perangkat Anda online.' : 'Failed to send manual message. Make sure device is online.'));
    } finally {
      setSendingManual(false);
    }
  }

  async function handleToggleFavorite(contact: Contact) {
    try {
      await updateContact({ id: contact.id, isFavorite: !contact.isFavorite }).unwrap();
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal mengubah status favorit.' : 'Failed to update favorite status.'));
    }
  }

  async function handleToggleBlacklist(contact: Contact) {
    try {
      await updateContact({ id: contact.id, isBlacklisted: !contact.isBlacklisted }).unwrap();
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal mengubah status blacklist.' : 'Failed to update blacklist status.'));
    }
  }

  async function handleExportContacts() {
    setError(null);
    setExportingContacts(true);

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
      const token = localStorage.getItem('accessToken');

      const response = await fetch(`${apiBase}/contacts/export`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Export failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `contacts_export_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      setNotice(lang === 'id' ? 'Kontak berhasil di-export.' : 'Contacts exported successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal export kontak.' : 'Failed to export contacts.'));
    } finally {
      setExportingContacts(false);
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'supervisor', 'cs', 'marketing', 'hrd']}>
        <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="CRM"
          title={trans('contTitle')}
          description={trans('contDesc')}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {(user?.role === 'admin' || user?.role === 'marketing' || user?.role === 'supervisor') && (
                <Link
                  href="/campaigns?from_contacts=true"
                  className="flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white shadow-sm hover:bg-accent/90 transition-colors"
                >
                  <Send size={15} />
                  {lang === 'id' ? 'Kirim Campaign Broadcast' : 'Send Campaign Broadcast'}
                </Link>
              )}
              <button
                type="button"
                onClick={handleExportContacts}
                disabled={exportingContacts || loadingContacts}
                className="flex h-10 items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
              >
                <Download size={16} />
                {exportingContacts ? (lang === 'id' ? 'Meng-export...' : 'Exporting...') : (lang === 'id' ? 'Export CSV' : 'Export CSV')}
              </button>
              <div className="flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm text-ink/70">
                <Users size={16} /> {contactsData?.meta?.total ?? contacts.length} {lang === 'id' ? 'kontak' : 'contacts'}
              </div>
            </div>
          }
        />

        {notice ? <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div> : null}
        {error ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        {contactsError ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{lang === 'id' ? 'Kontak gagal dimuat. Pastikan API backend aktif dan token login valid.' : 'Failed to load contacts. Ensure the backend API is active and token is valid.'}</div> : null}

        <section className="grid gap-4 lg:grid-cols-[1fr_420px]">
          <div className="rounded-xl border border-line bg-white shadow-sm flex flex-col h-full justify-between overflow-hidden transition-all duration-300 hover:shadow-md">
            <div>
              <div className="flex flex-col gap-3 border-b border-line px-5 py-4 md:flex-row md:items-center md:justify-between bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                <div>
                  <h2 className="text-base font-bold text-ink">{lang === 'id' ? 'Daftar Kontak' : 'Contact List'}</h2>
                  <p className="mt-1 text-sm text-ink/50">{lang === 'id' ? 'Cari berdasarkan nama atau nomor WhatsApp.' : 'Search by name or WhatsApp number.'}</p>
                </div>
                <label className="flex h-10 w-full min-w-0 items-center gap-2 rounded-md border border-line px-3 text-sm text-ink/70 focus-within:border-accent sm:min-w-64 sm:w-auto">
                  <Search size={16} />
                  <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="w-full min-w-0 border-0 bg-transparent outline-none" placeholder={lang === 'id' ? 'Cari kontak' : 'Search contacts'} />
                </label>
              </div>
              <div className="divide-y divide-line">
              {loadingContacts ? <div className="px-5 py-6 text-sm text-ink/60">{lang === 'id' ? 'Memuat kontak...' : 'Loading contacts...'}</div> : null}
              {!loadingContacts && contacts.length === 0 ? <div className="px-5 py-8 text-sm text-ink/60">{lang === 'id' ? 'Belum ada kontak yang cocok.' : 'No matching contacts found.'}</div> : null}
              {contacts.map((contact, index) => (
                <div key={contact.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink flex items-center gap-2">
                        {(page - 1) * 10 + index + 1}. {contact.name || (lang === 'id' ? 'Tanpa nama' : 'No name')}
                        {contact.isFavorite ? (
                          <Star className="fill-amber-400 text-amber-400 shrink-0" size={14} />
                        ) : null}
                        {contact.isBlacklisted ? (
                          <span className="rounded px-1.5 py-0.2 text-[9px] font-bold text-red-700 bg-red-50 border border-red-100 uppercase shrink-0 tracking-wider">
                            {lang === 'id' ? 'Daftar Hitam' : 'Blacklisted'}
                          </span>
                        ) : null}
                      </p>
                      {contact.optOut ? <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700">Opt-out</span> : null}
                    </div>
                    <p className="mt-1 text-sm text-ink/60">{contact.phoneNumber}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    {(contact.labels ?? []).length === 0 ? <span className="text-xs text-ink/40 mr-1">{lang === 'id' ? 'Tanpa label' : 'No labels'}</span> : null}
                    {(contact.labels ?? []).map((label) => (
                      <span key={label.id} className="rounded-full border px-2 py-0.5 text-[10px] font-semibold" style={{ borderColor: label.color, color: label.color }}>
                        {label.name}
                      </span>
                    ))}
                    
                    {/* Favorite Star Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(contact)}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-white hover:bg-surface text-ink/50 transition-colors shadow-xs outline-none`}
                      title={contact.isFavorite ? (lang === 'id' ? 'Hapus Terfavorit' : 'Remove Favorite') : (lang === 'id' ? 'Jadikan Terfavorit' : 'Mark Favorite')}
                    >
                      <Star
                        size={13}
                        className={contact.isFavorite ? "fill-amber-400 text-amber-400" : "text-ink/35"}
                      />
                    </button>

                    {/* Blacklist Shield Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleBlacklist(contact)}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${
                        contact.isBlacklisted
                          ? 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
                          : 'border-line bg-white text-ink/35 hover:bg-surface'
                      } transition-colors shadow-xs outline-none`}
                      title={contact.isBlacklisted ? (lang === 'id' ? 'Buka Blokir' : 'Unblock') : (lang === 'id' ? 'Blokir Kontak' : 'Block Contact')}
                    >
                      <ShieldAlert size={13} className={contact.isBlacklisted ? "text-red-600" : "text-ink/35"} />
                    </button>

                    {user?.role === 'marketing' && (
                      <button
                        onClick={() => handleOpenSendModal(contact)}
                        className="flex items-center gap-1.5 h-8 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors shadow-xs"
                      >
                        <Send size={12} />
                        {lang === 'id' ? 'Kirim Pesan' : 'Send Message'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            </div>
            <Pagination
              page={page}
              total={contactsData?.meta?.total ?? 0}
              limit={10}
              onPageChange={(newPage) => setPage(newPage)}
            />
          </div>

          {isWriteAllowed ? (
            <div className="flex flex-col gap-4">
              <section className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
                <h2 className="text-base font-bold text-ink">{lang === 'id' ? 'Tambah Kontak' : 'Add Contact'}</h2>
                <form className="mt-4 flex flex-col gap-3" onSubmit={handleCreateContact}>
                  <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                    {lang === 'id' ? 'Nomor WhatsApp' : 'WhatsApp Number'}
                    <input name="phoneNumber" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder="62812xxxx" />
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                    {trans('colName')}
                    <input name="name" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder={lang === 'id' ? 'Nama kontak' : 'Contact name'} />
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                    Label
                    <input name="labels" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder="lead, vip" />
                  </label>
                  <button type="submit" disabled={creatingContact} className="flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-60 transition-colors">
                    {creatingContact ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                    <span>{creatingContact ? (lang === 'id' ? 'Menyimpan...' : 'Saving...') : (lang === 'id' ? 'Tambah Kontak' : 'Add Contact')}</span>
                  </button>
                </form>
              </section>

              <section className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
                <h2 className="text-base font-bold text-ink">{lang === 'id' ? 'Import CSV/XLSX' : 'Import CSV/XLSX'}</h2>
                <p className="mt-1 text-sm text-ink/60">{lang === 'id' ? 'Kolom nomor dapat bernama phone, nomor, whatsapp, nohp, atau hp.' : 'Phone column can be named phone, number, whatsapp, nohp, or hp.'}</p>
                <form className="mt-4 flex flex-col gap-3" onSubmit={handleImport}>
                  <div className="relative">
                    <input
                      id="csv-file-input"
                      name="file"
                      type="file"
                      accept=".csv,.xlsx"
                      className="sr-only"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                           setSelectedFile(e.target.files[0]);
                        } else {
                           setSelectedFile(null);
                        }
                      }}
                    />
                    
                    {selectedFile ? (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/30 px-4 py-5 text-center text-sm text-ink/75">
                        <FileSpreadsheet className="text-emerald-600" size={24} />
                        <div>
                          <p className="font-semibold text-emerald-800 truncate max-w-xs">{selectedFile.name}</p>
                          <p className="text-xs text-ink/50 mt-0.5">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            const input = document.getElementById('csv-file-input') as HTMLInputElement;
                            if (input) input.value = '';
                          }}
                          className="mt-1 text-xs font-semibold text-red-600 hover:text-red-700 hover:underline"
                        >
                          {lang === 'id' ? 'Hapus File' : 'Delete File'}
                        </button>
                      </div>
                    ) : (
                      <label
                        htmlFor="csv-file-input"
                        className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line bg-surface hover:bg-slate-50/50 hover:border-accent px-4 py-5 text-center text-sm text-ink/70 transition-all duration-200"
                      >
                        <FileSpreadsheet size={22} className="text-ink/40" />
                        <span className="font-medium text-ink/80">{lang === 'id' ? 'Klik untuk memilih file kontak' : 'Click to select contact file'}</span>
                        <span className="text-xs text-ink/45">{lang === 'id' ? 'Mendukung file .csv atau .xlsx' : 'Supports .csv or .xlsx files'}</span>
                      </label>
                    )}
                  </div>
                  <button type="submit" disabled={importingContacts} className="flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-60 transition-colors">
                    {importingContacts ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                    <span>{importingContacts ? (lang === 'id' ? 'Mengimport...' : 'Importing...') : (lang === 'id' ? 'Import Kontak' : 'Import Contacts')}</span>
                  </button>
                </form>
              </section>
            </div>
          ) : (
            <div className="rounded-md border border-line bg-white p-5 shadow-sm flex flex-col items-center justify-center text-center text-sm text-ink/50 min-h-64">
              <ShieldAlert size={28} className="text-ink/30 mb-2" />
              <span>{lang === 'id' ? 'Hanya Administrator, CS, dan Marketing yang dapat menambah atau mengimport kontak.' : 'Only Admin, CS, and Marketing staff can add or import contacts.'}</span>
            </div>
          )}
        </section>

        <section className="grid gap-4 lg:grid-cols-[420px_1fr]">
          {isWriteAllowed ? (
            <div className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
              <h2 className="text-base font-bold text-ink">{lang === 'id' ? 'Buat Segment' : 'Create Segment'}</h2>
              <form className="mt-4 flex flex-col gap-3" onSubmit={handleCreateSegment}>
                <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                  {lang === 'id' ? 'Nama segment' : 'Segment name'}
                  <input name="segmentName" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder={lang === 'id' ? 'Prospek aktif' : 'Active leads'} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                  Search
                  <input name="segmentSearch" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder={lang === 'id' ? 'Nama atau nomor' : 'Name or number'} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                  {lang === 'id' ? 'Label kontak' : 'Contact label'}
                  <input name="segmentLabels" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder="lead, vip" />
                </label>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                    Custom field
                    <input name="customKey" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder="city" />
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                    Value
                    <input name="customValue" className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent" placeholder="Jakarta" />
                  </label>
                </div>
                <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                  Opt-out
                  <select name="optOut" className="h-10 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent" defaultValue="ANY">
                    <option value="ANY">{lang === 'id' ? 'Semua status' : 'All status'}</option>
                    <option value="FALSE">{lang === 'id' ? 'Belum opt-out' : 'Not opted out'}</option>
                    <option value="TRUE">{lang === 'id' ? 'Sudah opt-out' : 'Opted out'}</option>
                  </select>
                </label>
                <button type="submit" disabled={creatingSegment || previewingSegment} className="flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-60 transition-colors">
                  {creatingSegment ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                  <span>{creatingSegment ? (lang === 'id' ? 'Membuat...' : 'Creating...') : (lang === 'id' ? 'Buat Segment' : 'Create Segment')}</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-md border border-line bg-white p-5 shadow-sm flex flex-col items-center justify-center text-center text-sm text-ink/50 min-h-64">
              <ShieldAlert size={28} className="text-ink/30 mb-2" />
              <span>{lang === 'id' ? 'Hanya Administrator, CS, dan Marketing yang dapat membuat segmentasi kontak.' : 'Only Admin, CS, and Marketing can build contact segments.'}</span>
            </div>
          )}

          <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
            <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
              <h2 className="text-base font-bold text-ink">Segments</h2>
              <p className="mt-1 text-sm text-ink/60">{lang === 'id' ? 'Preview memastikan filter segment menghasilkan kontak yang tepat sebelum dipakai campaign.' : 'Preview ensures the segment filter matches the correct contacts before campaign execution.'}</p>
            </div>
            <div className="divide-y divide-line">
              {loadingSegments ? <div className="px-5 py-6 text-sm text-ink/60">{lang === 'id' ? 'Memuat segment...' : 'Loading segments...'}</div> : null}
              {!loadingSegments && segments.length === 0 ? <div className="px-5 py-8 text-sm text-ink/60">{lang === 'id' ? 'Belum ada segment.' : 'No segments created yet.'}</div> : null}
              {segments.map((segment) => (
                <div key={segment.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div>
                    <p className="font-medium text-ink">{segment.name}</p>
                    <p className="mt-1 break-words text-sm text-ink/60">{JSON.stringify(segment.filters)}</p>
                  </div>
                  <button type="button" disabled={previewingSegment} onClick={() => handlePreview(segment)} className="flex h-9 items-center justify-center gap-2 rounded-md border border-line px-3 text-sm text-ink/70 hover:bg-surface disabled:opacity-60 transition-colors">
                    {previewingSegment ? <Loader2 size={15} className="animate-spin" /> : <Eye size={16} />}
                    <span>Preview</span>
                  </button>
                </div>
              ))}
            </div>
            {preview ? (
              <div className="border-t border-line bg-surface px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">{lang === 'id' ? 'Preview Segment' : 'Segment Preview'}</h3>
                  <span className="rounded-full border border-line bg-white px-2 py-0.5 text-xs text-ink/70">{preview.total} {lang === 'id' ? 'cocok' : 'matches'}</span>
                </div>
                <div className="mt-3 grid gap-2">
                  {preview.sample.length === 0 ? <p className="text-sm text-ink/60">{lang === 'id' ? 'Tidak ada sample kontak.' : 'No sample contacts.'}</p> : null}
                  {preview.sample.map((contact) => (
                    <div key={contact.id} className="rounded-md border border-line bg-white px-3 py-2 text-sm">
                      <span className="font-medium text-ink">{contact.name || (lang === 'id' ? 'Tanpa nama' : 'No name')}</span>
                      <span className="ml-2 text-ink/60">{contact.phoneNumber}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* ─── Modal Kirim Pesan Manual ────────────────────────────────────── */}
        {showSendModal && selectedContact && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-lg font-bold text-slate-900">{lang === 'id' ? 'Kirim Pesan Manual' : 'Send Manual Message'}</h3>
                <button
                  onClick={() => setShowSendModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="mt-4 flex flex-col gap-4">
                <div>
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">{lang === 'id' ? 'Penerima' : 'Recipient'}</p>
                  <p className="mt-1 text-sm font-bold text-slate-800">
                    {selectedContact.name || (lang === 'id' ? 'Tanpa nama' : 'No name')} ({selectedContact.phoneNumber})
                  </p>
                </div>

                <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                  {lang === 'id' ? 'Perangkat Pengirim (WhatsApp Device)' : 'Sender Device (WhatsApp Device)'}
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="h-10 rounded-lg border border-slate-200 px-3 text-sm bg-white focus:border-emerald-500 outline-none"
                  >
                    <option value="">-- {lang === 'id' ? 'Pilih Perangkat WhatsApp' : 'Select WhatsApp Device'} --</option>
                    {devicesData?.data
                      ?.filter((d) => d.status.toLowerCase() === 'connected')
                      ?.map((d) => (
                        <option key={d.ID} value={d.ID}>
                          {d.name} ({d.phone || (lang === 'id' ? 'Tanpa nomor' : 'No number')})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                  {lang === 'id' ? 'Template Pesan' : 'Message Template'}
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => handleTemplateChange(e.target.value)}
                    className="h-10 rounded-lg border border-slate-200 px-3 text-sm bg-white focus:border-emerald-500 outline-none"
                  >
                    <option value="">-- {lang === 'id' ? 'Pilih Template' : 'Select Template'} --</option>
                    {templatesData?.data?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">{lang === 'id' ? 'Pratonton Pesan' : 'Message Preview'}</p>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm text-slate-600 min-h-24 whitespace-pre-wrap">
                    {selectedTemplateId
                      ? templatesData?.data?.find((t) => String(t.id) === selectedTemplateId)?.content
                      : (lang === 'id' ? 'Pilih template untuk melihat isi pesan.' : 'Select a template to view message content.')}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  onClick={() => setShowSendModal(false)}
                  className="h-10 rounded-lg border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {trans('btnCancel')}
                </button>
                <button
                  disabled={sendingManual || !selectedDeviceId || !selectedTemplateId}
                  onClick={handleSendManualMessage}
                  className="flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  {sendingManual ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{lang === 'id' ? 'Mengirim...' : 'Sending...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'id' ? 'Kirim' : 'Send'}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
