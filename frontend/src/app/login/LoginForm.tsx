'use client';

import { Eye, EyeOff, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { useLoginMutation } from '@/store/api/authApi';
import { authActions } from '@/store/slices/authSlice';
import { useAppDispatch } from '@/store/hooks';
import { useTranslation } from '@/hooks/useTranslation';

export function LoginForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useLoginMutation();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const { lang, t: trans } = useTranslation();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get('email') ?? '');
    const password = String(formData.get('password') ?? '');

    try {
      const result = await login({ email, password }).unwrap();

      // Set session state and navigate cleanly to dashboard for all roles
      dispatch(authActions.setSession(result.data));
      router.push('/dashboard');
    } catch (_err) {
      setError(trans('loginError'));
    }
  }

  return (
    <form className="flex w-full max-w-sm flex-col gap-4" onSubmit={handleSubmit}>
      {/* Suppress Edge's native password reveal icon globally */}
      <style>{`input::-ms-reveal, input::-ms-clear { display: none !important; }`}</style>

      <label className="flex flex-col gap-2 text-sm font-medium text-ink">
        {trans('colEmail')}
        <span className="flex h-11 items-center gap-3 rounded-md border border-line px-3 text-ink/65 focus-within:border-accent">
          <Mail size={18} />
          <input
            className="w-full border-0 bg-transparent text-sm text-ink outline-none"
            type="email"
            id="email"
            name="email"
            required
            autoComplete="email"
            placeholder="admin@example.com"
          />
        </span>
      </label>

      <label className="flex flex-col gap-2 text-sm font-medium text-ink">
        {trans('loginPassword')}
        <span className="flex h-11 items-center gap-3 rounded-md border border-line px-3 text-ink/65 focus-within:border-accent">
          <LockKeyhole size={18} />
          <input
            className="w-full border-0 bg-transparent text-sm text-ink outline-none"
            type={showPassword ? 'text' : 'password'}
            id="password"
            name="password"
            required
            autoComplete="current-password"
            placeholder={lang === 'id' ? 'Masukkan password' : 'Enter password'}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink/40 transition-colors hover:bg-black/5 hover:text-ink/70 active:bg-black/10"
            tabIndex={-1}
            aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </span>
      </label>

      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isLoading}
        className="mt-2 flex h-11 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isLoading ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            <span>{trans('loading')}</span>
          </>
        ) : (
          <span>{trans('loginBtn')}</span>
        )}
      </button>
    </form>
  );
}
