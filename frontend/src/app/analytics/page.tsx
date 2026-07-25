'use client';

import {
  Activity,
  BarChart3,
  Cpu,
  Globe,
  Mail,
  MessageSquare,
  Phone,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useGetDeviceAnalyticsQuery,
  useGetCSAnalyticsQuery,
  useGetResponseTimeAnalyticsQuery,
  useGetCampaignAnalyticsQuery,
} from '@/store/api/analyticsApi';
import type {
  CampaignAnalytics,
  CSAgentStats,
  DeviceAnalytics,
  ResponseTimeAnalytics,
} from '@/store/api/analyticsApi';

// ─── Tab Types ─────────────────────────────────────────────────────────────────

type Tab = 'device' | 'cs' | 'response' | 'campaign';

// ─── Helper Components ────────────────────────────────────────────────────────

function MetricCard({
  icon: Icon,
  label,
  value,
  subValue,
  variant = 'default',
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  subValue?: string;
  variant?: 'default' | 'success' | 'warning' | 'danger';
}) {
  const styles = {
    default: {
      border: 'hover:border-accent/45',
      topLine: 'bg-gradient-to-r from-accent/80 to-accent',
      iconBox: 'bg-gradient-to-br from-accent/80 to-accent text-white shadow-sm shadow-accent/15 dark:shadow-none',
      valText: 'text-ink',
    },
    success: {
      border: 'hover:border-emerald-500/40',
      topLine: 'bg-gradient-to-r from-emerald-400 to-emerald-500',
      iconBox: 'bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-sm shadow-emerald-100 dark:shadow-none',
      valText: 'text-emerald-600 dark:text-emerald-400',
    },
    warning: {
      border: 'hover:border-amber-500/40',
      topLine: 'bg-gradient-to-r from-amber-400 to-amber-500',
      iconBox: 'bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-sm shadow-amber-100 dark:shadow-none',
      valText: 'text-amber-600 dark:text-amber-400',
    },
    danger: {
      border: 'hover:border-red-500/40',
      topLine: 'bg-gradient-to-r from-red-400 to-red-500',
      iconBox: 'bg-gradient-to-br from-red-400 to-red-600 text-white shadow-sm shadow-red-100 dark:shadow-none',
      valText: 'text-red-600 dark:text-red-400',
    },
  };

  const currentStyle = styles[variant];

  return (
    <div className={`group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${currentStyle.border}`}>
      <div className={`absolute top-0 left-0 w-full h-[4px] ${currentStyle.topLine}`} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">{label}</p>
          <p className={`mt-2 text-2xl font-extrabold tracking-tight ${currentStyle.valText}`}>{value}</p>
          {subValue && (
            <p className="mt-1 text-xs font-semibold text-ink/60">{subValue}</p>
          )}
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-300 group-hover:scale-110 ${currentStyle.iconBox}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

function LoadingState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center rounded-md border border-line bg-white py-12">
      <p className="text-sm text-ink/60">{message}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center rounded-md border border-line bg-white py-12">
      <p className="text-sm text-ink/45">{message}</p>
    </div>
  );
}

// ─── Device Tab ────────────────────────────────────────────────────────────────

function DeviceTab({ data, isLoading }: { data?: DeviceAnalytics; isLoading: boolean }) {
  const { lang } = useTranslation();

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat statistik device...' : 'Loading device statistics...'} />;
  }

  if (!data) {
    return <EmptyState message={lang === 'id' ? 'Belum ada data device.' : 'No device data available.'} />;
  }

  const connectedPercentage = data.totalDevices > 0
    ? Math.round((data.connectedCount / data.totalDevices) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          icon={Cpu}
          label={lang === 'id' ? 'Total Device' : 'Total Devices'}
          value={data.totalDevices}
        />
        <MetricCard
          icon={Activity}
          label={lang === 'id' ? 'Terhubung' : 'Connected'}
          value={data.connectedCount}
          subValue={`${connectedPercentage}%`}
          variant="success"
        />
        <MetricCard
          icon={Zap}
          label={lang === 'id' ? 'Terputus' : 'Disconnected'}
          value={data.disconnectedCount}
          subValue={lang === 'id' ? 'Tidak aktif' : 'Inactive'}
          variant="danger"
        />
        <MetricCard
          icon={TrendingUp}
          label={lang === 'id' ? 'Uptime' : 'Uptime'}
          value={`${data.uptimePercentage}%`}
          variant={data.uptimePercentage >= 90 ? 'success' : data.uptimePercentage >= 70 ? 'warning' : 'danger'}
        />
      </div>

      <div className="group relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md hover:border-amber-500/40">
        <div className="absolute top-0 left-0 w-full h-[4px] bg-gradient-to-r from-amber-400 to-amber-500" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Disconnect Events' : 'Disconnect Events'}
            </p>
            <p className="mt-2 text-2xl font-extrabold tracking-tight text-amber-600 dark:text-amber-400">{data.disconnectEvents}</p>
            <p className="mt-1 text-xs font-semibold text-ink/60">
              {lang === 'id' ? 'Total pemutusan koneksi' : 'Total disconnection events'}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md shadow-amber-100 dark:shadow-none transition-all duration-300 group-hover:scale-110">
            <Phone size={22} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── CS Agent Tab ─────────────────────────────────────────────────────────────

function CSTab({ data, isLoading }: { data?: CSAgentStats[]; isLoading: boolean }) {
  const { lang } = useTranslation();

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat statistik CS...' : 'Loading CS statistics...'} />;
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        message={
          lang === 'id'
            ? 'Belum ada data statistik CS Agent.'
            : 'No CS Agent statistics available.'
        }
      />
    );
  }

  function formatTime(seconds: number): string {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }

  return (
    <div className="rounded-md border border-line bg-white shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-surface">
              <th className="px-4 py-3 text-left font-semibold text-ink/70">
                {lang === 'id' ? 'Nama Agent' : 'Agent Name'}
              </th>
              <th className="px-4 py-3 text-center font-semibold text-ink/70">
                {lang === 'id' ? 'Total' : 'Total'}
              </th>
              <th className="px-4 py-3 text-center font-semibold text-ink/70">
                {lang === 'id' ? 'Resolved' : 'Resolved'}
              </th>
              <th className="px-4 py-3 text-center font-semibold text-ink/70">
                {lang === 'id' ? 'Open' : 'Open'}
              </th>
              <th className="px-4 py-3 text-center font-semibold text-ink/70">
                {lang === 'id' ? 'Avg Response' : 'Avg Response'}
              </th>
              <th className="px-4 py-3 text-center font-semibold text-ink/70">
                {lang === 'id' ? 'Resolution Rate' : 'Resolution Rate'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.map((agent) => (
              <tr key={agent.agentId} className="hover:bg-surface/50">
                <td className="px-4 py-3 font-medium text-ink">
                  <div className="flex items-center gap-2">
                    <Users size={16} className="text-ink/40" />
                    {agent.agentName}
                  </div>
                </td>
                <td className="px-4 py-3 text-center text-ink/70">
                  {agent.totalConversations}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 border border-green-100">
                    {agent.resolvedCount}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 border border-blue-100">
                    {agent.openCount}
                  </span>
                </td>
                <td className="px-4 py-3 text-center text-ink/70">
                  {formatTime(agent.avgResponseTimeSeconds)}
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium border ${
                      agent.resolutionRate >= 80
                        ? 'bg-green-50 text-green-700 border-green-100'
                        : agent.resolutionRate >= 50
                        ? 'bg-amber-50 text-amber-700 border-amber-100'
                        : 'bg-red-50 text-red-700 border-red-100'
                    }`}
                  >
                    {agent.resolutionRate.toFixed(1)}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Response Time Tab ─────────────────────────────────────────────────────────

function ResponseTimeTab({ data, isLoading }: { data?: ResponseTimeAnalytics; isLoading: boolean }) {
  const { lang } = useTranslation();

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat statistik response time...' : 'Loading response time statistics...'} />;
  }

  if (!data) {
    return <EmptyState message={lang === 'id' ? 'Belum ada data response time.' : 'No response time data available.'} />;
  }

  function formatTime(seconds: number): string {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }

  // Get last 7 days of trend data
  const trendData = data.dailyTrend.slice(-7);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          icon={TrendingUp}
          label={lang === 'id' ? 'Rata-rata' : 'Average'}
          value={formatTime(data.avgSeconds)}
        />
        <MetricCard
          icon={BarChart3}
          label={lang === 'id' ? 'Median' : 'Median'}
          value={formatTime(data.medianSeconds)}
        />
        <MetricCard
          icon={Activity}
          label="P90"
          value={formatTime(data.p90Seconds)}
        />
        <MetricCard
          icon={Zap}
          label="P95"
          value={formatTime(data.p95Seconds)}
        />
        <MetricCard
          icon={MessageSquare}
          label={lang === 'id' ? 'Total Pesan' : 'Total Messages'}
          value={data.totalMessages.toLocaleString()}
        />
      </div>

      {/* Daily Trend Table */}
      {trendData.length > 0 && (
        <div className="rounded-md border border-line bg-white shadow-sm overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <h3 className="text-sm font-semibold text-ink">
              {lang === 'id' ? 'Tren Harian (7 Hari Terakhir)' : 'Daily Trend (Last 7 Days)'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface">
                  <th className="px-4 py-3 text-left font-semibold text-ink/70">
                    {lang === 'id' ? 'Tanggal' : 'Date'}
                  </th>
                  <th className="px-4 py-3 text-center font-semibold text-ink/70">
                    {lang === 'id' ? 'Jumlah Pesan' : 'Message Count'}
                  </th>
                  <th className="px-4 py-3 text-center font-semibold text-ink/70">
                    {lang === 'id' ? 'Avg Response' : 'Avg Response'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {trendData.map((day, idx) => (
                  <tr key={idx} className="hover:bg-surface/50">
                    <td className="px-4 py-3 font-medium text-ink">
                      {new Date(day.date).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-center text-ink/70">{day.count}</td>
                    <td className="px-4 py-3 text-center text-ink/70">{formatTime(day.avgSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Campaign Tab ──────────────────────────────────────────────────────────────

function CampaignTab({ data, isLoading }: { data?: CampaignAnalytics; isLoading: boolean }) {
  const { lang } = useTranslation();

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat statistik campaign...' : 'Loading campaign statistics...'} />;
  }

  if (!data) {
    return <EmptyState message={lang === 'id' ? 'Belum ada data campaign.' : 'No campaign data available.'} />;
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          icon={Mail}
          label={lang === 'id' ? 'Total Campaign' : 'Total Campaigns'}
          value={data.totalCampaigns}
        />
        <MetricCard
          icon={Activity}
          label={lang === 'id' ? 'Aktif' : 'Active'}
          value={data.activeCampaigns}
          variant="success"
        />
        <MetricCard
          icon={Globe}
          label={lang === 'id' ? 'Terkirim' : 'Total Sent'}
          value={data.totalSent.toLocaleString()}
        />
        <MetricCard
          icon={Phone}
          label={lang === 'id' ? 'Gagal' : 'Failed'}
          value={data.totalFailed.toLocaleString()}
          variant="danger"
        />
        <MetricCard
          icon={TrendingUp}
          label={lang === 'id' ? 'Delivery Rate' : 'Delivery Rate'}
          value={`${data.deliveryRate.toFixed(1)}%`}
          variant={data.deliveryRate >= 90 ? 'success' : data.deliveryRate >= 70 ? 'warning' : 'danger'}
        />
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('device');
  const { lang, t: trans } = useTranslation();

  // RTK Query hooks
  const { data: deviceData, isLoading: loadingDevice } = useGetDeviceAnalyticsQuery();
  const { data: csData, isLoading: loadingCS } = useGetCSAnalyticsQuery();
  const { data: responseData, isLoading: loadingResponse } = useGetResponseTimeAnalyticsQuery();
  const { data: campaignData, isLoading: loadingCampaign } = useGetCampaignAnalyticsQuery();

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'device', label: 'Device', icon: Cpu },
    { key: 'cs', label: 'CS Agent', icon: Users },
    { key: 'response', label: 'Response Time', icon: TrendingUp },
    { key: 'campaign', label: 'Campaign', icon: Mail },
  ];

  const tabLabels: Record<Tab, string> = {
    device: lang === 'id' ? 'Device' : 'Device',
    cs: lang === 'id' ? 'CS Agent' : 'CS Agent',
    response: lang === 'id' ? 'Response Time' : 'Response Time',
    campaign: lang === 'id' ? 'Campaign' : 'Campaign',
  };

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'hrd']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow="Reports"
            title={lang === 'id' ? 'Analytics' : 'Analytics'}
            description={
              lang === 'id'
                ? 'Fondasi analitik untuk campaign delivery rate, reply rate, device health, team KPI, response time.'
                : 'Analytics foundation for campaign delivery rate, reply rate, device health, team KPI, response time.'
            }
          />

          {/* Tab Navigation */}
          <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden">
            <div className="flex overflow-x-auto border-b border-line">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    activeTab === tab.key
                      ? 'border-b-2 border-accent text-accent'
                      : 'text-ink/60 hover:text-ink hover:bg-surface'
                  }`}
                >
                  <tab.icon size={16} />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="p-5">
              {activeTab === 'device' && <DeviceTab data={deviceData?.data} isLoading={loadingDevice} />}
              {activeTab === 'cs' && <CSTab data={csData?.data} isLoading={loadingCS} />}
              {activeTab === 'response' && <ResponseTimeTab data={responseData?.data} isLoading={loadingResponse} />}
              {activeTab === 'campaign' && <CampaignTab data={campaignData?.data} isLoading={loadingCampaign} />}
            </div>
          </div>
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
