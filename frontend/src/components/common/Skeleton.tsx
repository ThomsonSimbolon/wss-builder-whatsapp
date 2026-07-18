import React from 'react';

type SkeletonProps = {
  className?: string;
  variant?: 'text' | 'rect' | 'circle';
  style?: React.CSSProperties;
};

export function Skeleton({ className = '', variant = 'rect', style }: SkeletonProps) {
  const variantClasses = {
    rect: 'rounded-md',
    text: 'h-4 rounded-sm',
    circle: 'rounded-full',
  };

  return (
    <div
      style={style}
      className={`animate-pulse bg-slate-200/80 dark:bg-slate-800/85 ${variantClasses[variant]} ${className}`}
    />
  );
}

// 1. Preset: Metrics Cards (Dashboard / Analytics)
export function CardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-xs flex items-center justify-between gap-3">
      <div className="flex-1 space-y-3">
        <Skeleton variant="text" className="h-3.5 w-20" />
        <Skeleton variant="text" className="h-7 w-12" />
      </div>
      <Skeleton variant="rect" className="h-10 w-10 shrink-0 rounded-lg" />
    </div>
  );
}

// 2. Preset: Users Table (5 columns)
export function UserTableRowSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-line/45 hover:bg-slate-50/50">
          <td className="px-5 py-4 w-12 text-center">
            <Skeleton variant="text" className="h-4 w-4 mx-auto" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-28" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-40" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="rect" className="h-5 w-16 rounded-full" />
          </td>
          <td className="px-5 py-4 text-right">
            <div className="flex items-center justify-end gap-2">
              <Skeleton variant="rect" className="h-8 w-8 rounded-md" />
              <Skeleton variant="rect" className="h-8 w-8 rounded-md" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

// 3. Preset: Sessions Table (7 columns)
export function SessionTableRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-line/45 hover:bg-slate-50/50">
          <td className="px-5 py-4 w-12 text-center">
            <Skeleton variant="text" className="h-4 w-4 mx-auto" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-28" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-40" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="rect" className="h-5 w-16 rounded-full" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-24" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-24" />
          </td>
          <td className="px-5 py-4 text-right">
            <div className="flex items-center justify-end">
              <Skeleton variant="rect" className="h-8 w-8 rounded-md" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

// 4. Preset: Tickets Table (8 columns)
export function TicketTableRowSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-line/45 hover:bg-slate-50/50">
          <td className="px-4 py-3 font-mono">
            <Skeleton variant="text" className="h-4 w-8" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-36" />
            <Skeleton variant="text" className="h-3 w-20 mt-1" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="rect" className="h-5 w-12 rounded-full" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="rect" className="h-5 w-14 rounded-full" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="rect" className="h-5 w-16 rounded-full" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-16" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-20" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-24" />
          </td>
        </tr>
      ))}
    </>
  );
}

// 5. Preset: Devices List Item
export function DeviceListItemSkeleton() {
  return (
    <div className="grid gap-4 px-5 py-4 lg:grid-cols-[1fr_auto] lg:items-center hover:bg-slate-50/50">
      <div className="flex items-start gap-3">
        <Skeleton variant="rect" className="h-10 w-10 shrink-0 rounded-md bg-accent/10 text-accent" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Skeleton variant="text" className="h-4.5 w-24" />
            <Skeleton variant="rect" className="h-4.5 w-14 rounded-full" />
          </div>
          <Skeleton variant="text" className="h-3 w-32 mt-1.5" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        <Skeleton variant="rect" className="h-9 w-14 rounded-md" />
        <Skeleton variant="rect" className="h-9 w-16 rounded-md" />
        <Skeleton variant="rect" className="h-9 w-18 rounded-md" />
      </div>
    </div>
  );
}

// 6. Preset: Quick Reply Card
export function QuickReplyCardSkeleton() {
  return (
    <div className="flex flex-col justify-between rounded-md border border-line bg-white p-4 shadow-sm space-y-4">
      <div>
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <Skeleton variant="text" className="h-3 w-6" />
            <Skeleton variant="rect" className="h-5 w-16 rounded border border-slate-100" />
          </div>
        </div>
        <Skeleton variant="text" className="h-4 w-full" />
        <Skeleton variant="text" className="h-4 w-4/5 mt-2" />
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line/60 pt-3 mt-4 shrink-0">
        <Skeleton variant="rect" className="h-8 w-14 rounded-md" />
        <Skeleton variant="rect" className="h-8 w-12 rounded-md" />
      </div>
    </div>
  );
}

// 7. Preset: Customers Table (6 columns)
export function CustomerTableRowSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-line/45 hover:bg-slate-50/50">
          <td className="px-5 py-4 w-12 text-center">
            <Skeleton variant="text" className="h-4 w-4 mx-auto" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-28" />
          </td>
          <td className="px-5 py-4 font-mono text-xs">
            <Skeleton variant="text" className="h-4 w-32" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="rect" className="h-5 w-24 rounded-full" />
          </td>
          <td className="px-5 py-4">
            <Skeleton variant="text" className="h-4 w-40" />
          </td>
          <td className="px-5 py-4 text-right">
            <div className="flex items-center justify-end">
              <Skeleton variant="rect" className="h-8 w-12 rounded-md" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

// 8. Preset: Audit Log Table (5 columns)
export function AuditLogTableRowSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-line/45 hover:bg-slate-50/50">
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-28" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-36" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-24" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-40" />
          </td>
          <td className="px-4 py-3">
            <Skeleton variant="text" className="h-4 w-20" />
          </td>
        </tr>
      ))}
    </>
  );
}

// 9. Preset: Message Template Card
export function TemplateCardSkeleton() {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3 items-center flex-1">
          <Skeleton variant="rect" className="h-9 w-9 shrink-0 rounded-md bg-accent/10" />
          <Skeleton variant="text" className="h-4 w-28" />
        </div>
        <div className="flex gap-1 shrink-0">
          <Skeleton variant="rect" className="h-7 w-7 rounded" />
          <Skeleton variant="rect" className="h-7 w-7 rounded" />
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton variant="text" className="h-3 w-full" />
        <Skeleton variant="text" className="h-3 w-5/6" />
      </div>
      <div className="flex justify-between items-center mt-2.5 pt-2 border-t border-line/40">
        <Skeleton variant="rect" className="h-5 w-16 rounded-full" />
        <Skeleton variant="text" className="h-3 w-16" />
      </div>
    </div>
  );
}

// 10. Preset: Team Card
export function TeamCardSkeleton() {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3 items-center flex-1">
          <Skeleton variant="rect" className="h-9 w-9 shrink-0 rounded-md bg-accent/10" />
          <Skeleton variant="text" className="h-4 w-24" />
        </div>
        <div className="flex gap-1 shrink-0">
          <Skeleton variant="rect" className="h-7 w-7 rounded" />
          <Skeleton variant="rect" className="h-7 w-7 rounded" />
        </div>
      </div>
      <Skeleton variant="text" className="h-3 w-5/6" />
      <div className="flex justify-between items-center mt-2 pt-2 border-t border-line/40">
        <Skeleton variant="rect" className="h-5 w-20 rounded-full" />
      </div>
    </div>
  );
}

// 11. Preset: Campaign List Item
export function CampaignListItemSkeleton() {
  return (
    <div className="p-5 flex flex-col gap-3 bg-white border-b border-line/45">
      <div className="flex items-center justify-between gap-3">
        <Skeleton variant="text" className="h-4.5 w-40" />
        <Skeleton variant="rect" className="h-5.5 w-16 rounded-full" />
      </div>
      <div className="flex items-center gap-2 text-xs text-ink/50 flex-wrap">
        <Skeleton variant="text" className="h-3 w-32" />
        <Skeleton variant="text" className="h-3 w-20" />
      </div>
      <div className="space-y-1.5 mt-1">
        <div className="flex items-center justify-between text-[10px] text-ink/50">
          <Skeleton variant="text" className="h-3 w-12" />
          <Skeleton variant="text" className="h-3 w-8" />
        </div>
        <Skeleton variant="rect" className="h-2 w-full rounded-full" />
      </div>
    </div>
  );
}

// 12. Preset: Inbox Sidebar Item
export function InboxSidebarItemSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 p-4 bg-white border-b border-line/45">
      <div className="flex items-center justify-between gap-2">
        <Skeleton variant="text" className="h-3.5 w-28" />
        <Skeleton variant="text" className="h-3 w-8" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Skeleton variant="text" className="h-3 w-32" />
        <Skeleton variant="circle" className="h-4 w-4 shrink-0" />
      </div>
      <div className="flex items-center gap-1.5 mt-1.5">
        <Skeleton variant="circle" className="h-3.5 w-3.5 shrink-0" />
        <Skeleton variant="text" className="h-3 w-20" />
      </div>
    </div>
  );
}

// 13. Preset: Chat Message List Loading
export function ChatMessageListSkeleton() {
  return (
    <div className="space-y-4 flex flex-col w-full">
      <div className="flex flex-col max-w-[60%] self-start space-y-1">
        <Skeleton variant="rect" className="h-10 w-48 rounded-lg rounded-tl-none bg-slate-200/60 dark:bg-slate-800/60" />
        <Skeleton variant="text" className="h-3 w-10 self-start" />
      </div>
      <div className="flex flex-col max-w-[60%] self-end space-y-1">
        <Skeleton variant="rect" className="h-14 w-60 rounded-lg rounded-tr-none bg-accent/15" />
        <Skeleton variant="text" className="h-3 w-10 self-end" />
      </div>
      <div className="flex flex-col max-w-[60%] self-start space-y-1">
        <Skeleton variant="rect" className="h-12 w-52 rounded-lg rounded-tl-none bg-slate-200/60 dark:bg-slate-800/60" />
        <Skeleton variant="text" className="h-3 w-10 self-start" />
      </div>
    </div>
  );
}
