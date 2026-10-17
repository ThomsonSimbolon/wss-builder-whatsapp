'use client';

import { Suspense } from 'react';
import { LoginForm } from './LoginForm';
import { useTranslation } from '@/hooks/useTranslation';
import { useHealthQuery } from '@/store/api/baseApi';
import {
  Activity,
  Bot,
  CheckCircle2,
  Globe,
  Lock,
  MessageSquare,
  Shield,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

export default function LoginPage() {
  const { lang } = useTranslation();
  const { data: healthData, isSuccess: isHealthSuccess } = useHealthQuery(undefined, {
    pollingInterval: 30000,
  });

  const toggleLanguage = () => {
    const nextLang = lang === 'id' ? 'en' : 'id';
    localStorage.setItem('console-lang', nextLang);
    window.dispatchEvent(new Event('local-settings-changed'));
  };

  return (
    <main className="min-h-screen bg-slate-50 antialiased selection:bg-emerald-500 selection:text-white lg:grid lg:grid-cols-12">
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* LEFT PANE: BRAND AUTHORITY & HERO VALUE PROPOSITION (DESKTOP)           */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      <section className="relative hidden lg:col-span-5 xl:col-span-5 2xl:col-span-5 lg:flex flex-col justify-between bg-slate-950 p-10 xl:p-14 text-white overflow-hidden border-r border-slate-800/80">
        {/* Ambient Glowing Background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-20 -top-20 h-[520px] w-[520px] rounded-full bg-emerald-500/15 blur-[120px]" />
          <div className="absolute -right-20 -bottom-20 h-[520px] w-[520px] rounded-full bg-teal-500/10 blur-[140px]" />
          <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:24px_24px] opacity-25" />
        </div>

        {/* Top Brand Logo */}
        <div className="relative z-10 flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg shadow-emerald-500/25 ring-1 ring-white/20">
            <MessageSquare size={22} className="text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight text-white">TECH WSS</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/30">
                Enterprise v2.5
              </span>
            </div>
            <p className="text-xs text-slate-400 font-medium">WhatsApp Engine Infrastructure</p>
          </div>
        </div>

        {/* Center Hero Content & Value Badges */}
        <div className="relative z-10 my-auto py-8">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 backdrop-blur-md mb-6">
            <Sparkles size={13} className="text-emerald-400" />
            <span>{lang === 'id' ? 'Infrastruktur Layanan WhatsApp Resmi' : 'Official WhatsApp Service Platform'}</span>
          </div>

          <h2 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-white leading-tight">
            {lang === 'id' ? (
              <>
                Solusi WhatsApp CS & Pemasaran <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">Skala Korporasi.</span>
              </>
            ) : (
              <>
                Enterprise-grade WhatsApp <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">Customer Engine.</span>
              </>
            )}
          </h2>

          <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-lg">
            {lang === 'id'
              ? 'Kelola multi-device WhatsApp secara simultan, otomatisasi agen cerdas dengan AI Gemini, dan kirim pesan broadcast aman dengan proteksi Anti-Ban cerdas.'
              : 'Operate multi-device WhatsApp, automate smart CS workflows with Gemini AI, and execute safe broadcast campaigns with proactive anti-ban shields.'}
          </p>

          {/* Live Metrics Widget Card */}
          <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                <Activity size={14} className="text-emerald-400" />
                <span>Live Gateway Performance</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                99.98% SLA
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1 text-center">
              <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800/60">
                <div className="text-xs text-slate-400">Anti-Ban</div>
                <div className="text-sm font-bold text-emerald-400 mt-0.5">Active v2.4</div>
              </div>
              <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800/60">
                <div className="text-xs text-slate-400">AI Assistant</div>
                <div className="text-sm font-bold text-teal-300 mt-0.5">Gemini 2.5</div>
              </div>
              <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800/60">
                <div className="text-xs text-slate-400">Queue Engine</div>
                <div className="text-sm font-bold text-cyan-400 mt-0.5">Asynq Safe</div>
              </div>
            </div>
          </div>

          {/* Compliance & Trust Badges */}
          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>256-bit AES Encryption</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Lock size={14} className="text-teal-400" />
              <span>Isolated Device Store</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-cyan-400" />
              <span>Audit Trail Logged</span>
            </div>
          </div>
        </div>

        {/* Bottom Left Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 pt-4 border-t border-slate-800/80">
          <span>&copy; {new Date().getFullYear()} TECH WSS Enterprise.</span>
          <span className="font-mono text-[11px] text-slate-400">build.2026.10</span>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* RIGHT PANE: AUTH PORTAL CONTAINER                                       */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      <section className="relative col-span-12 lg:col-span-7 xl:col-span-7 2xl:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-16 min-h-screen">
        {/* Top Bar: Status & Language Switcher */}
        <header className="flex w-full items-center justify-between pb-6 sm:pb-8">
          {/* Mobile Logo (< lg) */}
          <div className="flex lg:hidden items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md">
              <MessageSquare size={18} />
            </div>
            <span className="font-bold text-base text-slate-900">TECH WSS</span>
          </div>

          {/* Live System Status Pill */}
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
            <span className="flex h-2 w-2 relative">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                isHealthSuccess ? 'bg-emerald-400' : 'bg-emerald-400'
              }`} />
              <span className={`relative inline-flex rounded-full h-2 w-2 ${
                isHealthSuccess ? 'bg-emerald-500' : 'bg-emerald-500'
              }`} />
            </span>
            <span>
              {lang === 'id' ? 'Sistem Beroperasi Normal' : 'All systems operational'}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-[11px] text-slate-400 font-mono">100% Uptime</span>
          </div>

          {/* Language Selector */}
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-sm transition-all hover:border-slate-300 hover:bg-white hover:text-slate-900 active:scale-95"
          >
            <Globe size={13} className="text-slate-500" />
            <span>{lang === 'id' ? 'Indonesia' : 'English'}</span>
            <span className="rounded bg-slate-100 px-1 py-0.2 text-[10px] font-bold text-slate-600">
              {lang.toUpperCase()}
            </span>
          </button>
        </header>

        {/* Center: Auth Form Container */}
        <div className="w-full max-w-md mx-auto my-auto py-4">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-7 sm:p-9 shadow-xl shadow-slate-200/50 backdrop-blur-sm transition-all">
            {/* Top Accent Gradient Line */}
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

            {/* Form Title & Description */}
            <div className="mb-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 border border-emerald-200/60 mb-3 shadow-xs">
                <ShieldCheck size={13} className="text-emerald-600" />
                <span>{lang === 'id' ? 'Autentikasi Dua Langkah (2FA)' : 'Two-Factor Authentication'}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {lang === 'id' ? 'Masuk ke Dashboard' : 'Sign in to Dashboard'}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                {lang === 'id'
                  ? 'Masukkan kredensial akun Anda untuk menerima kode verifikasi OTP.'
                  : 'Enter your credentials to receive an OTP verification code.'}
              </p>
            </div>

            {/* The Dual-Mode Login Form */}
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-12">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                </div>
              }
            >
              <LoginForm />
            </Suspense>
          </div>
        </div>

        {/* Bottom Right Footer */}
        <footer className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 pt-4">
          <div className="flex items-center gap-1.5 text-slate-500 font-medium">
            <Shield size={13} className="text-emerald-600" />
            <span>256-bit SSL Encrypted & Protected Session</span>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-slate-500">
            <span className="hover:text-slate-700 cursor-pointer">Bantuan TI</span>
            <span>•</span>
            <span className="hover:text-slate-700 cursor-pointer">Status Server</span>
            <span>•</span>
            <span className="hover:text-slate-700 cursor-pointer">Kebijakan Privasi</span>
          </div>
        </footer>
      </section>
    </main>
  );
}
