'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAppSelector } from '@/store/hooks';

type RoleGateProps = {
  children: ReactNode;
  allowedRoles?: ('admin' | 'cs' | 'marketing' | 'hrd')[];
  fallback?: ReactNode;
};

export function RoleGate({ children, allowedRoles, fallback }: RoleGateProps) {
  const router   = useRouter();
  const pathname  = usePathname();
  const { accessToken, user, isBootstrapping } = useAppSelector((state) => state.auth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Redirect to login ONLY after mount + bootstrap complete + still no token.
  // Encode the current path as returnUrl so the user lands back here after login.
  useEffect(() => {
    if (mounted && !isBootstrapping && !accessToken) {
      if (pathname && pathname !== '/' && pathname !== '/dashboard') {
        const returnUrl = encodeURIComponent(pathname);
        router.push(`/login?returnUrl=${returnUrl}`);
      } else {
        router.push('/login');
      }
    }
  }, [mounted, isBootstrapping, accessToken, router, pathname]);

  // Show spinner while hydrating or while silent refresh is in progress
  if (!mounted || isBootstrapping) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent"></div>
      </div>
    );
  }

  // Not logged in — redirect is already in flight
  if (!accessToken || !user) {
    return null;
  }

  // Role check
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (fallback) {
      return <>{fallback}</>;
    }

    return (
      <div className="flex min-h-[500px] flex-col items-center justify-center px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-600 shadow-sm border border-red-100">
          <ShieldAlert size={32} />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-ink">Akses Ditolak (403)</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-ink/65">
          Akun Anda (<span className="font-medium text-ink">{user.email}</span>) dengan peran{' '}
          <span className="font-semibold capitalize text-accent">{user.role}</span> tidak memiliki
          hak akses untuk membuka halaman ini.
        </p>
        <div className="mt-8 flex flex-wrap gap-3 justify-center">
          <Link
            href="/dashboard"
            className="flex h-10 items-center justify-center rounded-md bg-accent px-5 text-sm font-medium text-white hover:bg-accent/90 transition-colors shadow-sm"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
