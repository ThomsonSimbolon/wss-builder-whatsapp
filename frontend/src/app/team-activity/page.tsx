'use client';

import { Activity, BarChart3, Clock, FileText, MessageSquare, Smartphone, Users, TrendingUp, Zap } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useGetCSAnalyticsQuery,
  useGetResponseTimeAnalyticsQuery,
  useGetDeviceAnalyticsQuery,
} from '@/store/api/analyticsApi';
import { useGetTeamsQuery } from '@/store/api/teamApi';
import { StickyNote } from 'lucide-react';
import type { CSAgentStats, ResponseTimeAnalytics, DeviceAnalytics } from '@/store/api/analyticsApi';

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
  const variantClasses = {
    default: 'text-ink',
    success: 'text-green-600',
    warning: 'text-amber-600',
    danger: 'text-red-600',
  };

  return (
    <div className="flex flex-col rounded-md border border-line bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/10 text-accent">
          <Icon size={20} />
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink/50">{label}</p>
          <p className={`text-xl font-bold ${variantClasses[variant]}`}>{value}</p>
          {subValue && <p className="text-xs text-ink/45">{subValue}</p>}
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

// ─── CS Performance Section ────────────────────────────────────────────────────

function CSPerformanceSection({ isHRD }: { isHRD: boolean }) {
  const { lang } = useTranslation();
  const { data: response, isLoading } = useGetCSAnalyticsQuery();
  const agents: CSAgentStats[] = response?.data ?? [];

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat statistik CS...' : 'Loading CS statistics...'} />;
  }

  if (!response || agents.length === 0) {
    return (
      <EmptyState
        message={lang === 'id' ? 'Belum ada data statistik CS Agent.' : 'No CS Agent statistics available.'}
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
      <div className="border-b border-line bg-surface px-5 py-4">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <Users size={16} className="text-accent" />
          {lang === 'id' ? 'Performa CS Agent' : 'CS Agent Performance'}
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-surface/50">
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
            {agents.map((agent: CSAgentStats) => (
              <tr key={agent.agentId} className="hover:bg-surface/50">
                <td className="px-4 py-3 font-medium text-ink">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-accent text-xs font-bold">
                      {agent.agentName?.charAt(0).toUpperCase() ?? '?'}
                    </div>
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

// ─── Response Time Overview ───────────────────────────────────────────────────

function ResponseTimeOverview() {
  const { lang } = useTranslation();
  const { data: response, isLoading } = useGetResponseTimeAnalyticsQuery();
  const data: ResponseTimeAnalytics | undefined = response?.data;

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat response time...' : 'Loading response time...'} />;
  }

  if (!data) {
    return <EmptyState message={lang === 'id' ? 'Belum ada data response time.' : 'No response time data.'} />;
  }

  function formatTime(seconds: number): string {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }

  return (
    <div className="rounded-md border border-line bg-white shadow-sm p-5">
      <h3 className="text-sm font-semibold text-ink flex items-center gap-2 mb-4">
        <Clock size={16} className="text-accent" />
        {lang === 'id' ? 'Ringkasan Response Time' : 'Response Time Summary'}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
          icon={Zap}
          label="P90"
          value={formatTime(data.p90Seconds)}
        />
        <MetricCard
          icon={MessageSquare}
          label={lang === 'id' ? 'Total Pesan' : 'Total Messages'}
          value={data.totalMessages.toLocaleString()}
        />
      </div>
    </div>
  );
}

// ─── Device Status Overview ───────────────────────────────────────────────────

function DeviceStatusOverview() {
  const { lang } = useTranslation();
  const { data: response, isLoading } = useGetDeviceAnalyticsQuery();
  const data: DeviceAnalytics | undefined = response?.data;

  if (isLoading) {
    return <LoadingState message={lang === 'id' ? 'Memuat status device...' : 'Loading device status...'} />;
  }

  if (!data) {
    return <EmptyState message={lang === 'id' ? 'Belum ada data device.' : 'No device data.'} />;
  }

  const connectedPercentage = data.totalDevices > 0
    ? Math.round((data.connectedCount / data.totalDevices) * 100)
    : 0;

  return (
    <div className="rounded-md border border-line bg-white shadow-sm p-5">
      <h3 className="text-sm font-semibold text-ink flex items-center gap-2 mb-4">
        <Smartphone size={16} className="text-accent" />
        {lang === 'id' ? 'Status Device' : 'Device Status'}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          icon={Smartphone}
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
          variant="danger"
        />
        <MetricCard
          icon={TrendingUp}
          label={lang === 'id' ? 'Disconnect Events' : 'Disconnect Events'}
          value={data.disconnectEvents}
          variant="warning"
        />
      </div>
    </div>
  );
}

// ─── HRD Notes Section ───────────────────────────────────────────────────────

function HRDNotesSection() {
  const { lang } = useTranslation();
  const { data: teamsData } = useGetTeamsQuery();

  return (
    <div className="rounded-md border border-line bg-white shadow-sm overflow-hidden">
      <div className="border-b border-line bg-surface px-5 py-4">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <StickyNote size={16} className="text-amber-500" />
          {lang === 'id' ? 'Catatan HRD' : 'HRD Notes'}
        </h3>
      </div>
      <div className="p-5">
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-500 mb-3">
            <StickyNote size={28} />
          </div>
          <p className="text-sm font-medium text-ink/70 mb-1">
            {lang === 'id' ? 'Catatan Internal HRD' : 'HRD Internal Notes'}
          </p>
          <p className="text-xs text-ink/50 max-w-sm">
            {lang === 'id'
              ? 'Kelola catatan internal untuk tim atau individu. Catatan bersifat privat untuk HRD.'
              : 'Manage internal notes for teams or individuals. Notes are private to HRD.'}
          </p>
          <a
            href="/teams"
            className="mt-4 flex items-center gap-2 rounded-md bg-amber-50 border border-amber-200 px-4 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition-colors"
          >
            <FileText size={14} />
            {lang === 'id' ? 'Kelola Catatan di Daftar Tim' : 'Manage Notes in Teams'}
          </a>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function TeamActivityPage() {
  const { lang } = useTranslation();
  const isHRD = false; // Will be determined by RoleGate

  return (
    <DashboardShell>
      <RoleGate>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={lang === 'id' ? 'Monitoring' : 'Monitoring'}
            title={lang === 'id' ? 'Aktivitas Tim' : 'Team Activity'}
            description={
              lang === 'id'
                ? 'Pantau performa CS, response time, dan status device secara real-time.'
                : 'Monitor CS performance, response time, and device status in real-time.'
            }
          />

          {/* Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              icon={Users}
              label={lang === 'id' ? 'Total CS Agent' : 'Total CS Agents'}
              value="—" // Will be populated from API
              subValue={lang === 'id' ? 'Lihat detail di bawah' : 'See details below'}
            />
            <MetricCard
              icon={MessageSquare}
              label={lang === 'id' ? 'Pesan Hari Ini' : 'Messages Today'}
              value="—" // Will be populated from API
              variant="success"
            />
            <MetricCard
              icon={Clock}
              label={lang === 'id' ? 'Avg Response' : 'Avg Response'}
              value="—" // Will be populated from API
            />
            <MetricCard
              icon={Smartphone}
              label={lang === 'id' ? 'Device Aktif' : 'Active Devices'}
              value="—" // Will be populated from API
              variant="success"
            />
          </div>

          {/* Device Status Overview */}
          <DeviceStatusOverview />

          {/* Response Time Overview */}
          <ResponseTimeOverview />

          {/* CS Performance Section */}
          <CSPerformanceSection isHRD={isHRD} />

          {/* HRD Notes Section - Only for HRD */}
          {isHRD && <HRDNotesSection />}
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
