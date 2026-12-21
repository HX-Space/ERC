import { cn } from "@/lib/format";

/** A grey placeholder block that pulses while a page loads. */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-[6px] bg-surface-2", className)} />;
}

function Head({ actions = 0 }: { actions?: number }) {
  return (
    <header className="page-head">
      <div className="min-w-0 flex-1 space-y-2">
        <Bone className="h-7 w-44" />
        <Bone className="h-4 w-72 max-w-full" />
      </div>
      {actions ? (
        <div className="flex items-center gap-2">
          {Array.from({ length: actions }, (_, i) => (
            <Bone key={i} className="h-9 w-32" />
          ))}
        </div>
      ) : null}
    </header>
  );
}

function Kpis({ count = 4 }: { count?: number }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-line bg-line",
        count === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4",
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-2.5 bg-surface px-5 py-4">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-7 w-14" />
          <Bone className="h-3 w-36 max-w-full" />
        </div>
      ))}
    </div>
  );
}

function Table({ rows = 8, cols = 5, toolbar = true }: { rows?: number; cols?: number; toolbar?: boolean }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius)] border border-line">
      {toolbar ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <Bone className="h-9 w-64 max-w-full" />
          <Bone className="h-9 w-32" />
        </div>
      ) : null}
      <div className="divide-y divide-line">
        <div className="flex gap-4 px-4 py-3">
          {Array.from({ length: cols }, (_, i) => (
            <Bone key={i} className="h-3 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: cols }, (_, c) => (
              <Bone key={c} className={cn("h-4 flex-1", c === 0 && "max-w-[40%]")} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Block({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3 rounded-[var(--radius)] border border-line p-5", className)}>
      <Bone className="h-4 w-40" />
      <Bone className="h-3 w-full" />
      <Bone className="h-3 w-11/12" />
      <Bone className="h-3 w-4/5" />
      <Bone className="h-24 w-full" />
    </div>
  );
}

/* ---------- One skeleton per page, shaped like the page it stands in for ---------- */

export function DashboardSkeleton() {
  return (
    <>
      <Head actions={2} />
      <Kpis />
      <div className="grid gap-6 xl:grid-cols-3">
        <Block className="xl:col-span-2" />
        <Block />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Block className="xl:col-span-2" />
        <Block />
      </div>
    </>
  );
}

export function MeetingsSkeleton() {
  return (
    <>
      <Head actions={1} />
      <Block />
      <Table cols={6} />
    </>
  );
}

export function FollowupsSkeleton() {
  return (
    <>
      <Head />
      <div className="flex gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Bone key={i} className="h-8 w-24" />
        ))}
      </div>
      <Table cols={6} toolbar={false} />
    </>
  );
}

export function HistorySkeleton() {
  return (
    <>
      <Head />
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-3 rounded-[var(--radius)] border border-line p-4">
          <Bone className="h-9 w-full" />
          <div className="grid grid-cols-2 gap-2">
            <Bone className="h-9" />
            <Bone className="h-9" />
          </div>
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="space-y-1.5 py-1.5">
              <Bone className="h-4 w-40" />
              <Bone className="h-3 w-24" />
            </div>
          ))}
        </div>
        <div className="space-y-6">
          <Block />
          <Block />
        </div>
      </div>
    </>
  );
}

export function DirectorySkeleton() {
  return (
    <>
      <Head />
      <Table cols={6} rows={10} />
    </>
  );
}

export function AnalyticsSkeleton() {
  return (
    <>
      <Head />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Bone key={i} className="h-9 w-36" />
        ))}
      </div>
      <Kpis />
      <div className="grid gap-6 xl:grid-cols-2">
        <Block />
        <Block />
      </div>
    </>
  );
}

export function FeedbackSkeleton() {
  return (
    <>
      <Head actions={1} />
      <Kpis count={3} />
      <Table cols={5} toolbar={false} />
    </>
  );
}

export function AdminSkeleton() {
  return (
    <>
      <Head />
      <Bone className="h-12 w-full" />
      <Table cols={5} />
    </>
  );
}

/** The skeleton for a sidebar destination, so a click shows it at once. */
export const SKELETON_FOR: Record<string, () => React.ReactElement> = {
  "/dashboard": DashboardSkeleton,
  "/meetings": MeetingsSkeleton,
  "/follow-ups": FollowupsSkeleton,
  "/violations": FollowupsSkeleton,
  "/employees": HistorySkeleton,
  "/directory": DirectorySkeleton,
  "/analytics": AnalyticsSkeleton,
  "/feedback": FeedbackSkeleton,
  "/admin": AdminSkeleton,
};
