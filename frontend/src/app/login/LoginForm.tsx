'use client';

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  Loader2,
  LockKeyhole,
  LogIn,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useLoginMutation, useSendOtpMutation, useVerifyOtpMutation } from '@/store/api/authApi';
import { authActions } from '@/store/slices/authSlice';
import { useAppDispatch } from '@/store/hooks';
import { useTranslation } from '@/hooks/useTranslation';

type LoginStep = 'credentials' | 'otp_verify';

function extractErrorMessage(err: any): string | null {
  if (!err) return null;
  if (typeof err === 'string') return err;
  if (typeof err?.data?.error === 'string') return err.data.error;
  if (typeof err?.data?.error?.message === 'string') return err.data.error.message;
  if (typeof err?.data?.message === 'string') return err.data.message;
  if (typeof err?.message === 'string') return err.message;
  return null;
}

export function LoginForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { lang, t: trans } = useTranslation();

  // Step 1 vs Step 2 (Linear 2FA Journey — NO TABS!)
  const [step, setStep] = useState<LoginStep>('credentials');

  // Step 1: Credentials State
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [login, { isLoading: isLoginLoading }] = useLoginMutation();

  // Step 2: OTP Verification State
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [sendOtp, { isLoading: isResendingOtp }] = useSendOtpMutation();
  const [verifyOtp, { isLoading: isVerifyingOtp }] = useVerifyOtpMutation();
  const [otpSuccessNotice, setOtpSuccessNotice] = useState<string | null>(null);

  // Common UI State
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

  // References for the 6 OTP input boxes
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // 60-Second Cooldown Timer Effect
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // ─── 1. Submit Credentials (Email + Password) ───────────────────────────────
  async function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const email = emailInput.trim();
    const password = passwordInput;

    if (!email || !password) {
      setErrorMessage(
        lang === 'id' ? 'Mohon lengkapi email dan kata sandi Anda.' : 'Please enter your email and password.'
      );
      return;
    }

    try {
      const result = await login({ email, password }).unwrap();

      // If MFA is required (2FA flow)
      if (result.data?.mfa_required) {
        setStep('otp_verify');
        setResendCooldown(60);
        setOtpDigits(['', '', '', '', '', '']);
        setOtpSuccessNotice(
          lang === 'id'
            ? 'Kode verifikasi keamanan telah dikirimkan ke email Anda.'
            : 'Verification code has been dispatched to your email.'
        );
        // Auto-focus on first OTP digit box after animation
        setTimeout(() => {
          otpInputsRef.current[0]?.focus();
        }, 150);
      } else if (result.data?.access_token && result.data?.user) {
        // Fallback for direct token response
        dispatch(authActions.setSession({
          accessToken: result.data.access_token,
          refreshToken: result.data.refresh_token,
          user: result.data.user,
        }));
        router.push('/dashboard');
      }
    } catch (err: any) {
      const apiMsg = extractErrorMessage(err);
      setErrorMessage(
        apiMsg ||
          (lang === 'id'
            ? 'Email atau kata sandi tidak cocok. Mohon periksa kembali ejaan atau huruf besar/kecil Anda.'
            : 'Invalid email or password. Please check your credentials and try again.')
      );
    }
  }

  // ─── 2. Resend OTP Code ────────────────────────────────────────────────────
  async function handleResendOtp() {
    if (resendCooldown > 0 || isResendingOtp) return;
    setErrorMessage(null);

    try {
      await sendOtp({ email: emailInput.trim() }).unwrap();
      setResendCooldown(60);
      setOtpSuccessNotice(
        lang === 'id'
          ? 'Kode OTP baru telah berhasil dikirim ke email Anda.'
          : 'A new verification code has been sent to your email.'
      );
      setOtpDigits(['', '', '', '', '', '']);
      setTimeout(() => {
        otpInputsRef.current[0]?.focus();
      }, 100);
    } catch (err: any) {
      const apiMsg = extractErrorMessage(err);
      setErrorMessage(
        apiMsg ||
          (lang === 'id'
            ? 'Gagal mengirim ulang kode. Silakan tunggu beberapa saat lagi.'
            : 'Failed to resend code. Please try again shortly.')
      );
    }
  }

  // ─── 3. Verify OTP Code ────────────────────────────────────────────────────
  async function handleVerifyOtp(event?: FormEvent, overrideDigits?: string[]) {
    if (event) event.preventDefault();
    setErrorMessage(null);
    setOtpSuccessNotice(null);

    const code = (overrideDigits || otpDigits).join('');
    if (code.length !== 6) {
      setErrorMessage(
        lang === 'id' ? 'Mohon lengkapi 6-digit kode OTP.' : 'Please enter all 6 digits of the OTP code.'
      );
      return;
    }

    try {
      const result = await verifyOtp({ email: emailInput.trim(), code }).unwrap();
      dispatch(authActions.setSession(result.data));
      router.push('/dashboard');
    } catch (err: any) {
      const apiMsg = extractErrorMessage(err);
      setErrorMessage(
        apiMsg ||
          (lang === 'id'
            ? 'Kode verifikasi salah atau sudah kedaluwarsa. Pastikan memasukkan kode terbaru.'
            : 'Invalid or expired verification code. Please check your inbox.')
      );
    }
  }

  // OTP Input handlers (Auto-advance & Paste support)
  const handleOtpChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned[cleaned.length - 1];
    setOtpDigits(next);

    // Auto-advance
    if (index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    } else {
      // 6th digit entered -> trigger auto verify!
      const fullCode = next.join('');
      if (fullCode.length === 6) {
        handleVerifyOtp(undefined, next);
      }
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;

    const next = [...otpDigits];
    for (let i = 0; i < 6; i++) {
      next[i] = pasted[i] || '';
    }
    setOtpDigits(next);

    if (pasted.length === 6) {
      otpInputsRef.current[5]?.focus();
      handleVerifyOtp(undefined, next);
    } else {
      otpInputsRef.current[Math.min(pasted.length, 5)]?.focus();
    }
  };

  return (
    <div className="w-full">
      <style>{`input::-ms-reveal, input::-ms-clear { display: none !important; }`}</style>

      {/* Global Error Alert Banner */}
      {errorMessage && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/95 p-3.5 text-xs text-red-700 animate-in fade-in slide-in-from-top-1 duration-200 shadow-sm">
          <AlertCircle size={17} className="mt-0.5 shrink-0 text-red-600" />
          <p className="leading-relaxed font-medium">{errorMessage}</p>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* LANGKAH 1: INPUT KATA SANDI (NO TABS)                                    */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {step === 'credentials' && (
        <form className="flex flex-col gap-5" onSubmit={handleCredentialsSubmit}>
          <label className="flex flex-col gap-2 text-xs font-semibold text-slate-700">
            <span>{trans('colEmail')}</span>
            <span className="flex h-12 items-center gap-3 rounded-xl border border-slate-300 bg-white px-3.5 text-slate-600 transition-all focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 shadow-sm">
              <Mail size={18} className="shrink-0 text-slate-400" />
              <input
                className="w-full border-0 bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none"
                type="email"
                id="email"
                name="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                required
                autoFocus
                autoComplete="email"
                placeholder="nama@perusahaan.com"
              />
            </span>
          </label>

          <label className="flex flex-col gap-2 text-xs font-semibold text-slate-700">
            <div className="flex items-center justify-between">
              <span>{trans('loginPassword')}</span>
              <button
                type="button"
                onClick={() => setIsForgotModalOpen(true)}
                className="text-[11px] font-medium text-emerald-600 hover:text-emerald-700 hover:underline transition-colors"
              >
                {trans('loginForgot')}
              </button>
            </div>
            <span className="flex h-12 items-center gap-3 rounded-xl border border-slate-300 bg-white px-3.5 text-slate-600 transition-all focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 shadow-sm">
              <LockKeyhole size={18} className="shrink-0 text-slate-400" />
              <input
                className="w-full border-0 bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none"
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
                autoComplete="current-password"
                placeholder={lang === 'id' ? 'Masukkan kata sandi' : 'Enter password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:bg-slate-200"
                tabIndex={-1}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>

          <div className="flex items-center justify-between pt-0.5">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600 select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{lang === 'id' ? 'Ingat sesi di perangkat ini' : 'Remember me on this device'}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isLoginLoading}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 px-5 text-sm font-semibold tracking-wide text-white shadow-lg shadow-emerald-700/20 transition-all hover:from-emerald-700 hover:to-teal-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoginLoading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>{lang === 'id' ? 'Memverifikasi Kredensial...' : 'Authenticating...'}</span>
              </>
            ) : (
              <>
                <span>{trans('loginBtn')}</span>
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* LANGKAH 2: VERIFIKASI KODE OTP EMAIL (2FA RAMAH PENGGUNA AWAM)           */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {step === 'otp_verify' && (
        <form className="flex flex-col gap-5 animate-in fade-in duration-300" onSubmit={(e) => handleVerifyOtp(e)}>
          {/* Target Email Info Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-500 text-[11px] font-medium">
                  {lang === 'id' ? 'Kode verifikasi dikirim ke:' : 'Verification code sent to:'}
                </p>
                <p className="font-bold text-slate-900 truncate max-w-[220px] text-sm mt-0.5">{emailInput}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('credentials');
                  setErrorMessage(null);
                  setOtpSuccessNotice(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100/60 transition-colors"
              >
                <ArrowLeft size={12} />
                <span>{lang === 'id' ? 'Ganti Akun' : 'Change'}</span>
              </button>
            </div>
          </div>

          {/* Friendly Guidance Tip Box for Non-Tech Users */}
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/80 p-3 text-xs text-blue-900 leading-relaxed">
            <Info size={16} className="shrink-0 text-blue-600 mt-0.5" />
            <p>
              {lang === 'id' ? (
                <>
                  Buka aplikasi email Anda dan salin <strong>6 digit kode angka</strong>. Jika belum muncul dalam 1 menit, mohon periksa juga folder <strong>Spam atau Promosi</strong>.
                </>
              ) : (
                <>
                  Open your email app and enter the <strong>6-digit code</strong>. If you do not see it in 1 minute, please check your <strong>Spam / Junk</strong> folder.
                </>
              )}
            </p>
          </div>

          {otpSuccessNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 p-2.5 text-xs text-emerald-800 animate-in fade-in">
              <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
              <span>{otpSuccessNotice}</span>
            </div>
          )}

          {/* 6 Digit Box Inputs */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              {lang === 'id' ? 'Masukkan 6 Digit Kode Angka:' : 'Enter 6-Digit Verification Code:'}
            </label>
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="h-12 w-11 sm:w-12 rounded-xl border border-slate-300 bg-white text-center text-xl font-bold font-mono text-slate-900 shadow-sm transition-all focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              ))}
            </div>
          </div>

          {/* Cooldown Timer & Resend Action */}
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>
              {resendCooldown > 0 ? (
                <span>
                  {trans('loginOtpCooldown')}{' '}
                  <strong className="text-slate-900 font-mono font-semibold">
                    00:{resendCooldown < 10 ? `0${resendCooldown}` : resendCooldown}
                  </strong>
                </span>
              ) : (
                <span>{lang === 'id' ? 'Tidak menerima kode?' : "Didn't receive code?"}</span>
              )}
            </span>

            <button
              type="button"
              disabled={resendCooldown > 0 || isResendingOtp}
              onClick={handleResendOtp}
              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:text-emerald-700 disabled:cursor-not-allowed disabled:text-slate-400 transition-colors"
            >
              <RefreshCw size={12} className={isResendingOtp ? 'animate-spin' : ''} />
              <span>{trans('loginOtpResend')}</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={isVerifyingOtp || otpDigits.join('').length !== 6}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 px-5 text-sm font-semibold tracking-wide text-white shadow-lg shadow-emerald-700/20 transition-all hover:from-emerald-700 hover:to-teal-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isVerifyingOtp ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>{trans('loginOtpVerifying')}</span>
              </>
            ) : (
              <>
                <ShieldCheck size={18} />
                <span>{lang === 'id' ? 'Verifikasi & Masuk ke Dashboard' : 'Verify & Enter Dashboard'}</span>
              </>
            )}
          </button>
        </form>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* INTERACTIVE ASSISTANCE / LUPA KATA SANDI MODAL                           */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {isForgotModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <button
              onClick={() => setIsForgotModalOpen(false)}
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 mb-4">
              <HelpCircle size={22} />
            </div>

            <h3 className="text-base font-bold text-slate-900">
              {lang === 'id' ? 'Bantuan Lupa Kata Sandi' : 'Password Recovery Assistance'}
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
              {lang === 'id'
                ? 'Demi menjaga keamanan operasional WhatsApp Enterprise, permohonan reset kata sandi dikelola secara tersentralisasi oleh tim Administrator TI organisasi Anda.'
                : 'For operational security compliance, account password resets are managed directly by your organization IT Superadmin.'}
            </p>

            <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700 border border-slate-200/80">
              <p className="font-semibold text-slate-900 mb-1">
                {lang === 'id' ? 'Langkah Pemulihan:' : 'Recovery Steps:'}
              </p>
              <ol className="list-decimal pl-4 space-y-1 text-slate-600 text-[11px]">
                <li>Hubungi Superadmin atau Head of IT kantor Anda.</li>
                <li>Minta penerbitan kata sandi baru melalui menu Manajemen Pengguna.</li>
                <li>Setelah kata sandi diperbarui, login kembali ke dashboard.</li>
              </ol>
            </div>

            <button
              type="button"
              onClick={() => setIsForgotModalOpen(false)}
              className="mt-5 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              {lang === 'id' ? 'Saya Mengerti' : 'I Understand'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
