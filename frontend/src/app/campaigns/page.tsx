'use client';

import {
  AlertCircle, CheckCircle2, Clipboard, Clock, FileSpreadsheet, Loader2,
  Pause, Play, Plus, RefreshCw, Send, Trash2, User, X, Check, XCircle, Users, Tag, Star,
  Paperclip, Image as ImageIcon, FileText, Film, Music, RotateCw, Smartphone
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { CampaignListItemSkeleton } from '@/components/common/Skeleton';
import { useGetDevicesQuery } from '@/store/api/deviceApi';
import { useGetTemplatesQuery } from '@/store/api/templateApi';
import { useUploadMediaMutation, MediaUploadResponse } from '@/store/api/mediaApi';
import {
  useCreateCampaignMutation,
  useDeleteCampaignMutation,
  useGetCampaignQuery,
  useGetCampaignsQuery,
  useGetRotationStatusQuery,
  usePauseCampaignMutation,
  useResumeCampaignMutation,
  useStartCampaignMutation,
  useSubmitApprovalMutation,
  useApproveCampaignMutation,
  useRejectCampaignMutation,
} from '@/store/api/campaignApi';
import { useGetContactsQuery, useGetRecipientsMutation } from '@/store/api/contactApi';
import { useAppSelector } from '@/store/hooks';
import { getFriendlyErrorMessage } from '@/utils/friendlyError';

function getErrorMessage(error: unknown, fallback: string) {
  return getFriendlyErrorMessage(error, fallback);
}

export default function CampaignsPage() {
  const searchParams = useSearchParams();
  const currentUser = useAppSelector((state) => state.auth.user);
  const isAdmin = currentUser?.role === 'admin';
  const isSupervisor = currentUser?.role === 'supervisor';
  const isMarketing = currentUser?.role === 'marketing';
  const canApprove = isAdmin || isSupervisor;

  // Queries
  const { data: campaignsData, isLoading: loadingCampaigns, refetch: refetchCampaigns } = useGetCampaignsQuery(undefined, {
    pollingInterval: 5000, // Poll list every 5s to show progress live!
  });
  const { data: devicesData } = useGetDevicesQuery();
  const { data: templatesData } = useGetTemplatesQuery();
  const { data: contactsData } = useGetContactsQuery();
  const { data: rotationData } = useGetRotationStatusQuery();

  // Mutations
  const [createCampaign, { isLoading: creating }] = useCreateCampaignMutation();
  const [deleteCampaign] = useDeleteCampaignMutation();
  const [startCampaign] = useStartCampaignMutation();
  const [pauseCampaign] = usePauseCampaignMutation();
  const [resumeCampaign] = useResumeCampaignMutation();
  const [submitApproval, { isLoading: submittingApproval }] = useSubmitApprovalMutation();
  const [approveCampaign, { isLoading: approvingCampaign }] = useApproveCampaignMutation();
  const [rejectCampaign, { isLoading: rejectingCampaign }] = useRejectCampaignMutation();
  const [getContactRecipients, { isLoading: loadingContactsRecipients }] = useGetRecipientsMutation();
  const [uploadMedia, { isLoading: uploadingMedia }] = useUploadMediaMutation();

  // States
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionLoadingCampId, setActionLoadingCampId] = useState<number | null>(null);
  const [actionType, setActionType] = useState<'start' | 'pause' | 'resume' | 'delete' | 'submit' | 'approve' | 'reject' | null>(null);

  // Approval Rejection Modal
  const [rejectModalCampaignId, setRejectModalCampaignId] = useState<number | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Wizard form states
  const [step, setStep] = useState(1);
  const [campaignName, setCampaignName] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [rotateDevices, setRotateDevices] = useState(false);
  const [selectedDevicePool, setSelectedDevicePool] = useState<number[]>([]);
  const [delayMin, setDelayMin] = useState(5);
  const [delayMax, setDelayMax] = useState(15);
  const [scheduleTime, setScheduleTime] = useState('');
  const [messageContent, setMessageContent] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [campaignMedia, setCampaignMedia] = useState<MediaUploadResponse | null>(null);
  const [mediaUploadError, setMediaUploadError] = useState<string | null>(null);
  const [recipientInputText, setRecipientInputText] = useState('');
  const [parsedRecipients, setParsedRecipients] = useState<{ phone: string; name: string }[]>([]);
  const [recipientSearchTerm, setRecipientSearchTerm] = useState('');
  const [recipientMode, setRecipientMode] = useState<'csv' | 'manual' | 'contacts'>('csv');
  const [contactSegmentTag, setContactSegmentTag] = useState('');
  const [contactFavoriteOnly, setContactFavoriteOnly] = useState(false);

  // Selected campaign detail query
  const { data: detailData, isLoading: loadingDetail } = useGetCampaignQuery(
    selectedCampaignId ?? 0,
    { skip: !selectedCampaignId, pollingInterval: 2000 } // Poll active campaign detail every 2s for progress!
  );

  const campaigns = campaignsData?.data ?? [];
  const devices = devicesData?.data ?? [];
  const templates = templatesData?.data ?? [];
  const selectedCampaign = campaigns.find((c) => c.id === selectedCampaignId);
  const campaignRecipients = detailData?.data?.recipients ?? [];

  // Filter connected devices for blasting
  const connectedDevices = useMemo(() => {
    return devices.filter((d) => d.status.toLowerCase() === 'connected');
  }, [devices]);

  const rotationDevices = rotationData?.data ?? [];

  // Filter parsed recipients for displaying in list/search
  const filteredRecipients = useMemo(() => {
    if (!recipientSearchTerm.trim()) return parsedRecipients;
    const term = recipientSearchTerm.toLowerCase();
    return parsedRecipients.filter(
      (r) =>
        r.name.toLowerCase().includes(term) ||
        r.phone.toLowerCase().includes(term)
    );
  }, [parsedRecipients, recipientSearchTerm]);

  const activeDetailCampaign = detailData?.data;

  // Extract unique contact labels for segmentation
  const availableContactTags = useMemo(() => {
    const contacts = contactsData?.data ?? [];
    const tagSet = new Set<string>();
    contacts.forEach((c) => {
      (c.labels ?? []).forEach((l) => {
        if (l.name) tagSet.add(l.name);
      });
    });
    return Array.from(tagSet);
  }, [contactsData]);

  // Handle URL query parameters (e.g. from /contacts)
  useEffect(() => {
    if (searchParams.get('from_contacts') === 'true') {
      setShowCreateModal(true);
      setRecipientMode('contacts');
      const tagParam = searchParams.get('tag');
      if (tagParam) {
        setContactSegmentTag(tagParam);
      }
    }
  }, [searchParams]);

  // Handle Loading Recipients from Contacts Database & Segmentation
  async function handleLoadFromContacts() {
    setError(null);
    try {
      const res = await getContactRecipients({
        tag: contactSegmentTag || undefined,
        favoriteOnly: contactFavoriteOnly || undefined,
      }).unwrap();

      const recipients = (res.data ?? []).map((r) => ({
        phone: r.phone,
        name: r.name || '',
      }));

      if (recipients.length === 0) {
        setError('Tidak ada kontak aktif yang cocok dengan filter yang dipilih.');
        return;
      }

      setParsedRecipients(recipients);
      setNotice(`Berhasil memuat ${recipients.length} kontak dari database.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Gagal memuat kontak dari database.'));
    }
  }

  // Handle CSV file upload & parsing
  function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = String(event.target?.result ?? '');
      const lines = text.split(/\r?\n/);
      const parsed: { phone: string; name: string }[] = [];

      for (const line of lines) {
        if (!line.trim()) continue;
        const parts = line.split(',');
        const phone = parts[0]?.trim();
        const name = parts[1] ? parts[1].trim() : '';

        if (phone && phone.length >= 5) {
          parsed.push({ phone, name });
        }
      }

      setParsedRecipients(parsed);
      setNotice(`Berhasil membaca ${parsed.length} nomor penerima dari CSV.`);
    };
    reader.readAsText(file);
  }

  // Parse manual input: "+6281234567, Thomson" line by line
  function handleParseManualInput() {
    const lines = recipientInputText.split(/\r?\n/);
    const parsed: { phone: string; name: string }[] = [];

    for (const line of lines) {
      if (!line.trim()) continue;
      const parts = line.split(',');
      const phone = parts[0]?.trim();
      const name = parts[1] ? parts[1].trim() : '';

      if (phone && phone.length >= 5) {
        parsed.push({ phone, name });
      }
    }

    setParsedRecipients(parsed);
    setNotice(`Berhasil memproses ${parsed.length} nomor penerima.`);
  }

  // Delete recipient from parsed list
  function handleDeleteRecipient(phone: string) {
    setParsedRecipients((prev) => prev.filter((r) => r.phone !== phone));
  }

  // Template change fills text area
  function handleTemplateChange(templateId: string) {
    setSelectedTemplateId(templateId);
    if (!templateId) return;
    const tpl = templates.find((t) => String(t.id) === templateId);
    if (tpl) {
      setMessageContent(tpl.content);
    }
  }

  // Handle media file upload for blast
  async function handleMediaUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      setMediaUploadError('Ukuran file maksimal 25 MB');
      return;
    }

    setMediaUploadError(null);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await uploadMedia(formData).unwrap();
      if (res?.data) {
        setCampaignMedia(res.data);
      }
    } catch (err) {
      setMediaUploadError(getErrorMessage(err, 'Gagal mengunggah media lampiran.'));
    }
  }

  // Submit wizard to create campaign
  async function handleSubmitCampaign() {
    setError(null);
    setNotice(null);

    if (!campaignName.trim() || (!rotateDevices && !selectedDeviceId) || !messageContent.trim()) {
      setError('Nama, perangkat, dan isi template pesan wajib ditentukan.');
      return;
    }

    if (rotateDevices && connectedDevices.length === 0) {
      setError('Tidak ada perangkat terhubung untuk rotasi multi-device.');
      return;
    }

    if (parsedRecipients.length === 0) {
      setError('Harap masukkan minimal satu penerima.');
      return;
    }

    const effectiveDeviceId = rotateDevices
      ? (selectedDevicePool[0] || (connectedDevices[0] ? Number(connectedDevices[0].ID) : 0))
      : Number(selectedDeviceId);

    try {
      await createCampaign({
        name: campaignName,
        deviceId: effectiveDeviceId,
        rotateDevices: rotateDevices,
        devicePool: rotateDevices && selectedDevicePool.length > 0 ? selectedDevicePool.join(',') : undefined,
        templateId: selectedTemplateId ? Number(selectedTemplateId) : undefined,
        content: messageContent,
        scheduledAt: scheduleTime ? new Date(scheduleTime).toISOString() : undefined,
        delayMin: Number(delayMin),
        delayMax: Number(delayMax),
        mediaType: campaignMedia?.type,
        mediaUrl: campaignMedia?.url,
        recipients: parsedRecipients,
      }).unwrap();

      setShowCreateModal(false);
      resetWizard();
      setNotice('Campaign baru berhasil disimpan sebagai draft.');
      refetchCampaigns();
    } catch (err) {
      setError(getErrorMessage(err, 'Gagal menyimpan campaign.'));
    }
  }

  function resetWizard() {
    setStep(1);
    setCampaignName('');
    setSelectedDeviceId('');
    setRotateDevices(false);
    setSelectedDevicePool([]);
    setDelayMin(5);
    setDelayMax(15);
    setScheduleTime('');
    setMessageContent('');
    setSelectedTemplateId('');
    setCampaignMedia(null);
    setMediaUploadError(null);
    setRecipientInputText('');
    setParsedRecipients([]);
    setRecipientSearchTerm('');
    setRecipientMode('csv');
    setContactSegmentTag('');
    setContactFavoriteOnly(false);
    setError(null);
  }

  // Control Actions
  async function handleStart(id: number) {
    setActionLoadingCampId(id);
    setActionType('start');
    try {
      await startCampaign(id).unwrap();
      setNotice('Campaign berhasil dijalankan.');
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal menjalankan campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  async function handleSubmitApproval(id: number) {
    setActionLoadingCampId(id);
    setActionType('submit');
    try {
      await submitApproval(id).unwrap();
      setNotice('Campaign berhasil diajukan untuk approval ke Supervisor/Admin.');
      refetchCampaigns();
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal mengajukan approval campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  async function handleApprove(id: number) {
    setActionLoadingCampId(id);
    setActionType('approve');
    try {
      await approveCampaign(id).unwrap();
      setNotice('Campaign berhasil disetujui (Approved) dan siap dijalankan.');
      refetchCampaigns();
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal menyetujui campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  async function handleRejectConfirm() {
    if (!rejectModalCampaignId || !rejectionReasonInput.trim()) return;
    setActionLoadingCampId(rejectModalCampaignId);
    setActionType('reject');
    try {
      await rejectCampaign({ id: rejectModalCampaignId, reason: rejectionReasonInput.trim() }).unwrap();
      setNotice('Campaign telah ditolak.');
      setRejectModalCampaignId(null);
      setRejectionReasonInput('');
      refetchCampaigns();
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal menolak campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  async function handlePause(id: number) {
    setActionLoadingCampId(id);
    setActionType('pause');
    try {
      await pauseCampaign(id).unwrap();
      setNotice('Campaign berhasil dijeda.');
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal menjeda campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  async function handleResume(id: number) {
    setActionLoadingCampId(id);
    setActionType('resume');
    try {
      await resumeCampaign(id).unwrap();
      setNotice('Campaign berhasil dilanjutkan.');
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal melanjutkan campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Apakah Anda yakin ingin menghapus campaign ini?')) return;
    setActionLoadingCampId(id);
    setActionType('delete');
    try {
      await deleteCampaign(id).unwrap();
      setNotice('Campaign berhasil dihapus.');
      if (selectedCampaignId === id) setSelectedCampaignId(null);
    } catch (err) {
      alert(getErrorMessage(err, 'Gagal menghapus campaign.'));
    } finally {
      setActionLoadingCampId(null);
      setActionType(null);
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'supervisor', 'marketing']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow="Marketing"
            title="Campaigns & Blast"
            description="Broadcast pesan massal secara terjadwal dengan perlindungan anti-ban delay safety."
            actions={
              <button
                type="button"
                onClick={() => {
                  resetWizard();
                  setShowCreateModal(true);
                }}
                className="flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white shadow-sm hover:bg-accent/90"
              >
                <Plus size={16} /> Buat Campaign
              </button>
            }
          />

          {/* Success Notification Alert */}
          {notice && (
            <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{notice}</span>
              <button type="button" className="ml-auto text-green-700 hover:text-green-900" onClick={() => setNotice(null)}>
                <X size={15} />
              </button>
            </div>
          )}

          <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-3">
            {/* Left: Campaign List */}
            <div className="lg:col-span-2 flex flex-col gap-4">
              <section className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
                <div className="border-b border-line px-5 py-4 flex items-center justify-between bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                  <h2 className="text-base font-bold text-ink">Daftar Campaign</h2>
                  <button onClick={() => refetchCampaigns()} className="text-ink/40 hover:text-ink transition-colors p-1" title="Muat Ulang">
                    <RefreshCw size={15} />
                  </button>
                </div>

                <div className="divide-y divide-line max-h-[600px] overflow-y-auto w-full">
                  {loadingCampaigns && (
                    <div className="divide-y divide-line">
                      <CampaignListItemSkeleton />
                      <CampaignListItemSkeleton />
                      <CampaignListItemSkeleton />
                    </div>
                  )}
                  {!loadingCampaigns && campaigns.length === 0 && (
                    <div className="text-sm text-ink/60 p-10 text-center">Belum ada campaign yang dibuat.</div>
                  )}

                  {campaigns.map((camp) => {
                    const progress = camp.total > 0 ? Math.round(((camp.sent + camp.failed) / camp.total) * 100) : 0;
                    const isSelected = selectedCampaignId === camp.id;

                    return (
                      <div
                        key={camp.id}
                        onClick={() => setSelectedCampaignId(camp.id)}
                        className={`p-5 transition-colors cursor-pointer flex flex-col gap-3 hover:bg-surface/50 ${
                          isSelected ? 'bg-accent/5 border-l-2 border-accent' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="font-medium text-sm text-ink">{camp.name}</h3>
                              {camp.rotateDevices && (
                                <span className="flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700">
                                  <RotateCw size={9} /> Rotasi Multi-Device
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-ink/45 mt-0.5">
                              Dibuat: {new Date(camp.createdAt).toLocaleDateString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            {camp.approvalStatus === 'pending' || camp.status === 'pending_approval' ? (
                              <span className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                                Pending Approval
                              </span>
                            ) : camp.approvalStatus === 'approved' || camp.status === 'approved' ? (
                              <span className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Approved
                              </span>
                            ) : camp.approvalStatus === 'rejected' || camp.status === 'rejected' ? (
                              <span className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200" title={camp.rejectionReason ? `Alasan: ${camp.rejectionReason}` : undefined}>
                                Ditolak
                              </span>
                            ) : null}

                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                                camp.status === 'completed'
                                  ? 'bg-green-50 text-green-700 border border-green-200'
                                  : camp.status === 'running'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200 animate-pulse'
                                  : camp.status === 'paused'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : camp.status === 'failed'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-gray-50 text-gray-600 border border-gray-200'
                              }`}
                            >
                              {camp.status}
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between text-xs text-ink/60">
                            <span>Progres Kirim</span>
                            <span className="font-semibold">{progress}% ({camp.sent + camp.failed}/{camp.total})</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden border border-line">
                            <div
                              className={`h-full rounded-full transition-all duration-350 ${
                                camp.status === 'completed'
                                  ? 'bg-green-600'
                                  : camp.status === 'failed'
                                  ? 'bg-red-600'
                                  : 'bg-accent'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>

                        {/* Detail counts and Action Buttons */}
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs text-ink/50 pt-1 border-t border-dashed border-line">
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            <span>Succeed: <b className="text-green-700 font-semibold">{camp.sent}</b></span>
                            <span>Failed: <b className="text-red-700 font-semibold">{camp.failed}</b></span>
                            <span>Delay: <b>{camp.delayMin}-{camp.delayMax}s</b></span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
                            {/* Workflow Approval Action Buttons */}
                            {(camp.status === 'pending_approval' || camp.approvalStatus === 'pending') && canApprove && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionLoadingCampId === camp.id}
                                  onClick={() => handleApprove(camp.id)}
                                  className="flex h-7 items-center gap-1 rounded bg-emerald-600 px-2.5 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                                  title="Setujui Campaign (Approve)"
                                >
                                  {actionLoadingCampId === camp.id && actionType === 'approve' ? (
                                    <Loader2 size={11} className="animate-spin" />
                                  ) : (
                                    <Check size={11} />
                                  )}
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoadingCampId === camp.id}
                                  onClick={() => {
                                    setRejectModalCampaignId(camp.id);
                                    setRejectionReasonInput('');
                                  }}
                                  className="flex h-7 items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 transition-colors"
                                  title="Tolak Campaign"
                                >
                                  <XCircle size={11} />
                                  <span>Tolak</span>
                                </button>
                              </>
                            )}

                            {(camp.status === 'draft' || camp.status === 'rejected' || camp.approvalStatus === 'rejected') && (
                              <button
                                type="button"
                                disabled={actionLoadingCampId === camp.id}
                                onClick={() => handleSubmitApproval(camp.id)}
                                className="flex h-7 items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 text-[11px] font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition-colors"
                                title="Ajukan Persetujuan ke Supervisor / Admin"
                              >
                                {actionLoadingCampId === camp.id && actionType === 'submit' ? (
                                  <Loader2 size={11} className="animate-spin" />
                                ) : (
                                  <Send size={10} />
                                )}
                                <span>Ajukan Approval</span>
                              </button>
                            )}

                            {/* Start Blast Button */}
                            {(camp.status === 'approved' || (isAdmin && camp.status === 'draft') || camp.status === 'scheduled' || camp.status === 'failed') && (
                              <button
                                type="button"
                                disabled={actionLoadingCampId === camp.id || camp.approvalStatus === 'pending' || camp.approvalStatus === 'rejected'}
                                onClick={() => handleStart(camp.id)}
                                className="flex h-7 items-center gap-1 rounded bg-accent px-2.5 text-[11px] font-medium text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
                                title="Jalankan Campaign"
                              >
                                {actionLoadingCampId === camp.id && actionType === 'start' ? (
                                  <Loader2 size={11} className="animate-spin" />
                                ) : (
                                  <Play size={10} fill="white" />
                                )}
                                <span>Kirim</span>
                              </button>
                            )}

                            {camp.status === 'running' && (
                              <button
                                type="button"
                                disabled={actionLoadingCampId === camp.id}
                                onClick={() => handlePause(camp.id)}
                                className="flex h-7 items-center gap-1 rounded bg-amber-500 px-2.5 text-[11px] font-medium text-white hover:bg-amber-600 disabled:opacity-50 transition-colors"
                                title="Jeda Campaign"
                              >
                                {actionLoadingCampId === camp.id && actionType === 'pause' ? (
                                  <Loader2 size={11} className="animate-spin" />
                                ) : (
                                  <Pause size={10} fill="white" />
                                )}
                                <span>Jeda</span>
                              </button>
                            )}
                            {camp.status === 'paused' && (
                              <button
                                type="button"
                                disabled={actionLoadingCampId === camp.id}
                                onClick={() => handleResume(camp.id)}
                                className="flex h-7 items-center gap-1 rounded bg-green-600 px-2.5 text-[11px] font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-colors"
                                title="Lanjutkan Campaign"
                              >
                                {actionLoadingCampId === camp.id && actionType === 'resume' ? (
                                  <Loader2 size={11} className="animate-spin" />
                                ) : (
                                  <Play size={10} fill="white" />
                                )}
                                <span>Lanjut</span>
                              </button>
                            )}
                            {camp.status !== 'running' && (
                              <button
                                type="button"
                                disabled={actionLoadingCampId === camp.id}
                                onClick={() => handleDelete(camp.id)}
                                className="flex h-7 w-7 items-center justify-center rounded border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
                                title="Hapus Campaign"
                              >
                                {actionLoadingCampId === camp.id && actionType === 'delete' ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <Trash2 size={13} />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right: Campaign Details & Live Feed */}
            <div className="lg:col-span-1">
              <section className="rounded-xl border border-line bg-white shadow-sm sticky top-20 min-h-[400px] flex flex-col overflow-hidden transition-all duration-300 hover:shadow-md">
                <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                  <h2 className="text-base font-bold text-ink">Laporan & Status Penerima</h2>
                </div>

                {!selectedCampaignId && (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-ink/50 text-sm">
                    <Send size={24} className="text-ink/30 mb-2" />
                    <span>Pilih salah satu campaign di panel kiri untuk melihat status live pengiriman.</span>
                  </div>
                )}

                {selectedCampaignId && selectedCampaign && (
                  <div className="p-5 flex flex-col gap-4 flex-1">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-col">
                          <h3 className="font-semibold text-sm text-ink">{selectedCampaign.name}</h3>
                          <span className="text-[10px] text-ink/50 mt-0.5">
                            {selectedCampaign.rotateDevices
                              ? `Rotasi Multi-Device ${selectedCampaign.devicePool ? `(Pool: ${selectedCampaign.devicePool})` : '(Semua Terhubung)'}`
                              : `Perangkat ID: #${selectedCampaign.deviceId}`}
                          </span>
                        </div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border border-line bg-surface">
                          {selectedCampaign.approvalStatus || selectedCampaign.status}
                        </span>
                      </div>
                      {selectedCampaign.rejectionReason && (
                        <div className="mt-2 rounded-md bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                          <p className="font-semibold flex items-center gap-1"><XCircle size={13} /> Alasan Penolakan:</p>
                          <p className="mt-0.5 leading-relaxed">{selectedCampaign.rejectionReason}</p>
                        </div>
                      )}
                      <p className="text-xs text-ink/65 mt-2 border-b border-line pb-3 leading-relaxed">
                        {selectedCampaign.content}
                      </p>
                      {selectedCampaign.mediaUrl && (
                        <div className="mt-2 flex items-center justify-between rounded-md bg-surface p-2 border border-line text-xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <Paperclip size={13} className="text-accent shrink-0" />
                            <span className="font-semibold text-ink capitalize text-[11px]">{selectedCampaign.mediaType || 'Media'}:</span>
                            <a
                              href={selectedCampaign.mediaUrl.startsWith('/uploads') ? `${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'}${selectedCampaign.mediaUrl}` : selectedCampaign.mediaUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-accent hover:underline text-[11px] truncate"
                            >
                              Lihat File Lampiran
                            </a>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 flex-1">
                      <h4 className="text-xs font-semibold text-ink/70">Live Recipients Status</h4>

                      {loadingDetail && <div className="text-xs text-ink/50 py-4">Memuat status...</div>}

                      <div className="divide-y divide-line max-h-[300px] overflow-y-auto border border-line rounded bg-surface/50 text-xs">
                        {campaignRecipients.length === 0 && (
                          <div className="p-4 text-center text-ink/40">Belum ada penerima terdaftar.</div>
                        )}
                        {campaignRecipients.map((rec) => (
                          <div key={rec.id} className="p-3 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-medium text-ink">{rec.name || 'Tanpa Nama'}</p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-ink/50 text-[10px]">{rec.phone}</span>
                                {rec.deviceId && (
                                  <span className="rounded bg-indigo-50 border border-indigo-200 px-1 py-0.2 text-[9px] font-mono text-indigo-700">
                                    Dev #{rec.deviceId}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                                  rec.status === 'sent'
                                    ? 'bg-green-100 text-green-800'
                                    : rec.status === 'failed'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-gray-100 text-gray-600'
                                }`}
                              >
                                {rec.status}
                              </span>
                              {rec.status === 'failed' && rec.errorMsg && (
                                <span className="text-[9px] text-red-600 max-w-[120px] truncate" title={rec.errorMsg}>
                                  {rec.errorMsg}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>

        {/* Modal: Create Campaign Wizard */}
        {showCreateModal && (
          <div className="fixed inset-0 z-30 flex items-center justify-center bg-ink/35 px-4 py-4">
            <section className="w-full max-w-lg sm:max-w-xl md:max-w-2xl rounded-lg bg-white p-4 sm:p-6 shadow-xl border border-line flex flex-col max-h-[90vh] overflow-hidden">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-line pb-3">
                <div>
                  <h2 className="text-base font-semibold text-ink font-mono">Buat Campaign Baru</h2>
                  <p className="text-xs text-ink/50 mt-1">Langkah {step} dari 3</p>
                </div>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-ink/40 hover:bg-surface hover:text-ink transition-colors"
                  onClick={() => setShowCreateModal(false)}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Progress Steps Indicators */}
              <div className="flex items-center w-full mt-5 mb-5 pb-4 border-b border-line/40 px-1 overflow-x-auto scrollbar-hide">
                {[1, 2, 3].map((s) => (
                  <div key={s} className="flex items-center flex-1 last:flex-none">
                    <div className="flex items-center gap-2 shrink-0">
                      <div
                        className={`h-6 w-6 sm:h-7 sm:w-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 transition-colors duration-200 ${
                          step >= s
                            ? 'bg-accent text-white shadow-sm'
                            : 'bg-surface text-ink/40 border border-line'
                        }`}
                      >
                        {s}
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
                          step >= s ? 'text-ink' : 'text-ink/40'
                        }`}
                      >
                        {s === 1 ? 'Detail' : s === 2 ? 'Konten' : 'Penerima'}
                      </span>
                    </div>
                    {s < 3 && (
                      <div className="flex-1 mx-3 sm:mx-6 h-0.5 min-w-[2rem] bg-line relative rounded-full overflow-hidden">
                        <div
                          className={`absolute top-0 left-0 h-full bg-accent transition-all duration-300 ${
                            step > s ? 'w-full' : 'w-0'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Error messages */}
              {error && (
                <div className="mt-4 flex gap-2 rounded bg-red-50 border border-red-200 p-3 text-xs text-red-800 leading-relaxed">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Step Contents */}
              <div className="flex-1 overflow-y-auto py-4 mt-2 flex flex-col gap-3 sm:gap-4 pr-1 -mx-1 px-1">
                {step === 1 && (
                  <>
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                      Nama Campaign
                      <input
                        type="text"
                        required
                        className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent"
                        placeholder="Contoh: Promo Diskon Hijab Lebaran"
                        value={campaignName}
                        onChange={(e) => setCampaignName(e.target.value)}
                      />
                    </label>

                    {/* Device Selection & Multi-Device Rotation Toggle */}
                    <div className="rounded-lg border border-line bg-surface/50 p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rotateDevices}
                            onChange={(e) => setRotateDevices(e.target.checked)}
                            className="h-4 w-4 rounded border-line text-accent focus:ring-accent"
                          />
                          <RotateCw size={14} className={rotateDevices ? "text-accent animate-spin" : "text-ink/60"} style={{ animationDuration: '6s' }} />
                          <span>Aktifkan Rotasi Multi-Device (Anti-Ban)</span>
                        </label>
                        <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Load Balancing
                        </span>
                      </div>

                      {rotateDevices ? (
                        <div className="flex flex-col gap-2 mt-1">
                          <p className="text-[11px] text-ink/60 leading-relaxed">
                            Pesan blast akan didistribusikan secara otomatis ke perangkat aktif berdasarkan sisa kuota harian & level warmup anti-ban.
                          </p>

                          <div className="flex flex-col gap-1 max-h-44 overflow-y-auto divide-y divide-line border border-line rounded bg-white p-1">
                            {connectedDevices.length === 0 ? (
                              <div className="p-3 text-center text-xs text-amber-700">
                                Tidak ada perangkat terhubung. Silakan hubungkan WhatsApp di menu Devices.
                              </div>
                            ) : (
                              connectedDevices.map((d) => {
                                const rot = rotationDevices.find((r) => r.device_id === d.ID);
                                const isChecked = selectedDevicePool.length === 0 || selectedDevicePool.includes(d.ID);
                                return (
                                  <label
                                    key={d.ID}
                                    className="flex items-center justify-between p-2 hover:bg-surface/50 cursor-pointer rounded transition-colors text-xs"
                                  >
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            setSelectedDevicePool((prev) => [...prev, d.ID]);
                                          } else {
                                            if (selectedDevicePool.length === 0) {
                                              setSelectedDevicePool(connectedDevices.map((cd) => cd.ID).filter((id) => id !== d.ID));
                                            } else {
                                              setSelectedDevicePool((prev) => prev.filter((id) => id !== d.ID));
                                            }
                                          }
                                        }}
                                        className="h-3.5 w-3.5 rounded border-line text-accent"
                                      />
                                      <div>
                                        <span className="font-medium text-ink">{d.name}</span>
                                        <span className="text-[10px] text-ink/50 ml-1.5 font-mono">({d.phone || 'no phone'})</span>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      {rot ? (
                                        <div className="text-right">
                                          <span className="text-[10px] font-medium text-ink/70">
                                            Sisa: <b className="text-emerald-600">{rot.available}</b> / {rot.daily_limit}
                                          </span>
                                          <span className="text-[9px] text-ink/40 ml-1">
                                            (Lv.{rot.warmup_level})
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="text-[10px] text-emerald-600 font-medium">Aktif</span>
                                      )}
                                    </div>
                                  </label>
                                );
                              })
                            )}
                          </div>
                          <div className="flex justify-between items-center text-[10px] text-ink/50 px-0.5">
                            <span>
                              {selectedDevicePool.length === 0
                                ? `Menggunakan seluruh (${connectedDevices.length}) perangkat terhubung.`
                                : `${selectedDevicePool.length} dari ${connectedDevices.length} perangkat dipilih untuk rotasi.`}
                            </span>
                            {selectedDevicePool.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedDevicePool([])}
                                className="text-accent hover:underline font-medium"
                              >
                                Gunakan Semua
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-medium text-ink">Perangkat Pengirim (WhatsApp Tunggal)</label>
                          <select
                            required={!rotateDevices}
                            className="h-10 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent"
                            value={selectedDeviceId}
                            onChange={(e) => setSelectedDeviceId(e.target.value)}
                          >
                            <option value="">-- Pilih Perangkat Terhubung --</option>
                            {connectedDevices.map((d) => {
                              const rot = rotationDevices.find((r) => r.device_id === d.ID);
                              return (
                                <option key={d.ID} value={d.ID}>
                                  {d.name} ({d.phone || 'no phone'}) {rot ? `— Sisa Kuota: ${rot.available}/${rot.daily_limit}` : ''}
                                </option>
                              );
                            })}
                          </select>
                          {connectedDevices.length === 0 && (
                            <span className="text-[11px] text-amber-700">
                              *Tidak ada perangkat yang terhubung. Hubungkan perangkat Anda di menu <b>Devices</b> terlebih dahulu.
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                        Min Delay (Detik)
                        <input
                          type="number"
                          min={2}
                          className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent"
                          value={delayMin}
                          onChange={(e) => setDelayMin(Number(e.target.value))}
                        />
                      </label>
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                        Max Delay (Detik)
                        <input
                          type="number"
                          min={delayMin + 1}
                          className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent"
                          value={delayMax}
                          onChange={(e) => setDelayMax(Number(e.target.value))}
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                      Jadwalkan Pengiriman (Opsional)
                      <input
                        type="datetime-local"
                        className="h-10 rounded-md border border-line px-3 text-sm outline-none focus:border-accent bg-white"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                      />
                      <span className="text-[10px] text-ink/40">Kosongkan jika ingin segera mengirim secara manual.</span>
                    </label>
                  </>
                )}

                {step === 2 && (
                  <>
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                      Pilih dari Template Pesan (Opsional)
                      <select
                        className="h-10 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent"
                        value={selectedTemplateId}
                        onChange={(e) => handleTemplateChange(e.target.value)}
                      >
                        <option value="">-- Buat Draft Baru / Custom --</option>
                        {templates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.category})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                      Konten Pesan (Mendukung Variabel)
                      <textarea
                        required
                        rows={6}
                        className="rounded-md border border-line p-3 text-sm outline-none focus:border-accent resize-none leading-relaxed"
                        placeholder="Contoh: Halo {{name}}, silakan gunakan kode promo..."
                        value={messageContent}
                        onChange={(e) => setMessageContent(e.target.value)}
                      />
                      <span className="text-[11px] text-ink/45">
                        *Gunakan placeholder <b>{"{{name}}"}</b> untuk menyisipkan nama penerima secara otomatis.
                      </span>
                    </label>

                    {/* Media Attachment Upload for Blast */}
                    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface/40 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                          <Paperclip size={14} className="text-accent" />
                          Lampiran Media (Opsional)
                        </span>
                        <span className="text-[10px] text-ink/40">Maksimal 25MB (Gambar, Dokumen, Video, Audio)</span>
                      </div>

                      {campaignMedia ? (
                        <div className="flex items-center justify-between rounded-md border border-line bg-white p-2.5">
                          <div className="flex items-center gap-2.5 overflow-hidden">
                            {campaignMedia.type === 'image' && (
                              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded border border-line bg-surface">
                                <img
                                  src={campaignMedia.url.startsWith('/uploads') ? `${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'}${campaignMedia.url}` : campaignMedia.url}
                                  alt={campaignMedia.filename}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            )}
                            {campaignMedia.type === 'document' && <FileText size={20} className="text-blue-600 shrink-0" />}
                            {campaignMedia.type === 'video' && <Film size={20} className="text-purple-600 shrink-0" />}
                            {campaignMedia.type === 'audio' && <Music size={20} className="text-emerald-600 shrink-0" />}
                            <div className="overflow-hidden">
                              <p className="truncate text-xs font-medium text-ink">{campaignMedia.filename}</p>
                              <p className="text-[10px] text-ink/50 capitalize">
                                {campaignMedia.type} • {(campaignMedia.size / 1024 / 1024).toFixed(2)} MB
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCampaignMedia(null)}
                            className="rounded p-1 text-ink/40 hover:bg-surface hover:text-red-600 transition-colors"
                            title="Hapus media"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-line bg-white py-3 px-4 hover:border-accent hover:bg-accent/5 transition-colors">
                          <input
                            type="file"
                            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.zip"
                            className="hidden"
                            onChange={handleMediaUpload}
                            disabled={uploadingMedia}
                          />
                          {uploadingMedia ? (
                            <div className="flex items-center gap-2 text-xs text-accent">
                              <Loader2 size={15} className="animate-spin" />
                              <span>Mengunggah file...</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-ink/60">
                              <Paperclip size={14} />
                              <span>Klik untuk melampirkan Gambar, Brosur PDF, Audio atau Video</span>
                            </div>
                          )}
                        </label>
                      )}

                      {mediaUploadError && (
                        <p className="text-[11px] text-red-600">{mediaUploadError}</p>
                      )}
                    </div>
                  </>
                )}

                {step === 3 && (
                  <>
                    {parsedRecipients.length === 0 ? (
                      <>
                        <div className="flex gap-2 mb-2 p-1 bg-surface border border-line rounded-lg">
                          <button
                            type="button"
                            onClick={() => setRecipientMode('csv')}
                            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${
                              recipientMode === 'csv'
                                ? 'bg-white text-accent shadow-xs'
                                : 'text-ink/60 hover:text-ink hover:bg-white/40'
                            }`}
                          >
                            Upload File CSV
                          </button>
                          <button
                            type="button"
                            onClick={() => setRecipientMode('manual')}
                            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${
                              recipientMode === 'manual'
                                ? 'bg-white text-accent shadow-xs'
                                : 'text-ink/60 hover:text-ink hover:bg-white/40'
                            }`}
                          >
                            Input Manual
                          </button>
                          <button
                            type="button"
                            onClick={() => setRecipientMode('contacts')}
                            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${
                              recipientMode === 'contacts'
                                ? 'bg-white text-accent shadow-xs'
                                : 'text-ink/60 hover:text-ink hover:bg-white/40'
                            }`}
                          >
                            Database Kontak / Tag
                          </button>
                        </div>

                        {recipientMode === 'csv' ? (
                          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-line p-4 bg-surface/30">
                            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                              <FileSpreadsheet size={15} className="text-accent" /> Upload via CSV File (Rekomendasi)
                            </h4>
                            <input
                              type="file"
                              accept=".csv"
                              onChange={handleCsvUpload}
                              className="text-xs text-ink/60 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-accent/10 file:text-accent hover:file:bg-accent/20 cursor-pointer"
                            />
                            <span className="text-[10px] text-ink/40">
                              Format CSV harus berupa: <b className="font-mono">nomor_telepon,nama</b> di setiap baris. Contoh: <code className="bg-surface border border-line px-1 rounded font-mono">+6281234567,John</code>
                            </span>
                          </div>
                        ) : recipientMode === 'manual' ? (
                          <div className="flex flex-col gap-2">
                            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                              <User size={15} className="text-accent" /> Input Kontak Manual
                            </h4>
                            <textarea
                              rows={4}
                              className="rounded-md border border-line p-3 text-sm outline-none focus:border-accent resize-none leading-relaxed placeholder:text-ink/30 bg-white"
                              placeholder={`+62812345678, Thomson\n+62899876543, John Doe`}
                              value={recipientInputText}
                              onChange={(e) => setRecipientInputText(e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={handleParseManualInput}
                              className="h-9 rounded-md bg-surface border border-line text-xs font-semibold text-ink/80 hover:bg-surface/90 transition-all shadow-xs"
                            >
                              Proses Kontak Manual
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-3 rounded-xl border border-line p-4 bg-surface/30">
                            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                              <Users size={15} className="text-accent" /> Tarik dari Segmen Database Kontak
                            </h4>
                            <p className="text-[11px] text-ink/60">
                              Ambil otomatis penerima dari database kontak tanpa perlu ekspor dan impor manual.
                            </p>

                            <div className="flex flex-col gap-2.5 mt-1">
                              <label className="flex flex-col gap-1 text-xs font-medium text-ink">
                                <span className="flex items-center gap-1.5">
                                  <Tag size={13} className="text-ink/40" /> Filter Berdasarkan Label / Tag:
                                </span>
                                <select
                                  value={contactSegmentTag}
                                  onChange={(e) => setContactSegmentTag(e.target.value)}
                                  className="h-9 rounded-md border border-line bg-white px-2.5 text-xs text-ink outline-none focus:border-accent"
                                >
                                  <option value="">Semua Kontak (Tanpa Filter Label)</option>
                                  {availableContactTags.map((tag) => (
                                    <option key={tag} value={tag}>
                                      Label: {tag}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-ink select-none mt-0.5">
                                <input
                                  type="checkbox"
                                  checked={contactFavoriteOnly}
                                  onChange={(e) => setContactFavoriteOnly(e.target.checked)}
                                  className="rounded border-line text-amber-500 focus:ring-amber-400 h-4 w-4"
                                />
                                <span className="flex items-center gap-1 text-ink/80">
                                  <Star size={13} className="fill-amber-400 text-amber-400" /> Hanya Kontak Terfavorit (Starred)
                                </span>
                              </label>
                            </div>

                            <button
                              type="button"
                              disabled={loadingContactsRecipients}
                              onClick={handleLoadFromContacts}
                              className="mt-2 flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-4 text-xs font-semibold text-white shadow-xs hover:bg-accent/90 disabled:opacity-50 transition-colors"
                            >
                              {loadingContactsRecipients ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Users size={13} />
                              )}
                              <span>{loadingContactsRecipients ? 'Memuat Kontak...' : 'Tarik Kontak ke Penerima'}</span>
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col gap-3 border border-line rounded-xl bg-surface/30 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 rounded-md bg-emerald-50 border border-emerald-250 p-2.5 text-xs text-emerald-800 leading-relaxed flex-1">
                            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                            <span className="font-semibold">Berhasil memuat {parsedRecipients.length} penerima. Siap untuk dikirim!</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setParsedRecipients([]);
                              setRecipientInputText('');
                            }}
                            className="h-10 px-3 rounded-md border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-105 transition-all shrink-0"
                          >
                            Reset Penerima
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line/60 pb-3 mt-1">
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-ink">
                              Daftar Penerima Terbaca
                            </h4>
                            <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[10px] font-bold text-accent">
                              {parsedRecipients.length} Kontak
                            </span>
                          </div>
                          
                          {/* Search bar */}
                          <input
                            type="text"
                            placeholder="Cari nama / nomor..."
                            className="h-8 w-full sm:w-48 rounded-md border border-line bg-white px-2.5 text-xs outline-none focus:border-accent transition-colors"
                            value={recipientSearchTerm}
                            onChange={(e) => setRecipientSearchTerm(e.target.value)}
                          />
                        </div>

                        <div className="max-h-[160px] overflow-y-auto border border-line rounded-md bg-white">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-surface/50 border-b border-line text-[10px] font-bold text-ink/50 uppercase tracking-wider">
                                <th className="py-2 px-3 w-8 text-center">#</th>
                                <th className="py-2 px-3">Nama</th>
                                <th className="py-2 px-3">Nomor Telepon</th>
                                <th className="py-2 px-3 w-12 text-center">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line text-xs">
                              {filteredRecipients.length === 0 ? (
                                <tr>
                                  <td colSpan={4} className="py-6 text-center text-ink/40">
                                    Penerima tidak ditemukan.
                                  </td>
                                </tr>
                              ) : (
                                filteredRecipients.map((r, i) => (
                                  <tr key={r.phone} className="hover:bg-surface/30 transition-colors group">
                                    <td className="py-2 px-3 text-center text-ink/40 font-mono text-[10px]">{i + 1}</td>
                                    <td className="py-2 px-3 font-medium text-ink truncate max-w-[120px]">
                                      {r.name || <span className="text-ink/30 italic">Tanpa Nama</span>}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-[11px] text-ink/80">{r.phone}</td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteRecipient(r.phone)}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-ink/40 hover:bg-red-50 hover:text-red-600 transition-colors"
                                        title="Hapus dari daftar"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Footer */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 sm:gap-0 border-t border-line pt-3 mt-2">
                <div>
                  {step > 1 && (
                    <button
                      type="button"
                      onClick={() => setStep(step - 1)}
                      className="h-10 rounded-md border border-line px-4 text-sm font-medium text-ink/75 hover:bg-surface"
                    >
                      Kembali
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="h-10 rounded-md border border-line px-4 text-sm font-medium text-ink/75 hover:bg-surface"
                  >
                    Batal
                  </button>

                  {step < 3 ? (
                    <button
                      type="button"
                      onClick={() => setStep(step + 1)}
                      className="h-10 rounded-md bg-accent px-5 text-sm font-medium text-white shadow-sm hover:bg-accent/90"
                    >
                      Lanjut
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={creating}
                      onClick={handleSubmitCampaign}
                      className="flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-medium text-white shadow-sm hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {creating ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : (
                        <span>Simpan & Blast</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Modal: Rejection Reason Dialog */}
        {rejectModalCampaignId !== null && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 px-4">
            <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl border border-line flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="font-semibold text-sm text-ink flex items-center gap-2">
                  <XCircle size={16} className="text-rose-600" />
                  Alasan Penolakan Kampanye
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setRejectModalCampaignId(null);
                    setRejectionReasonInput('');
                  }}
                  className="text-ink/40 hover:text-ink"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-xs text-ink/70">
                  Tuliskan catatan alasan penolakan agar tim Marketing dapat memperbaikinya:
                </p>
                <textarea
                  rows={3}
                  value={rejectionReasonInput}
                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                  placeholder="Contoh: Jadwal kirim bentrok dengan broadcast promo mingguan / teks pesan kurang persuasif..."
                  className="w-full rounded-md border border-line p-2.5 text-xs outline-none focus:border-rose-500 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => {
                    setRejectModalCampaignId(null);
                    setRejectionReasonInput('');
                  }}
                  className="h-8 rounded-md border border-line px-3 text-xs text-ink/70 hover:bg-surface"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!rejectionReasonInput.trim() || rejectingCampaign}
                  onClick={handleRejectConfirm}
                  className="flex h-8 items-center gap-1.5 rounded-md bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
                >
                  {rejectingCampaign ? <Loader2 size={12} className="animate-spin" /> : <XCircle size={12} />}
                  <span>Konfirmasi Tolak</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </RoleGate>
    </DashboardShell>
  );
}
