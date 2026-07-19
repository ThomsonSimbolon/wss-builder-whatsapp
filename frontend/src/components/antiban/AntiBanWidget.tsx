'use client';

import { Shield, AlertTriangle, AlertCircle, CheckCircle, Info } from 'lucide-react';
import { useGetAntiBanOverviewQuery } from '@/store/api/antibanApi';
import { Skeleton } from '@/components/common/Skeleton';

export function AntiBanWidget() {
  const { data: overviewRes, isLoading, isError } = useGetAntiBanOverviewQuery();
  const overview = overviewRes?.data;

  if (isLoading) {
    return (
      <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="h-5 w-5 text-accent animate-pulse" />
          <h3 className="font-semibold text-ink">Anti-Ban Status</h3>
        </div>
        <Skeleton variant="rect" className="h-20 w-full rounded-lg" />
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="h-5 w-5 text-accent" />
          <h3 className="font-semibold text-ink">Anti-Ban Status</h3>
        </div>
        <p className="text-sm text-ink/60">Unable to load anti-ban status</p>
      </div>
    );
  }

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'low':
        return 'text-accent bg-accent/10 dark:bg-accent/20 border-accent/30 dark:border-accent/55';
      case 'medium':
        return 'text-amber-600 bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800';
      case 'high':
        return 'text-orange-600 bg-orange-50 dark:bg-orange-950/30 border-orange-300 dark:border-orange-850';
      case 'critical':
        return 'text-red-600 bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800';
      default:
        return 'text-slate-600 bg-slate-50 dark:bg-slate-900/30 border-slate-300 dark:border-slate-800';
    }
  };

  const getRiskBadgeStyle = (risk: string) => {
    switch (risk) {
      case 'low':
        return 'bg-accent text-white';
      case 'medium':
        return 'bg-amber-600 text-white dark:bg-amber-700';
      case 'high':
        return 'bg-orange-600 text-white dark:bg-orange-700';
      case 'critical':
        return 'bg-red-600 text-white dark:bg-red-700';
      default:
        return 'bg-slate-600 text-white dark:bg-slate-700';
    }
  };

  const getProgressColor = (risk: string) => {
    switch (risk) {
      case 'low':
        return 'bg-accent';
      case 'medium':
        return 'bg-amber-500';
      case 'high':
        return 'bg-orange-500';
      case 'critical':
        return 'bg-red-500';
      default:
        return 'bg-slate-500';
    }
  };

  const getRiskIcon = (risk: string) => {
    switch (risk) {
      case 'low':
        return <CheckCircle className="h-3.5 w-3.5" />;
      case 'medium':
      case 'high':
        return <AlertTriangle className="h-3.5 w-3.5" />;
      case 'critical':
        return <AlertCircle className="h-3.5 w-3.5" />;
      default:
        return <Shield className="h-3.5 w-3.5" />;
    }
  };

  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
      <div className="flex items-center justify-between border-b border-line/60 pb-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-accent/80 text-white shadow-sm shadow-accent/20 dark:shadow-none">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-ink">Proteksi Anti-Ban</h3>
            <p className="text-[11px] text-ink/50 leading-none mt-0.5">Pemantauan batas pesan harian</p>
          </div>
        </div>
        <span className="rounded-full bg-accent/10 text-accent px-2.5 py-1 text-xs font-bold">
          {overview.total_devices} Perangkat
        </span>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        <div className="flex flex-col items-center rounded-xl border border-accent/20 dark:border-accent/40 bg-accent/5 p-2.5 transition-all duration-200 hover:scale-[1.02] shadow-xs">
          <span className="text-2xl font-black text-accent">{overview.safe_devices}</span>
          <span className="text-[10px] font-bold text-accent uppercase tracking-wider mt-0.5">Aman</span>
        </div>
        <div className="flex flex-col items-center rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/15 p-2.5 transition-all duration-200 hover:scale-[1.02] shadow-xs">
          <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{overview.warning_devices}</span>
          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-500 uppercase tracking-wider mt-0.5">Siaga</span>
        </div>
        <div className="flex flex-col items-center rounded-xl border border-red-200 dark:border-red-800 bg-red-50/60 dark:bg-red-950/15 p-2.5 transition-all duration-200 hover:scale-[1.02] shadow-xs">
          <span className="text-2xl font-black text-red-600 dark:text-red-400">{overview.critical_devices}</span>
          <span className="text-[10px] font-bold text-red-700 dark:text-red-500 uppercase tracking-wider mt-0.5">Kritis</span>
        </div>
      </div>

      {/* Device List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold text-ink/40 tracking-wider uppercase px-0.5">
          <span>Daftar Perangkat</span>
          <span>Batas Penggunaan</span>
        </div>
        {overview.devices.length > 0 ? (
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
            {overview.devices.map((device) => {
              const borderRiskClass = getRiskColor(device.risk_level);
              return (
                <div
                  key={device.device_id}
                  className="group rounded-xl border border-line bg-white dark:bg-slate-900/50 p-4 text-sm transition-all duration-200 hover:border-accent hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full border ${borderRiskClass}`}>
                        {getRiskIcon(device.risk_level)}
                      </span>
                      <div>
                        <p className="font-bold text-ink group-hover:text-accent transition-colors">{device.device_name}</p>
                        <p className="text-[11px] text-ink/50">
                          ID: #{device.device_id}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className={`rounded px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${getRiskBadgeStyle(device.risk_level)}`}>
                        {device.risk_level}
                      </span>
                    </div>
                  </div>

                  {/* Limit Usage Info */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink/70">
                        Pesan Terkirim: <strong className="text-ink font-bold">{device.daily_sent}</strong> / {device.daily_limit}
                      </span>
                      <span className="font-mono text-ink/75 font-bold">
                        {device.usage_percent.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-line/30 dark:bg-slate-800/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ease-out ${getProgressColor(device.risk_level)}`}
                        style={{ width: `${Math.min(device.usage_percent, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line p-6 text-center">
            <Info className="h-8 w-8 text-ink/30 mb-2" />
            <p className="text-xs text-ink/50">
              Belum ada perangkat terhubung. Silakan tambahkan perangkat baru.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
