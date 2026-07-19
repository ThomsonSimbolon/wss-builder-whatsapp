'use client';

import { Suspense } from 'react';
import { LoginForm } from './LoginForm';
import { useTranslation } from '@/hooks/useTranslation';

export default function LoginPage() {
  const { lang } = useTranslation();

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-8">
      <section className="w-full max-w-md rounded-md border border-line bg-white p-6 shadow-sm">
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-5">
            <img src="/logo.png" alt="TECH WSS Logo" className="h-12 w-12 rounded-xl object-cover" />
            <div>
              <p className="text-sm font-semibold text-ink leading-tight">TECH WSS</p>
              <p className="text-[10px] text-ink/50">Enterprise console</p>
            </div>
          </div>
          <h1 className="text-2xl font-semibold text-ink">
            {lang === 'id' ? 'Masuk ke Dashboard' : 'Sign in to Dashboard'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-ink/65">
            {lang === 'id' 
              ? 'Gunakan akun yang telah diberikan oleh administrator Anda.' 
              : 'Please use the credentials provided by your administrator.'}
          </p>
        </div>

        <Suspense fallback={
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent"></div>
          </div>
        }>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}

