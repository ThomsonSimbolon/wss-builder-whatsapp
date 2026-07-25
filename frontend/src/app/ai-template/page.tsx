'use client';

import { useState, useMemo, FormEvent } from 'react';
import { Sparkles, Loader2, RefreshCw, Save, X, AlertTriangle, CheckCircle2, Zap, Clock, Info } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppSelector } from '@/store/hooks';
import {
  useGenerateTemplateMutation,
  useGetQuotaQuery,
} from '@/store/api/aiApi';
import { useCreateTemplateMutation } from '@/store/api/templateApi';
import type { GenerateTemplateResponse } from '@/store/api/aiApi';
import { resolveAiError, type AiErrorInfo } from '@/utils/aiErrors';

const TEMPLATE_TYPES = [
  { value: 'marketing', label: 'Promosi' },
  { value: 'notification', label: 'Notifikasi' },
  { value: 'customer_service', label: 'Customer Service' },
  { value: 'hrd', label: 'HRD' },
];

const TONES = [
  { value: 'friendly', label: 'Friendly', desc: 'Ramah dan kasual' },
  { value: 'formal', label: 'Formal', desc: 'Profesional dan resmi' },
  { value: 'casual', label: 'Casual', desc: 'Santai dan tidak formal' },
];

const LENGTHS = [
  { value: 'short', label: 'Singkat', desc: '< 50 karakter' },
  { value: 'medium', label: 'Sedang', desc: '50 - 200 karakter' },
  { value: 'long', label: 'Panjang', desc: '> 200 karakter' },
];

const VARIABLE_GROUPS = [
  {
    name: 'Customer',
    variables: [
      { name: 'NAME', label: 'Nama Pelanggan' },
      { name: 'PHONE', label: 'Nomor Telepon' },
      { name: 'EMAIL', label: 'Email' },
    ],
  },
  {
    name: 'Transaction',
    variables: [
      { name: 'ORDER_ID', label: 'ID Pesanan' },
      { name: 'TOTAL_PRICE', label: 'Total Harga' },
      { name: 'ITEMS', label: 'Daftar Barang' },
    ],
  },
  {
    name: 'Promo',
    variables: [
      { name: 'DISCOUNT', label: 'Diskon' },
      { name: 'DISCOUNT_CODE', label: 'Kode Promo' },
      { name: 'EXPIRY_DATE', label: 'Tanggal Kadaluarsa' },
    ],
  },
  {
    name: 'Product',
    variables: [
      { name: 'PRODUCT_NAME', label: 'Nama Produk' },
      { name: 'PRODUCT_PRICE', label: 'Harga Produk' },
    ],
  },
  {
    name: 'General',
    variables: [
      { name: 'DATE', label: 'Tanggal' },
      { name: 'TIME', label: 'Waktu' },
      { name: 'COMPANY_NAME', label: 'Nama Perusahaan' },
      { name: 'TRACKING_NUMBER', label: 'Nomor Tracking' },
    ],
  },
];

function sanitizeTemplateContent(raw: string): string {
  if (!raw) return '';
  let s = raw.trim();

  // Strip markdown code blocks (```json ... ``` or ``` ...)
  if (s.startsWith('```')) {
    s = s.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();
  }

  // If text is wrapped inside a JSON string like {"content": "..."}
  if (s.startsWith('{') || s.includes('"content"')) {
    try {
      const parsed = JSON.parse(s);
      if (parsed && typeof parsed.content === 'string') {
        return parsed.content.trim();
      }
    } catch {
      const match = s.match(/"content"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (match && match[1]) {
        return match[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\')
          .trim();
      }
    }
  }

  // General cleanup
  s = s.replace(/^\{"content":\s*"?/, '');
  s = s.replace(/^"content":\s*"?/, '');
  s = s.replace(/\\n/g, '\n').replace(/\\"/g, '"');

  return s.trim();
}

export default function AITemplatePage() {
  const { lang, t: trans } = useTranslation();
  const currentUser = useAppSelector((state) => state.auth.user);

  // Query quota
  const { data: quotaData } = useGetQuotaQuery();
  const quota = quotaData?.data;

  // Generate mutation
  const [generateTemplate, { isLoading: isGenerating }] = useGenerateTemplateMutation();

  // Save template mutation
  const [saveTemplate, { isLoading: isSaving }] = useCreateTemplateMutation();

  // Form state
  const [purpose, setPurpose] = useState('');
  const [category, setCategory] = useState('');
  const [tone, setTone] = useState('friendly');
  const [length, setLength] = useState('medium');
  const [selectedVariables, setSelectedVariables] = useState<string[]>([]);
  const [additionalPrompt, setAdditionalPrompt] = useState('');

  // Result state
  const [generatedContent, setGeneratedContent] = useState('');
  const [detectedVariables, setDetectedVariables] = useState<{ name: string; description: string; example: string }[]>([]);
  const [resultId, setResultId] = useState('');

  // Edit mode
  const [isEditing, setIsEditing] = useState(false);
  const [editedContent, setEditedContent] = useState('');

  // Save form
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateCategory, setTemplateCategory] = useState('');

  // Regenerate state
  const [regenerateCount, setRegenerateCount] = useState(0);
  const maxRegenerate = 3;

  // UI state
  const [error, setError] = useState<AiErrorInfo | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Calculate quota percentage
  const quotaPercentage = useMemo(() => {
    if (!quota) return 0;
    return Math.min(100, (quota.monthly_used / quota.monthly_limit) * 100);
  }, [quota]);

  const isQuotaExhausted = quota ? quota.monthly_remaining <= 0 : false;

  // Toggle variable selection
  function toggleVariable(varName: string) {
    setSelectedVariables((prev) =>
      prev.includes(varName)
        ? prev.filter((v) => v !== varName)
        : [...prev, varName]
    );
  }

  // Handle generate
  async function handleGenerate() {
    if (!purpose.trim()) {
      setError({
        title: lang === 'id' ? 'Tujuan template belum diisi' : 'Purpose is empty',
        message:
          lang === 'id'
            ? 'AI membutuhkan penjelasan singkat tentang isi pesan yang Anda inginkan.'
            : 'The AI needs a short description of the message you want.',
        hint:
          lang === 'id'
            ? 'Contoh: "Ucapan terima kasih setelah pelanggan menyelesaikan pembayaran".'
            : 'Example: "Thank you message after a customer completes payment".',
      });
      return;
    }

    setError(null);
    setNotice(null);

    try {
      const fullPurpose = additionalPrompt.trim()
        ? `${purpose.trim()}. ${additionalPrompt.trim()}`
        : purpose.trim();

      const result = await generateTemplate({
        purpose: fullPurpose,
        category: category || undefined,
        tone,
        length,
        variables: selectedVariables.length > 0 ? selectedVariables : undefined,
      }).unwrap();

      const cleanContent = sanitizeTemplateContent(result.data.content);

      setGeneratedContent(cleanContent);
      setDetectedVariables(result.data.variables);
      setResultId(result.data.id);
      setEditedContent(cleanContent);
      setTemplateName(purpose.trim().slice(0, 60) || 'Template AI');
      setTemplateCategory(category || 'notification');
      setIsEditing(false);
      setShowSaveForm(false);
      setRegenerateCount(0);
      setNotice(lang === 'id' ? 'Template berhasil dibuat!' : 'Template generated successfully!');
    } catch (err) {
      setError(resolveAiError(err, lang));
    }
  }

  // Handle regenerate (free, doesn't use quota)
  async function handleRegenerate() {
    if (regenerateCount >= maxRegenerate) return;
    setRegenerateCount((prev) => prev + 1);
    await handleGenerate();
  }

  // Handle edit toggle
  function toggleEdit() {
    if (isEditing) {
      // Cancel edit, restore original
      setEditedContent(generatedContent);
    }
    setIsEditing(!isEditing);
  }

  // Handle variable removal warning
  function handleContentChange(value: string) {
    setEditedContent(value);
    // Check if any original variables are removed
    const originalVars = detectedVariables.map((v) => v.name);
    const currentVars = editedContent.match(/\{\{([A-Z][A-Z0-9_]*)\}\}/g) || [];
    const currentVarNames = currentVars.map((v) => v.replace(/\{\{|\}\}/g, ''));
    const removedVars = originalVars.filter((v) => !currentVarNames.includes(v));
    if (removedVars.length > 0) {
      setNotice(
        lang === 'id'
          ? `Variabel yang dihapus: ${removedVars.join(', ')}`
          : `Variables removed: ${removedVars.join(', ')}`
      );
    }
  }

  // Handle save
  async function handleSave() {
    if (!showSaveForm) {
      if (!templateName.trim()) {
        setTemplateName(purpose.trim().slice(0, 60) || 'Template AI');
      }
      if (!templateCategory.trim()) {
        setTemplateCategory(category || 'notification');
      }
      setShowSaveForm(true);
      return;
    }

    // Actually save to API
    if (!templateName.trim()) {
      setError({
        title: lang === 'id' ? 'Nama template belum diisi' : 'Template name is empty',
        message:
          lang === 'id'
            ? 'Nama dipakai untuk menemukan template ini di pustaka nanti.'
            : 'The name is how you will find this template in the library later.',
      });
      return;
    }

    if (!editedContent.trim()) {
      setError({
        title: lang === 'id' ? 'Isi template masih kosong' : 'Template content is empty',
        message:
          lang === 'id'
            ? 'Tidak ada teks yang bisa disimpan ke pustaka template.'
            : 'There is no text to save into the template library.',
        hint:
          lang === 'id'
            ? 'Buat template dengan AI terlebih dahulu, atau tulis isinya secara manual.'
            : 'Generate a template with AI first, or write the content manually.',
      });
      return;
    }

    setError(null);
    setNotice(null);

    try {
      await saveTemplate({
        name: templateName.trim(),
        content: editedContent,
        category: templateCategory.trim() || category || 'general',
      }).unwrap();

      setNotice(lang === 'id' ? 'Template berhasil disimpan ke pustaka!' : 'Template saved to library!');
      setShowSaveForm(false);

      // Reset form after successful save
      setTemplateName('');
      setTemplateCategory('');
      setGeneratedContent('');
      setEditedContent('');
      setDetectedVariables([]);
      setResultId('');
    } catch (err) {
      const resolved = resolveAiError(err, lang);
      setError({
        ...resolved,
        title: lang === 'id' ? 'Template gagal disimpan' : 'Failed to save template',
      });
    }
  }

  // Handle cancel
  function handleCancel() {
    if (generatedContent && templateName) {
      if (!confirm(lang === 'id' ? 'Batalkan template ini? Perubahan tidak akan disimpan.' : 'Cancel this template? Changes will not be saved.')) {
        return;
      }
    }
    // Reset all
    setGeneratedContent('');
    setDetectedVariables([]);
    setEditedContent('');
    setResultId('');
    setTemplateName('');
    setTemplateCategory('');
    setShowSaveForm(false);
    setNotice(null);
    setError(null);
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'cs', 'marketing']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow="AI"
            title={trans('aiTemplateTitle') || (lang === 'id' ? 'AI Template Generator' : 'AI Template Generator')}
            description={trans('aiTemplateDesc') || (lang === 'id' ? 'Buat template pesan dengan bantuan AI' : 'Create message templates with AI assistance')}
          />

          {/* Error/Notice */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div className="flex-1 space-y-1">
                <p className="font-semibold">{error.title}</p>
                <p>{error.message}</p>
                {error.hint && <p className="text-red-600/80">{error.hint}</p>}
                {error.reference && (
                  <p className="text-xs text-red-600/70">
                    {lang === 'id' ? 'Kode referensi' : 'Reference code'}:{' '}
                    <code className="rounded bg-red-100 px-1 py-0.5 font-mono">{error.reference}</code>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label={lang === 'id' ? 'Tutup pesan error' : 'Dismiss error'}
                className="shrink-0 rounded p-1 text-red-500 transition hover:bg-red-100 hover:text-red-700"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              <CheckCircle2 size={16} />
              {notice}
            </div>
          )}

          {/* Quota Display */}
          {quota && (
            <div className="rounded-xl border border-line bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Zap size={16} className="text-accent" />
                  <span className="text-sm font-semibold text-ink">
                    {lang === 'id' ? 'Kuota AI Bulan Ini' : 'AI Quota This Month'}
                  </span>
                </div>
                <span className="text-sm text-ink/60">
                  {quota.monthly_used} / {quota.monthly_limit}
                </span>
              </div>
              <div className="h-2 bg-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-accent to-accent/70 transition-all duration-500"
                  style={{ width: `${quotaPercentage}%` }}
                />
              </div>
              <div className="flex items-center justify-between mt-2 text-xs text-ink/50">
                <span>{quota.monthly_remaining} {lang === 'id' ? 'sisa' : 'remaining'}</span>
                <span className="flex items-center gap-1">
                  <Clock size={12} />
                  {lang === 'id' ? 'Reset' : 'Resets'}: {new Date(quota.reset_at).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US')}
                </span>
              </div>
            </div>
          )}

          {/* Main Grid */}
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            {/* Left: Parameter Form */}
            <div className="flex flex-col gap-4">
              <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-ink mb-4">
                  {lang === 'id' ? 'Parameter Template' : 'Template Parameters'}
                </h2>

                {/* Purpose */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-ink/75 mb-1.5">
                    {lang === 'id' ? 'Tujuan Template *' : 'Template Purpose *'}
                  </label>
                  <textarea
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder={lang === 'id' ? 'Contoh: Notifikasi pengiriman pesanan dengan nomor tracking' : 'Example: Order shipping notification with tracking number'}
                    className="w-full h-24 rounded-md border border-line px-3 py-2 text-sm focus:border-accent focus:outline-none resize-none"
                  />
                  <p className="text-[10px] text-ink/45 mt-1">
                    {purpose.length}/500 {lang === 'id' ? 'karakter' : 'characters'}
                  </p>
                </div>

                {/* Category */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-ink/75 mb-1.5">
                    {lang === 'id' ? 'Kategori' : 'Category'}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 rounded-md border border-line px-3 text-sm focus:border-accent focus:outline-none bg-white"
                  >
                    <option value="">-- {lang === 'id' ? 'Pilih kategori' : 'Select category'} --</option>
                    {TEMPLATE_TYPES.map((type_) => (
                      <option key={type_.value} value={type_.value}>
                        {type_.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tone */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-ink/75 mb-1.5">
                    {lang === 'id' ? 'Nuansa Pesan' : 'Message Tone'}
                  </label>
                  <div className="flex gap-2">
                    {TONES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setTone(t.value)}
                        className={`flex-1 rounded-md border px-3 py-2 text-center text-xs font-medium transition-all ${
                          tone === t.value
                            ? 'border-accent bg-accent/5 text-accent'
                            : 'border-line hover:bg-surface'
                        }`}
                      >
                        <div>{t.label}</div>
                        <div className="text-[10px] text-ink/50 font-normal">{t.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Length */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-ink/75 mb-1.5">
                    {lang === 'id' ? 'Panjang Pesan' : 'Message Length'}
                  </label>
                  <div className="flex gap-2">
                    {LENGTHS.map((l) => (
                      <button
                        key={l.value}
                        type="button"
                        onClick={() => setLength(l.value)}
                        className={`flex-1 rounded-md border px-3 py-2 text-center text-xs font-medium transition-all ${
                          length === l.value
                            ? 'border-accent bg-accent/5 text-accent'
                            : 'border-line hover:bg-surface'
                        }`}
                      >
                        <div>{l.label}</div>
                        <div className="text-[10px] text-ink/50 font-normal">{l.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Variables */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-ink/75 mb-1.5">
                    {lang === 'id' ? 'Variabel (Opsional)' : 'Variables (Optional)'}
                  </label>
                  <div className="flex flex-col gap-2">
                    {VARIABLE_GROUPS.map((group) => (
                      <div key={group.name} className="rounded-md border border-line p-2">
                        <div className="text-[10px] font-bold text-ink/50 uppercase tracking-wider mb-1">
                          {group.name}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {group.variables.map((v) => (
                            <label
                              key={v.name}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium cursor-pointer transition-all ${
                                selectedVariables.includes(v.name)
                                  ? 'border-accent bg-accent/10 text-accent'
                                  : 'border-line hover:border-accent/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selectedVariables.includes(v.name)}
                                onChange={() => toggleVariable(v.name)}
                                className="sr-only"
                              />
                              <span className="font-mono">{`{{${v.name}}}`}</span>
                              <span className="text-ink/50">-</span>
                              <span>{v.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Additional Prompt */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-ink/75 mb-1.5">
                    {lang === 'id' ? 'Prompt Tambahan (Opsional)' : 'Additional Prompt (Optional)'}
                  </label>
                  <textarea
                    value={additionalPrompt}
                    onChange={(e) => setAdditionalPrompt(e.target.value)}
                    placeholder={lang === 'id' ? 'Contoh: Tambahkan sense of urgency' : 'Example: Add sense of urgency'}
                    className="w-full h-16 rounded-md border border-line px-3 py-2 text-sm focus:border-accent focus:outline-none resize-none"
                  />
                </div>

                {/* Generate Button */}
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating || isQuotaExhausted || !purpose.trim()}
                  className="w-full flex items-center justify-center gap-2 h-11 rounded-md bg-accent text-white font-medium text-sm hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      {lang === 'id' ? 'Membuat template...' : 'Generating...'}
                    </>
                  ) : isQuotaExhausted ? (
                    lang === 'id' ? 'Kuota habis' : 'Quota exhausted'
                  ) : (
                    <>
                      <Sparkles size={16} />
                      {lang === 'id' ? 'Buat Template dengan AI' : 'Generate with AI'}
                    </>
                  )}
                </button>
                {isQuotaExhausted && (
                  <p className="text-[10px] text-center text-red-500 mt-1">
                    {lang === 'id' ? 'Hubungi Admin untuk penambahan kuota.' : 'Contact Admin for quota increase.'}
                  </p>
                )}
              </div>
            </div>

            {/* Right: Preview */}
            <div className="flex flex-col gap-4 h-full">
              {/* Generated Content Preview */}
              {generatedContent ? (
                <div className="rounded-xl border border-line bg-white p-5 shadow-sm flex flex-col flex-1 h-full min-h-[550px]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-bold text-ink">
                      {lang === 'id' ? 'Preview Template' : 'Template Preview'}
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleEdit}
                        className="flex items-center gap-1 rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-surface transition-colors"
                      >
                        {isEditing ? (lang === 'id' ? 'Batal Edit' : 'Cancel Edit') : (lang === 'id' ? 'Edit' : 'Edit')}
                      </button>
                      <button
                        type="button"
                        onClick={handleRegenerate}
                        disabled={regenerateCount >= maxRegenerate}
                        className="flex items-center gap-1 rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-surface disabled:opacity-50 transition-colors"
                        title={lang === 'id' ? `Sisa regenerate: ${maxRegenerate - regenerateCount}` : `Regenerate left: ${maxRegenerate - regenerateCount}`}
                      >
                        <RefreshCw size={12} />
                        {lang === 'id' ? 'Regenerate' : 'Regenerate'} ({maxRegenerate - regenerateCount})
                      </button>
                    </div>
                  </div>

                  {/* Detected Variables */}
                  {detectedVariables.length > 0 && (
                    <div className="mb-4 p-3 rounded-md bg-accent/5 border border-accent/20">
                      <div className="flex items-center gap-1 text-xs font-semibold text-accent mb-2">
                        <Info size={12} />
                        {lang === 'id' ? 'Variabel Terdeteksi' : 'Detected Variables'}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {detectedVariables.map((v) => (
                          <span
                            key={v.name}
                            className="inline-flex items-center gap-1 rounded-full bg-white border border-accent/30 px-2 py-0.5 text-[10px] font-mono text-ink"
                            title={`${v.description}: ${v.example}`}
                          >
                            <span className="text-accent font-bold">{`{{${v.name}}}`}</span>
                            <span className="text-ink/50">-</span>
                            <span className="text-ink/70">{v.example}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Content */}
                  <div className="flex-1 flex flex-col min-h-[300px]">
                    {isEditing ? (
                      <textarea
                        value={editedContent}
                        onChange={(e) => handleContentChange(e.target.value)}
                        className="w-full flex-1 min-h-[300px] rounded-md border border-accent px-4 py-3 text-sm focus:outline-none resize-none leading-relaxed"
                      />
                    ) : (
                      <div className="w-full flex-1 min-h-[300px] rounded-md border border-line bg-surface/30 px-4 py-3 text-sm leading-relaxed overflow-y-auto whitespace-pre-wrap">
                        {/* Highlight variables */}
                        {editedContent.split(/(\{\{[A-Z][A-Z0-9_]*\}\})/g).map((part, i) =>
                          part.match(/^\{\{[A-Z][A-Z0-9_]*\}\}$/) ? (
                            <span key={i} className="inline-block rounded bg-accent/20 px-1 font-mono font-semibold text-accent">
                              {part}
                            </span>
                          ) : (
                            part
                          )
                        )}
                      </div>
                    )}
                  </div>

                  {/* Save Form */}
                  {showSaveForm ? (
                    <div className="mt-4 pt-4 border-t border-line">
                      <div className="grid gap-3">
                        <input
                          type="text"
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          placeholder={lang === 'id' ? 'Nama template' : 'Template name'}
                          className="h-10 rounded-md border border-line px-3 text-sm focus:border-accent focus:outline-none"
                        />
                        <input
                          type="text"
                          value={templateCategory}
                          onChange={(e) => setTemplateCategory(e.target.value)}
                          placeholder={lang === 'id' ? 'Kategori (opsional)' : 'Category (optional)'}
                          className="h-10 rounded-md border border-line px-3 text-sm focus:border-accent focus:outline-none"
                        />
                        <p className="text-[10px] text-ink/50">
                          {lang === 'id'
                            ? 'Template akan disimpan ke pustaka template dan bisa digunakan untuk campaign.'
                            : 'Template will be saved to template library and can be used for campaigns.'}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 mt-4 pt-4 border-t border-line">
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="flex-1 flex items-center justify-center gap-1 h-10 rounded-md border border-line text-xs font-medium hover:bg-surface transition-colors"
                    >
                      <X size={14} />
                      {lang === 'id' ? 'Batal' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving}
                      className="flex-1 flex items-center justify-center gap-1 h-10 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          {lang === 'id' ? 'Menyimpan...' : 'Saving...'}
                        </>
                      ) : showSaveForm ? (
                        <>
                          <Save size={14} />
                          {lang === 'id' ? 'Konfirmasi Simpan' : 'Confirm Save'}
                        </>
                      ) : (
                        <>
                          <Save size={14} />
                          {lang === 'id' ? 'Simpan Template' : 'Save Template'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-line bg-white p-12 shadow-sm flex flex-col items-center justify-center text-center min-h-[400px]">
                  <Sparkles size={48} className="text-ink/20 mb-4" />
                  <p className="text-sm font-medium text-ink/50">
                    {lang === 'id'
                      ? 'Isi parameter di samping dan klik "Buat Template dengan AI" untuk memulai.'
                      : 'Fill in the parameters on the left and click "Generate with AI" to start.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
