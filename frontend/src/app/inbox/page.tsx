'use client';

import {
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Loader2,
  MessageSquare,
  Send,
  UserCheck,
  UserX,
  Users,
  Zap,
  Sparkles,
  Bot,
  X,
  Copy,
  Check,
  Tag,
  AlertTriangle,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Download,
  Film,
  Music,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppSelector } from '@/store/hooks';
import {
  useGetConversationsQuery,
  useGetMessagesQuery,
  useSendMessageMutation,
  useAssignConversationMutation,
  useResolveConversationMutation,
  Conversation,
  Message,
} from '@/store/api/inboxApi';
import { useGetQuickRepliesQuery } from '@/store/api/quickReplyApi';
import { useGetUsersQuery } from '@/store/api/userApi';
import { useGetDevicesQuery } from '@/store/api/deviceApi';
import { useUploadMediaMutation } from '@/store/api/mediaApi';
import {
  useSummarizeChatMutation,
  useGetSmartRepliesMutation,
  ChatSummarizeResponse,
  SmartReplySuggestion,
} from '@/store/api/aiApi';
import { InboxSidebarItemSkeleton, ChatMessageListSkeleton } from '@/components/common/Skeleton';
import { getFriendlyErrorMessage } from '@/utils/friendlyError';

function RenderMessageContent({ msg }: { msg: Message }) {
  const mediaUrl = msg.media_url ? (
    msg.media_url.startsWith('http://') || msg.media_url.startsWith('https://')
      ? msg.media_url
      : `${(process.env.NEXT_PUBLIC_API_BASE_URL || '').replace(/\/$/, '')}${msg.media_url.startsWith('/') ? '' : '/'}${msg.media_url}`
  ) : null;

  return (
    <div className="flex flex-col gap-2">
      {msg.type === 'image' && mediaUrl && (
        <a href={mediaUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-black/10">
          <img src={mediaUrl} alt="Attachment" className="max-h-64 max-w-full rounded-md object-contain hover:opacity-95 transition-opacity" />
        </a>
      )}

      {msg.type === 'video' && mediaUrl && (
        <video controls src={mediaUrl} className="max-h-64 max-w-full rounded-md" />
      )}

      {msg.type === 'audio' && mediaUrl && (
        <audio controls src={mediaUrl} className="w-full max-w-xs my-1" />
      )}

      {msg.type === 'document' && mediaUrl && (
        <a
          href={mediaUrl}
          target="_blank"
          rel="noreferrer"
          download
          className="flex items-center gap-2.5 rounded-lg border border-line/40 bg-surface/50 p-2.5 hover:bg-surface transition-colors"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
            <FileText size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold truncate text-ink">
              {msg.media_url?.split('/').pop() || 'Dokumen'}
            </p>
            <span className="text-[10px] text-ink/50 uppercase">Unduh Dokumen</span>
          </div>
          <Download size={14} className="text-ink/40 shrink-0" />
        </a>
      )}

      {msg.body && msg.body !== '[Gambar]' && msg.body !== '[Dokumen]' && msg.body !== '[Pesan Suara]' && msg.body !== '[Video]' && (
        <div className="whitespace-pre-wrap leading-relaxed">{msg.body}</div>
      )}
    </div>
  );
}

export default function InboxPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const isAdmin = currentUser?.role === 'admin';
  const isSupervisor = currentUser?.role === 'supervisor';
  const canReassign = isAdmin || isSupervisor;
  const { lang, t: trans } = useTranslation();

  // API Queries & Mutations
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved'>('open');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('');
  const [deviceFilter, setDeviceFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const { data: conversationsData, isLoading: loadingConversations } = useGetConversationsQuery({
    status: statusFilter,
    assigned_to: assigneeFilter ? Number(assigneeFilter) : undefined,
    device_id: deviceFilter ? Number(deviceFilter) : undefined,
    search: search.trim() || undefined,
  }, {
    // Primary updates are pushed instantly via SSE stream.
    // Fallback polling relaxed from 3s to 25s to save 88% database queries in production.
    pollingInterval: 25000,
  });
  const { data: usersData } = useGetUsersQuery(undefined, { skip: !canReassign });
  const { data: devicesData } = useGetDevicesQuery();
  const { data: quickRepliesData } = useGetQuickRepliesQuery();

  const [sendMessage, { isLoading: sending }] = useSendMessageMutation();
  const [uploadMedia, { isLoading: uploadingMedia }] = useUploadMediaMutation();
  const [assignConversation, { isLoading: assigning }] = useAssignConversationMutation();
  const [resolveConversation, { isLoading: resolving }] = useResolveConversationMutation();
  const [summarizeChat, { isLoading: summarizing }] = useSummarizeChatMutation();
  const [getSmartReplies, { isLoading: loadingSmartReplies }] = useGetSmartRepliesMutation();

  // Component States
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [replyText, setReplyText] = useState('');
  const [attachedMedia, setAttachedMedia] = useState<{
    url: string;
    filename: string;
    type: 'image' | 'document' | 'audio' | 'video';
    size: number;
  } | null>(null);
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [showQuickReplyPopup, setShowQuickReplyPopup] = useState(false);
  const [quickReplyFilter, setQuickReplyFilter] = useState('');

  // AI Co-Pilot States
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [summaryData, setSummaryData] = useState<ChatSummarizeResponse | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [smartReplies, setSmartReplies] = useState<SmartReplySuggestion[]>([]);

  const conversations = conversationsData?.data ?? [];
  const operators = usersData?.data ?? [];
  const devices = devicesData?.data ?? [];
  const quickReplies = quickRepliesData?.data ?? [];

  // Query Messages for Selected Conversation
  const { data: messagesData, isLoading: loadingMessages } = useGetMessagesQuery(selectedConvId ?? 0, {
    skip: !selectedConvId,
    pollingInterval: 25000,
  });
  const messages = messagesData?.data ?? [];

  const selectedConv = useMemo(() => {
    return conversations.find((c) => c.id === selectedConvId);
  }, [conversations, selectedConvId]);

  // Filter Conversations based on local state (selectedConvId, etc.)
  // Status and search filtering is done via API query params
  const filteredConversations = useMemo(() => {
    return [...conversations].sort(
      (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
    );
  }, [conversations]);

  // Filter Quick Replies based on search term in composer
  const filteredQuickReplies = useMemo(() => {
    return quickReplies.filter(
      (qr) =>
        qr.shortcut.toLowerCase().includes(quickReplyFilter.toLowerCase()) ||
        qr.message.toLowerCase().includes(quickReplyFilter.toLowerCase())
    );
  }, [quickReplies, quickReplyFilter]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await uploadMedia(formData).unwrap();
      if (res?.data) {
        setAttachedMedia({
          url: res.data.url,
          filename: res.data.filename,
          type: res.data.type,
          size: res.data.size,
        });
      }
    } catch (err) {
      alert(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal mengunggah file media' : 'Failed to upload media file', lang));
    } finally {
      e.target.value = '';
    }
  }

  async function handleSendMessage(event: FormEvent) {
    event.preventDefault();
    if (!selectedConvId || (!replyText.trim() && !attachedMedia) || sending || uploadingMedia) return;

    try {
      await sendMessage({
        conversationId: selectedConvId,
        body: replyText.trim(),
        type: attachedMedia ? attachedMedia.type : 'text',
        media_url: attachedMedia ? attachedMedia.url : undefined,
        is_internal_note: isInternalNote,
      }).unwrap();
      setReplyText('');
      setAttachedMedia(null);
      setIsInternalNote(false);
      setShowQuickReplyPopup(false);
    } catch (err) {
      alert(getFriendlyErrorMessage(err, lang === 'id' ? 'Pesan belum terkirim. Pastikan perangkat WhatsApp Anda aktif.' : 'Failed to send message. Please ensure your device is active.', lang));
    }
  }

  function handleKeyPress(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSendMessage(event);
    }
  }

  function handleComposerChange(value: string) {
    setReplyText(value);
    if (value.startsWith('/')) {
      setQuickReplyFilter(value.substring(1));
      setShowQuickReplyPopup(true);
    } else {
      setShowQuickReplyPopup(false);
    }
  }

  function handleSelectQuickReply(messageContent: string) {
    setReplyText(messageContent);
    setShowQuickReplyPopup(false);
  }

  async function handleAssign(userId: number | undefined) {
    if (!selectedConvId) return;
    try {
      await assignConversation({ conversationId: selectedConvId, userId }).unwrap();
    } catch (err) {
      alert(getFriendlyErrorMessage(err, lang === 'id' ? 'Tidak dapat mengalihkan percakapan. Silakan muat ulang halaman.' : 'Failed to assign agent.', lang));
    }
  }

  function handleSelectConversation(convId: number) {
    setSelectedConvId(convId);
    setSmartReplies([]);
    setSummaryData(null);
    // On mobile, switch to chat view when selecting a conversation
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileView('chat');
    }
  }

  // AI Co-Pilot Handlers
  async function handleSummarizeChat() {
    if (!selectedConvId) return;
    try {
      const res = await summarizeChat({
        conversationId: selectedConvId,
        language: lang === 'id' ? 'id' : 'en',
      }).unwrap();
      setSummaryData(res.data);
      setShowSummaryModal(true);
    } catch (err) {
      alert(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal menghasilkan ringkasan chat AI.' : 'Failed to generate AI chat summary.', lang));
    }
  }

  async function handleFetchSmartReplies() {
    if (!selectedConvId) return;
    try {
      const res = await getSmartReplies({
        conversationId: selectedConvId,
        language: lang === 'id' ? 'id' : 'en',
      }).unwrap();
      setSmartReplies(res.data.suggestions);
    } catch (err) {
      alert(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal mengambil rekomendasi balasan AI.' : 'Failed to fetch AI smart replies.', lang));
    }
  }

  function handleSelectSmartReply(text: string) {
    setReplyText(text);
  }

  function handleCopySummaryToNote() {
    if (!summaryData) return;
    const actions = (summaryData.action_points || []).map((a, i) => `${i + 1}. ${a}`).join('\n');
    const note = `[Ringkasan AI Co-Pilot]\nKeluhan: ${summaryData.customer_intent}\nRingkasan: ${summaryData.context_summary}\nTindakan CS:\n${actions}`;
    setReplyText(note);
    setIsInternalNote(true);
    setSummaryCopied(true);
    setTimeout(() => {
      setShowSummaryModal(false);
      setSummaryCopied(false);
    }, 800);
  }

  function handleBackToList() {
    setMobileView('list');
  }

  async function handleResolve() {
    if (!selectedConvId) return;
    try {
      await resolveConversation(selectedConvId).unwrap();
    } catch (err) {
      alert(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal menyelesaikan percakapan. Silakan coba kembali.' : 'Failed to resolve conversation.', lang));
    }
  }

  function formatTime(timestamp: string) {
    const d = new Date(timestamp);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'supervisor', 'cs']}>
        <div className="flex flex-col gap-6 h-[calc(100vh-140px)]">
          <PageHeader
            eyebrow={lang === 'id' ? 'Operasional' : 'Operations'}
            title="Shared Inbox"
            description={trans('inboxDesc')}
          />

        <div className="flex flex-1 overflow-hidden rounded-md border border-line bg-white shadow-sm">
          {/* Column 1: Conversations List (Width: 320px) - Hidden on mobile, visible on lg+ */}
          <div className="hidden lg:flex w-[320px] flex-col border-r border-line bg-surface/20">
            {/* Search and Tabs */}
            <div className="flex flex-col gap-3 p-4 border-b border-line bg-white">
              <input
                type="text"
                placeholder={lang === 'id' ? 'Cari chat...' : 'Search chats...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-md border border-line px-3 text-xs outline-none focus:border-accent"
              />

              {/* Filter Bar - Responsive */}
              <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'open' | 'resolved')}
                  className="h-8 min-w-[80px] rounded-md border border-line bg-white px-2 text-xs flex-1 sm:flex-initial"
                >
                  <option value="open">{lang === 'id' ? 'Aktif' : 'Active'}</option>
                  <option value="resolved">{lang === 'id' ? 'Selesai' : 'Resolved'}</option>
                </select>

                {/* Assignee Filter */}
                <select
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                  className="h-8 min-w-[100px] rounded-md border border-line bg-white px-2 text-xs flex-1 sm:flex-initial"
                >
                  <option value="">{lang === 'id' ? 'Semua Agen' : 'All Agents'}</option>
                  {(operators).filter(u => u.role === 'cs').map(u => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>

                {/* Device Filter */}
                <select
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value)}
                  className="h-8 min-w-[100px] rounded-md border border-line bg-white px-2 text-xs flex-1 sm:flex-initial"
                >
                  <option value="">{lang === 'id' ? 'Semua Device' : 'All Devices'}</option>
                  {(devices).map(d => (
                    <option key={d.ID} value={d.ID}>{d.name}</option>
                  ))}
                </select>

                {/* Reset Button */}
                {(assigneeFilter || deviceFilter) && (
                  <button
                    type="button"
                    onClick={() => { setAssigneeFilter(''); setDeviceFilter(''); }}
                    className="h-8 rounded-md border border-red-200 px-2 text-xs text-red-600 hover:bg-red-50"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex gap-1 rounded-md bg-surface p-1">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('open');
                    setSelectedConvId(null);
                  }}
                  className={`flex-1 rounded py-1.5 text-center text-xs font-semibold ${
                    statusFilter === 'open' ? 'bg-white text-accent shadow-xs' : 'text-ink/65 hover:text-ink'
                  }`}
                >
                  {lang === 'id' ? 'Aktif (Open)' : 'Active (Open)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('resolved');
                    setSelectedConvId(null);
                  }}
                  className={`flex-1 rounded py-1.5 text-center text-xs font-semibold ${
                    statusFilter === 'resolved' ? 'bg-white text-accent shadow-xs' : 'text-ink/65 hover:text-ink'
                  }`}
                >
                  {lang === 'id' ? 'Selesai (Resolved)' : 'Resolved'}
                </button>
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-line">
              {loadingConversations ? (
                <div className="flex flex-col">
                  <InboxSidebarItemSkeleton />
                  <InboxSidebarItemSkeleton />
                  <InboxSidebarItemSkeleton />
                </div>
              ) : null}
              {!loadingConversations && filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-ink/50">{lang === 'id' ? 'Tidak ada percakapan.' : 'No conversations.'}</div>
              ) : null}

              {filteredConversations.map((conv, index) => {
                const isSelected = conv.id === selectedConvId;
                return (
                  <div
                    key={`${conv.id}-${index}`}
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`flex cursor-pointer flex-col gap-1.5 p-4 transition-all hover:bg-surface/60 ${
                      isSelected ? 'bg-accent/5 border-l-4 border-accent pl-3' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-xs text-ink truncate max-w-[140px]">
                        {conv.customer_name || conv.phone_number}
                      </h3>
                      <span className="text-[10px] text-ink/40 shrink-0">
                        {formatTime(conv.last_message_at)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-ink/55 truncate max-w-[170px]">
                        {conv.phone_number}
                      </p>
                      {conv.unread_count > 0 ? (
                        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold text-white">
                          {conv.unread_count}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5 mt-1">
                      <Users size={12} className="text-ink/40" />
                      <span className="text-[10px] text-ink/50 truncate max-w-[180px]">
                        {conv.assigned_user?.name 
                          ? `${lang === 'id' ? 'Ditugaskan' : 'Assigned'}: ${conv.assigned_user.name}` 
                          : (lang === 'id' ? 'Belum didelegasikan' : 'Unassigned')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 2: Chat Area - Responsive */}
          <div className="flex flex-1 flex-col overflow-hidden bg-white lg:flex">
            {/* Mobile List View */}
            {mobileView === 'list' && (
              <div className="flex flex-col h-full lg:hidden">
                {/* Mobile Header */}
                <div className="flex items-center justify-between border-b border-line px-4 py-3 bg-white">
                  <h2 className="text-sm font-semibold text-ink">
                    {lang === 'id' ? 'Percakapan' : 'Conversations'}
                  </h2>
                  <span className="text-xs text-ink/50">{filteredConversations.length} {lang === 'id' ? 'chat' : 'chats'}</span>
                </div>

                {/* Mobile Search */}
                <div className="p-4 pb-0">
                  <input
                    type="text"
                    placeholder={lang === 'id' ? 'Cari chat...' : 'Search chats...'}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-9 w-full rounded-md border border-line px-3 text-xs outline-none focus:border-accent"
                  />
                </div>

                {/* Mobile Filters */}
                <div className="flex flex-col gap-2 p-4">
                  <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'open' | 'resolved')}
                      className="h-8 rounded-md border border-line bg-white px-2 text-xs flex-1"
                    >
                      <option value="open">{lang === 'id' ? 'Aktif' : 'Active'}</option>
                      <option value="resolved">{lang === 'id' ? 'Selesai' : 'Resolved'}</option>
                    </select>
                    <select
                      value={assigneeFilter}
                      onChange={(e) => setAssigneeFilter(e.target.value)}
                      className="h-8 rounded-md border border-line bg-white px-2 text-xs flex-1"
                    >
                      <option value="">{lang === 'id' ? 'Semua Agen' : 'All Agents'}</option>
                      {operators.filter(u => u.role === 'cs').map(u => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                    <select
                      value={deviceFilter}
                      onChange={(e) => setDeviceFilter(e.target.value)}
                      className="h-8 rounded-md border border-line bg-white px-2 text-xs flex-1"
                    >
                      <option value="">{lang === 'id' ? 'Semua Device' : 'All Devices'}</option>
                      {devices.map(d => (
                        <option key={d.ID} value={d.ID}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  {(assigneeFilter || deviceFilter) && (
                    <button
                      type="button"
                      onClick={() => { setAssigneeFilter(''); setDeviceFilter(''); }}
                      className="h-8 w-full rounded-md border border-red-200 px-2 text-xs text-red-600 hover:bg-red-50 sm:w-auto sm:shrink-0"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>

                {/* Mobile Tabs */}
                <div className="flex gap-1 mx-4 rounded-md bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('open'); setSelectedConvId(null); }}
                    className={`flex-1 rounded py-1.5 text-center text-xs font-semibold ${
                      statusFilter === 'open' ? 'bg-white text-accent shadow-xs' : 'text-ink/65 hover:text-ink'
                    }`}
                  >
                    {lang === 'id' ? 'Aktif' : 'Active'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('resolved'); setSelectedConvId(null); }}
                    className={`flex-1 rounded py-1.5 text-center text-xs font-semibold ${
                      statusFilter === 'resolved' ? 'bg-white text-accent shadow-xs' : 'text-ink/65 hover:text-ink'
                    }`}
                  >
                    {lang === 'id' ? 'Selesai' : 'Resolved'}
                  </button>
                </div>

                {/* Mobile List */}
                <div className="flex-1 overflow-y-auto divide-y divide-line mt-2">
                  {loadingConversations ? (
                    <div className="flex flex-col">
                      <InboxSidebarItemSkeleton />
                      <InboxSidebarItemSkeleton />
                      <InboxSidebarItemSkeleton />
                    </div>
                  ) : null}
                  {!loadingConversations && filteredConversations.length === 0 ? (
                    <div className="p-8 text-center text-xs text-ink/50">{lang === 'id' ? 'Tidak ada percakapan.' : 'No conversations.'}</div>
                  ) : null}
                  {filteredConversations.map((conv, index) => {
                    const isSelected = conv.id === selectedConvId;
                    return (
                      <div
                        key={`mobile-${conv.id}-${index}`}
                        onClick={() => handleSelectConversation(conv.id)}
                        className={`flex cursor-pointer flex-col gap-1.5 p-4 transition-all hover:bg-surface/60 ${
                          isSelected ? 'bg-accent/5 border-l-4 border-accent pl-3' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-sm text-ink truncate">
                            {conv.customer_name || conv.phone_number}
                          </h3>
                          <span className="text-[10px] text-ink/40 shrink-0">
                            {formatTime(conv.last_message_at)}
                          </span>
                        </div>
                        <p className="text-xs text-ink/55 truncate">{conv.phone_number}</p>
                        {conv.unread_count > 0 ? (
                          <span className="self-start flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-bold text-white">
                            {conv.unread_count}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mobile Chat View */}
            {mobileView === 'chat' && selectedConv && (
              <div className="flex flex-col h-full">
                {/* Chat Header with Back Button */}
                <div className="flex items-center gap-3 border-b border-line px-4 py-3 bg-white">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    className="flex items-center justify-center h-8 w-8 rounded-md border border-line hover:bg-surface shrink-0"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 18l-6-6 6-6" />
                    </svg>
                  </button>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-sm font-semibold text-ink truncate">
                      {selectedConv.customer_name || selectedConv.phone_number}
                    </h2>
                    <p className="text-xs text-ink/50">{selectedConv.phone_number}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={summarizing}
                      onClick={handleSummarizeChat}
                      className="flex h-8 items-center gap-1 rounded-md border border-purple-200 bg-purple-50/70 px-2 text-xs font-medium text-purple-700 hover:bg-purple-100 disabled:opacity-50"
                      title={lang === 'id' ? 'Ringkas AI' : 'AI Summary'}
                    >
                      {summarizing ? <Loader2 size={12} className="animate-spin text-purple-600" /> : <Sparkles size={12} className="text-purple-600" />}
                      <span className="hidden sm:inline">{lang === 'id' ? 'Ringkas AI' : 'AI Summary'}</span>
                    </button>
                    {selectedConv.status === 'open' ? (
                      <button
                        type="button"
                        disabled={resolving}
                        onClick={handleResolve}
                        className="flex h-8 items-center gap-1 rounded-md border border-green-200 px-2 text-xs text-green-700 hover:bg-green-50 disabled:opacity-50"
                        title={lang === 'id' ? 'Selesaikan' : 'Resolve'}
                      >
                        {resolving ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Messages Bubbles */}
                <div className="flex-1 overflow-y-auto bg-surface/10 p-4 flex flex-col gap-4">
                  {loadingMessages ? (
                    <ChatMessageListSkeleton />
                  ) : null}
                  {messages.map((msg) => {
                    const isInbound = msg.direction === 'inbound';
                    const isNote = msg.is_internal_note;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[80%] ${isNote ? 'self-end' : isInbound ? 'self-start' : 'self-end'}`}
                      >
                        <div
                          className={`rounded-lg p-3 text-sm shadow-xs ${
                            isNote
                              ? 'bg-amber-100 text-amber-900 border border-amber-200 rounded-tr-none'
                              : isInbound
                              ? 'bg-white text-ink border border-line rounded-tl-none'
                              : 'bg-accent text-white rounded-tr-none'
                          }`}
                        >
                          <RenderMessageContent msg={msg} />

                          <div
                            className={`mt-1 flex items-center justify-between gap-3 text-[10px] ${
                              isNote ? 'text-amber-800/80' : isInbound ? 'text-ink/40' : 'text-white/70'
                            }`}
                          >
                            <span>
                              {isNote
                                ? `${msg.sender_name || (lang === 'id' ? 'Agen' : 'Agent')} [${lang === 'id' ? 'Catatan' : 'Note'}]`
                                : msg.sender_name || (isInbound ? (lang === 'id' ? 'Pelanggan' : 'Customer') : (lang === 'id' ? 'Sistem' : 'System'))}
                            </span>
                            <span>{formatTime(msg.created_at)}</span>
                          </div>
                        </div>
                        {msg.response_time && msg.response_time > 0 ? (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-accent self-end">
                            <Zap size={10} />
                            <span>{lang === 'id' ? 'Respon' : 'Response'}: {msg.response_time}s</span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {/* Chat Composer - Mobile */}
                {selectedConv.status === 'open' ? (
                  <div className="border-t border-line p-3 bg-white relative">
                    {showQuickReplyPopup && filteredQuickReplies.length > 0 ? (
                      <div className="absolute bottom-full left-2 right-2 mb-2 max-h-48 overflow-y-auto rounded-md border border-line bg-white shadow-lg z-10 divide-y divide-line">
                        <div className="bg-surface/50 px-3 py-1 text-[10px] font-semibold text-ink/45">
                          {lang === 'id' ? 'BALASAN CEPAT' : 'QUICK REPLIES'}
                        </div>
                        {filteredQuickReplies.map((qr) => (
                          <div
                            key={qr.id}
                            onClick={() => handleSelectQuickReply(qr.message)}
                            className="cursor-pointer px-3 py-2 text-xs hover:bg-accent/5"
                          >
                            <span className="font-semibold text-accent">/{qr.shortcut}</span>
                            <span className="text-ink/60 block truncate">{qr.message}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {/* AI Smart Replies Suggestions Bar */}
                    <div className="mb-2 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                      <button
                        type="button"
                        disabled={loadingSmartReplies}
                        onClick={handleFetchSmartReplies}
                        className="shrink-0 flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50/80 px-2.5 py-1 text-[11px] font-medium text-purple-700 hover:bg-purple-100 disabled:opacity-50 transition-colors shadow-2xs"
                        title={lang === 'id' ? 'Minta saran balasan AI Co-Pilot' : 'Ask AI Co-Pilot for smart replies'}
                      >
                        {loadingSmartReplies ? (
                          <Loader2 size={12} className="animate-spin text-purple-600" />
                        ) : (
                          <Bot size={12} className="text-purple-600" />
                        )}
                        <span>{lang === 'id' ? 'Saran Balasan AI' : 'AI Smart Replies'}</span>
                      </button>

                      {smartReplies.map((reply, idx) => (
                        <div
                          key={`mobile-reply-${idx}`}
                          onClick={() => handleSelectSmartReply(reply.text)}
                          className="shrink-0 max-w-[220px] flex items-center gap-1.5 cursor-pointer rounded-full border border-line bg-surface/50 px-2.5 py-1 text-[11px] text-ink/80 hover:bg-accent/10 hover:border-accent hover:text-accent transition-colors truncate"
                          title={reply.text}
                        >
                          <span className="font-semibold text-accent text-[9px] uppercase tracking-wider shrink-0">
                            {reply.label}
                          </span>
                          <span className="truncate">{reply.text}</span>
                        </div>
                      ))}

                      {smartReplies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSmartReplies([])}
                          className="shrink-0 h-5 w-5 rounded-full flex items-center justify-center text-ink/40 hover:text-ink hover:bg-surface"
                          title={lang === 'id' ? 'Tutup saran' : 'Dismiss'}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    {attachedMedia && (
                      <div className="mb-2 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/5 p-2 text-xs">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-accent/20 text-accent">
                          {attachedMedia.type === 'image' ? <ImageIcon size={14} /> : <FileText size={14} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="truncate font-medium text-ink">{attachedMedia.filename}</p>
                          <span className="text-[10px] text-ink/50">{(attachedMedia.size / 1024).toFixed(1)} KB</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachedMedia(null)}
                          className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-surface text-ink/50 hover:text-red-500"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleSendMessage} className="flex gap-2 items-end">
                      <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line text-ink/60 hover:bg-surface hover:text-accent transition-colors" title={lang === 'id' ? 'Lampirkan file' : 'Attach file'}>
                        <input
                          type="file"
                          className="hidden"
                          onChange={handleFileUpload}
                          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,audio/*,video/*"
                        />
                        {uploadingMedia ? <Loader2 size={16} className="animate-spin text-accent" /> : <Paperclip size={16} />}
                      </label>
                      <div className="flex-1 flex flex-col gap-1">
                        <div className="flex items-center gap-2 px-1">
                          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold select-none">
                            <input
                              type="checkbox"
                              checked={isInternalNote}
                              onChange={(e) => setIsInternalNote(e.target.checked)}
                              className="rounded border-line text-amber-600 focus:ring-amber-500 h-3.5 w-3.5 animate-none"
                            />
                            <span className={isInternalNote ? 'text-amber-700' : 'text-ink/60'}>
                              {lang === 'id' ? 'Catatan' : 'Note'}
                            </span>
                          </label>
                        </div>
                        <textarea
                          rows={2}
                          value={replyText}
                          onChange={(e) => handleComposerChange(e.target.value)}
                          onKeyDown={handleKeyPress}
                          placeholder={isInternalNote
                            ? (lang === 'id' ? 'Tulis catatan...' : 'Write note...')
                            : (lang === 'id' ? 'Balas... (ketik /)' : 'Reply... (type /)')}
                          className={`w-full rounded-md border p-2 text-sm outline-none resize-none leading-relaxed ${
                            isInternalNote
                              ? 'border-amber-300 bg-amber-50/20 focus:border-amber-500'
                              : 'border-line focus:border-accent focus:ring-1 focus:ring-accent'
                          }`}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={sending || (!replyText.trim() && !attachedMedia) || uploadingMedia}
                        className={`h-10 w-10 shrink-0 flex items-center justify-center rounded-md text-white shadow-sm disabled:opacity-60 transition-colors ${
                          isInternalNote ? 'bg-amber-600' : 'bg-accent'
                        }`}
                      >
                        {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="border-t border-line bg-surface/30 p-4 text-center text-xs text-ink/50">
                    {lang === 'id' ? 'Percakapan telah diselesaikan.' : 'Conversation resolved.'}
                  </div>
                )}
              </div>
            )}

            {/* Desktop Chat View */}
            <div className="hidden lg:flex flex-col h-full overflow-hidden">
              {selectedConv ? (
                <div className="flex flex-col h-full overflow-hidden">
                  {/* Chat Header */}
                  <div className="flex items-center justify-between border-b border-line px-5 py-3.5 bg-white">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        {selectedConv.customer_name || selectedConv.phone_number}
                      </h2>
                      <p className="text-xs text-ink/50 mt-0.5">{selectedConv.phone_number}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* CS Assignment & Supervisor Reassign */}
                      {canReassign ? (
                        <div className="flex items-center gap-1.5">
                          {isSupervisor && (
                            <span className="hidden sm:inline-block rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700 border border-purple-200">
                              Supervisor Reassign
                            </span>
                          )}
                          <select
                            onChange={(e) => handleAssign(e.target.value ? Number(e.target.value) : undefined)}
                            value={selectedConv.assigned_to ?? ''}
                            className="h-8 rounded-md border border-line bg-white px-2.5 text-xs text-ink/80 outline-none focus:border-accent"
                          >
                            <option value="">{lang === 'id' ? 'Pilih delegasi agen...' : 'Select CS agent...'}</option>
                            {operators.map((op) => (
                              <option key={op.id} value={op.id}>
                                {op.name} ({op.role}{op.presence_status ? ` - ${op.presence_status}` : ''})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          {selectedConv.assigned_to === currentUser?.id ? (
                            <button
                              type="button"
                              disabled={assigning}
                              onClick={() => handleAssign(undefined)}
                              className="flex h-8 items-center gap-1.5 rounded-md border border-red-200 px-3 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                            >
                              {assigning ? <Loader2 size={13} className="animate-spin" /> : <UserX size={13} />} {lang === 'id' ? 'Lepas Delegasi' : 'Release Assignment'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={assigning}
                              onClick={() => handleAssign(currentUser?.id)}
                              className="flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
                            >
                              {assigning ? <Loader2 size={13} className="animate-spin" /> : <UserCheck size={13} />} {lang === 'id' ? 'Ambil Alih Chat' : 'Assign to Me'}
                            </button>
                          )}
                        </div>
                      )}

                      {/* AI Summarize Button */}
                      <button
                        type="button"
                        disabled={summarizing}
                        onClick={handleSummarizeChat}
                        className="flex h-8 items-center gap-1.5 rounded-md border border-purple-200 bg-purple-50/70 px-3 text-xs font-medium text-purple-700 hover:bg-purple-100 hover:border-purple-300 disabled:opacity-50 transition-colors shadow-xs"
                        title={lang === 'id' ? 'Ringkas percakapan ini menggunakan AI Co-Pilot' : 'Summarize this conversation using AI Co-Pilot'}
                      >
                        {summarizing ? <Loader2 size={13} className="animate-spin text-purple-600" /> : <Sparkles size={13} className="text-purple-600" />}
                        <span>{lang === 'id' ? 'Ringkas AI' : 'AI Summary'}</span>
                      </button>

                      {selectedConv.status === 'open' ? (
                        <button
                          type="button"
                          disabled={resolving}
                          onClick={handleResolve}
                          className="flex h-8 items-center gap-1.5 rounded-md border border-green-200 px-3 text-xs text-green-700 hover:bg-green-50 disabled:opacity-50 transition-colors"
                        >
                          {resolving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} {lang === 'id' ? 'Selesaikan' : 'Resolve'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Messages Bubbles */}
                  <div className="flex-1 overflow-y-auto bg-surface/10 p-5 flex flex-col gap-4">
                    {loadingMessages ? (
                      <ChatMessageListSkeleton />
                    ) : null}

                    {messages.map((msg) => {
                      const isInbound = msg.direction === 'inbound';
                      const isNote = msg.is_internal_note;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col max-w-[70%] ${isNote ? 'self-end' : isInbound ? 'self-start' : 'self-end'}`}
                        >
                          {/* Bubble */}
                          <div
                            className={`rounded-lg p-3 text-sm shadow-xs ${
                              isNote
                                ? 'bg-amber-100 text-amber-900 border border-amber-200 rounded-tr-none'
                                : isInbound
                                ? 'bg-white text-ink border border-line rounded-tl-none'
                                : 'bg-accent text-white rounded-tr-none'
                            }`}
                          >
                            <RenderMessageContent msg={msg} />

                            <div
                              className={`mt-1 flex items-center justify-between gap-3 text-[10px] ${
                                isNote ? 'text-amber-800/80' : isInbound ? 'text-ink/40' : 'text-white/70'
                              }`}
                            >
                              <span>
                                {isNote
                                  ? `${msg.sender_name || (lang === 'id' ? 'Agen' : 'Agent')} [${lang === 'id' ? 'Catatan' : 'Note'}]`
                                  : msg.sender_name || (isInbound ? (lang === 'id' ? 'Pelanggan' : 'Customer') : (lang === 'id' ? 'Sistem' : 'System'))}
                              </span>
                              <span>{formatTime(msg.created_at)}</span>
                            </div>
                          </div>

                          {/* SLA Latency Badge */}
                          {msg.response_time && msg.response_time > 0 ? (
                            <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-accent self-end">
                              <Zap size={10} />
                              <span>{lang === 'id' ? 'Respon' : 'Response'}: {msg.response_time} {lang === 'id' ? 'detik' : 'seconds'}</span>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* Chat Composer */}
                  {selectedConv.status === 'open' ? (
                    <div className="border-t border-line p-4 bg-white relative">
                      {/* Autocomplete Quick Reply Popup */}
                      {showQuickReplyPopup && filteredQuickReplies.length > 0 ? (
                        <div className="absolute bottom-full left-4 right-4 mb-2 max-h-40 overflow-y-auto rounded-md border border-line bg-white shadow-lg z-10 divide-y divide-line">
                          <div className="bg-surface/50 px-3 py-1 text-[10px] font-semibold text-ink/45">
                            {lang === 'id' ? 'BALASAN CEPAT (KETIKAN SHORTCUT KATA KUNCI)' : 'QUICK REPLIES (TYPE KEYWORD SHORTCUT)'}
                          </div>
                          {filteredQuickReplies.map((qr) => (
                            <div
                              key={qr.id}
                              onClick={() => handleSelectQuickReply(qr.message)}
                              className="cursor-pointer px-3 py-2 text-xs hover:bg-accent/5 flex items-center justify-between gap-4"
                            >
                              <span className="font-semibold text-accent">/{qr.shortcut}</span>
                              <span className="text-ink/60 truncate max-w-[280px]">{qr.message}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {/* AI Smart Replies Suggestions Bar */}
                      <div className="mb-2.5 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                        <button
                          type="button"
                          disabled={loadingSmartReplies}
                          onClick={handleFetchSmartReplies}
                          className="shrink-0 flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50/80 px-2.5 py-1 text-xs font-medium text-purple-700 hover:bg-purple-100 disabled:opacity-50 transition-colors shadow-2xs"
                          title={lang === 'id' ? 'Minta rekomendasi balasan cepat dari AI Co-Pilot' : 'Ask AI Co-Pilot for smart reply suggestions'}
                        >
                          {loadingSmartReplies ? (
                            <Loader2 size={12} className="animate-spin text-purple-600" />
                          ) : (
                            <Bot size={12} className="text-purple-600" />
                          )}
                          <span>{lang === 'id' ? 'Saran Balasan AI' : 'AI Smart Replies'}</span>
                        </button>

                        {smartReplies.map((reply, idx) => (
                          <div
                            key={`desktop-reply-${idx}`}
                            onClick={() => handleSelectSmartReply(reply.text)}
                            className="shrink-0 max-w-[320px] flex items-center gap-2 cursor-pointer rounded-full border border-line bg-surface/50 px-3 py-1 text-xs text-ink/80 hover:bg-accent/10 hover:border-accent hover:text-accent transition-colors truncate"
                            title={reply.text}
                          >
                            <span className="font-semibold text-accent text-[10px] uppercase tracking-wider shrink-0 bg-accent/10 px-1.5 py-0.5 rounded">
                              {reply.label}
                            </span>
                            <span className="truncate">{reply.text}</span>
                          </div>
                        ))}

                        {smartReplies.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSmartReplies([])}
                            className="shrink-0 h-5 w-5 rounded-full flex items-center justify-center text-ink/40 hover:text-ink hover:bg-surface"
                            title={lang === 'id' ? 'Tutup saran' : 'Dismiss'}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      {attachedMedia && (
                        <div className="mb-2.5 flex items-center gap-2.5 rounded-lg border border-accent/30 bg-accent/5 p-2 text-xs">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent/20 text-accent">
                            {attachedMedia.type === 'image' ? <ImageIcon size={16} /> : <FileText size={16} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="truncate font-medium text-ink">{attachedMedia.filename}</p>
                            <span className="text-[10px] text-ink/50">{(attachedMedia.size / 1024).toFixed(1)} KB</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAttachedMedia(null)}
                            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-surface text-ink/50 hover:text-red-500"
                            title={lang === 'id' ? 'Hapus lampiran' : 'Remove attachment'}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}

                      <form onSubmit={handleSendMessage} className="flex gap-2 items-end">
                        <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line text-ink/60 hover:bg-surface hover:text-accent transition-colors" title={lang === 'id' ? 'Lampirkan file' : 'Attach file'}>
                          <input
                            type="file"
                            className="hidden"
                            onChange={handleFileUpload}
                            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,audio/*,video/*"
                          />
                          {uploadingMedia ? <Loader2 size={16} className="animate-spin text-accent" /> : <Paperclip size={16} />}
                        </label>
                        <div className="flex-1 flex flex-col gap-1.5">
                          {/* Internal Note Toggle */}
                          <div className="flex items-center gap-2 px-1">
                            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold select-none">
                              <input
                                type="checkbox"
                                checked={isInternalNote}
                                onChange={(e) => setIsInternalNote(e.target.checked)}
                                className="rounded border-line text-amber-600 focus:ring-amber-500 h-3.5 w-3.5 animate-none"
                              />
                              <span className={isInternalNote ? 'text-amber-700' : 'text-ink/60'}>
                                {lang === 'id' ? 'Catatan Internal (Hanya Agen)' : 'Internal Note (CS Only)'}
                              </span>
                            </label>
                          </div>
                          <textarea
                            rows={2}
                            value={replyText}
                            onChange={(e) => handleComposerChange(e.target.value)}
                            onKeyDown={handleKeyPress}
                            placeholder={
                              isInternalNote
                                ? (lang === 'id' ? 'Tulis catatan internal yang tidak akan dikirim ke WhatsApp...' : 'Write an internal note that will not be sent to WhatsApp...')
                                : (lang === 'id' ? 'Tulis balasan Anda... (Ketik / untuk memuat balasan cepat)' : 'Type your reply... (Type / to load quick replies)')
                            }
                            className={`w-full rounded-md border p-2 text-sm outline-none resize-none max-h-24 leading-relaxed transition-all duration-200 ${
                              isInternalNote
                                ? 'border-amber-300 bg-amber-50/20 focus:border-amber-500 focus:ring-1 focus:ring-amber-500'
                                : 'border-line focus:border-accent focus:ring-1 focus:ring-accent'
                            }`}
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={sending || (!replyText.trim() && !attachedMedia) || uploadingMedia}
                          className={`h-10 w-10 shrink-0 flex items-center justify-center rounded-md text-white shadow-sm disabled:opacity-60 transition-colors duration-200 ${
                            isInternalNote
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-accent hover:bg-accent/90'
                          }`}
                        >
                          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="border-t border-line bg-surface/30 p-4 text-center text-xs text-ink/50">
                      {lang === 'id' ? 'Percakapan ini telah diselesaikan. Agen tidak dapat membalas pesan.' : 'This conversation has been resolved. Agent cannot reply.'}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full min-h-72 p-6 text-center text-sm text-ink/50">
                  <MessageSquare size={32} className="text-ink/30 mb-2" />
                  <span>{lang === 'id' ? 'Pilih percakapan di kolom kiri untuk mulai membalas pesan.' : 'Select a conversation on the left to start messaging.'}</span>
                </div>
              )}
            </div>
          </div>

          {/* Column 3: Customer Details Profile (Width: 260px) - Hidden on mobile */}
          <div className="hidden lg:block w-[260px] border-l border-line bg-white p-5 overflow-y-auto">
            {selectedConv ? (
              <div className="flex flex-col gap-5">
                <div>
                  <h3 className="text-xs font-semibold text-ink/45 uppercase tracking-wider">
                    {lang === 'id' ? 'PROFIL PELANGGAN' : 'CUSTOMER PROFILE'}
                  </h3>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/15 text-accent font-bold text-sm">
                      {(selectedConv.customer_name || 'P').charAt(0)}
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-ink leading-tight">
                        {selectedConv.customer_name || (lang === 'id' ? 'Pelanggan' : 'Customer')}
                      </p>
                      <p className="text-xs text-ink/55 mt-0.5">{selectedConv.phone_number}</p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-line pt-4 flex flex-col gap-3">
                  <div>
                    <span className="text-[10px] font-semibold text-ink/40 uppercase">{lang === 'id' ? 'STATUS CHAT' : 'CHAT STATUS'}</span>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          selectedConv.status === 'open' ? 'bg-green-500 animate-pulse' : 'bg-ink/40'
                        }`}
                      />
                      <span className="text-xs font-medium text-ink capitalize">
                        {selectedConv.status === 'open' ? (lang === 'id' ? 'Aktif' : 'Active') : (lang === 'id' ? 'Diselesaikan' : 'Resolved')}
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-semibold text-ink/40 uppercase">{lang === 'id' ? 'ID CONVERSATION' : 'CONVERSATION ID'}</span>
                    <p className="text-xs text-ink/75 font-mono mt-0.5">{selectedConv.id}</p>
                  </div>

                  <div>
                    <span className="text-[10px] font-semibold text-ink/40 uppercase">{lang === 'id' ? 'TERAKHIR AKTIF' : 'LAST ACTIVE'}</span>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-ink/70">
                      <Clock size={12} className="text-ink/40" />
                      <span>{new Date(selectedConv.last_message_at).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-line pt-4 flex flex-col gap-2">
                  <span className="text-[10px] font-semibold text-ink/40 uppercase">{lang === 'id' ? 'INTEGRASI CRM' : 'CRM INTEGRATION'}</span>
                  <a
                    href={`/contacts?search=${selectedConv.phone_number}`}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-line text-xs font-medium text-ink/75 hover:bg-surface"
                  >
                    <ExternalLink size={12} /> {lang === 'id' ? 'Buka Detail di CRM' : 'Open Details in CRM'}
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center text-xs text-ink/40">
                <HelpCircle size={20} className="mb-1 text-ink/20" />
                <span>{lang === 'id' ? 'Pilih percakapan.' : 'Select a conversation.'}</span>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* AI Co-Pilot Summary Modal */}
        {showSummaryModal && summaryData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="w-full max-w-xl rounded-xl border border-line bg-white shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-line px-5 py-4 bg-surface/40">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100 text-purple-700 shadow-xs">
                    <Sparkles size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      {lang === 'id' ? 'Ringkasan Percakapan AI (Co-Pilot)' : 'AI Conversation Summary'}
                    </h3>
                    <p className="text-[11px] text-ink/50">
                      {lang === 'id' ? 'Analisis otomatis dari riwayat pesan pelanggan' : 'Automated analysis from customer conversation history'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Sentiment Badge */}
                  <div className="flex items-center gap-1.5">
                    {summaryData.sentiment === 'urgent' && (
                      <span className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10px] font-semibold text-red-700">
                        <AlertTriangle size={11} /> {lang === 'id' ? 'Mendesak' : 'Urgent'}
                      </span>
                    )}
                    {summaryData.sentiment === 'negative' && (
                      <span className="flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[10px] font-semibold text-orange-700">
                        {lang === 'id' ? 'Negatif / Keluhan' : 'Negative'}
                      </span>
                    )}
                    {summaryData.sentiment === 'positive' && (
                      <span className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        {lang === 'id' ? 'Positif' : 'Positive'}
                      </span>
                    )}
                    {summaryData.sentiment === 'neutral' && (
                      <span className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {lang === 'id' ? 'Netral' : 'Neutral'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSummaryModal(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-ink/40 hover:bg-surface hover:text-ink transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 text-xs">
                {/* Customer Intent Box */}
                <div className="rounded-lg border border-purple-100 bg-purple-50/40 p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800/80">
                    {lang === 'id' ? 'Maksud / Keluhan Utama Pelanggan' : 'Customer Intent / Main Issue'}
                  </span>
                  <p className="mt-1 text-ink font-medium leading-relaxed">
                    {summaryData.customer_intent}
                  </p>
                </div>

                {/* Context Summary */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink/45">
                    {lang === 'id' ? 'Ringkasan Konteks & Riwayat' : 'Context & Situation Summary'}
                  </span>
                  <p className="mt-1 text-ink/80 leading-relaxed bg-surface/30 p-3 rounded-lg border border-line">
                    {summaryData.context_summary}
                  </p>
                </div>

                {/* Action Points */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink/45">
                    {lang === 'id' ? 'Rekomendasi Tindakan CS (Action Points)' : 'Recommended CS Action Points'}
                  </span>
                  <div className="mt-1.5 flex flex-col gap-2">
                    {summaryData.action_points && summaryData.action_points.length > 0 ? (
                      summaryData.action_points.map((point, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 rounded-md border border-line bg-white p-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 font-bold text-[10px] text-accent">
                            {idx + 1}
                          </span>
                          <span className="text-ink/85 leading-normal flex-1">{point}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-ink/40 italic">{lang === 'id' ? 'Tidak ada tindakan khusus yang diperlukan.' : 'No specific action required.'}</p>
                    )}
                  </div>
                </div>

                {/* Key Topics */}
                {summaryData.key_topics && summaryData.key_topics.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink/45">
                      {lang === 'id' ? 'Topik Pembicaraan' : 'Key Topics'}
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {summaryData.key_topics.map((topic, idx) => (
                        <span
                          key={idx}
                          className="flex items-center gap-1 rounded-md border border-line bg-surface/60 px-2 py-0.5 text-[11px] text-ink/70"
                        >
                          <Tag size={10} className="text-ink/40" />
                          <span>{topic}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between border-t border-line px-5 py-3 bg-surface/20">
                <button
                  type="button"
                  onClick={handleCopySummaryToNote}
                  className="flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors shadow-2xs"
                >
                  {summaryCopied ? <Check size={14} className="text-amber-700" /> : <Copy size={14} className="text-amber-700" />}
                  <span>{summaryCopied ? (lang === 'id' ? 'Tersalin ke Catatan!' : 'Copied to Note!') : (lang === 'id' ? 'Salin ke Catatan Internal' : 'Copy to Internal Note')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSummaryModal(false)}
                  className="rounded-md border border-line bg-white px-3.5 py-1.5 text-xs font-medium text-ink/70 hover:bg-surface hover:text-ink transition-colors"
                >
                  {lang === 'id' ? 'Tutup' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}
      </RoleGate>
    </DashboardShell>
  );
}
