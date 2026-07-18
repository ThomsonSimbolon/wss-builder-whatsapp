import { BarChart3 } from 'lucide-react';
import { ModulePlaceholder } from '@/components/common/ModulePlaceholder';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';

export default function AnalyticsPage() {
  return (
    <DashboardShell>
      <RoleGate>
        <div className="flex flex-col gap-6">
          <PageHeader eyebrow="Reports" title="Analytics" description="Fondasi analitik untuk campaign delivery rate, reply rate, device health, team KPI, response time, dan export report." />
          <ModulePlaceholder icon={BarChart3} title="Data analitik belum tersedia" description="M8 akan mengambil aggregate analytics dari backend dan menampilkan dashboard role-based." items={["Campaign analytics", "Device health", "Team KPI"]} />
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
