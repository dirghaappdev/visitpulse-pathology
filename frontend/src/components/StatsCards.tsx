"use client";

import type { DashboardStats } from "@/lib/types";

interface StatsCardsProps {
  stats: DashboardStats | null;
}

export function StatsCards({ stats }: StatsCardsProps) {
  const items = [
    {
      label: "Total Visits",
      value: stats?.total_visits ?? 0,
      sub: "Reception log",
    },
    {
      label: "Follow-Up Queued",
      value: stats?.followup_queued ?? 0,
      sub: "Executive team",
    },
    {
      label: "Pending Calls",
      value: stats?.pending_followups ?? 0,
      sub: "Awaiting call",
      dot: (stats?.pending_followups ?? 0) > 0,
    },
    {
      label: "Completed Calls",
      value: stats?.completed_followups ?? 0,
      sub:
        stats?.average_rating !== null && stats?.average_rating !== undefined
          ? `Avg ${stats.average_rating}/5 ★`
          : "No ratings",
    },
    {
      label: "Marketing Leads",
      value: stats?.marketing_leads ?? 0,
      sub: "Warm / hot / won",
      spanTwoOnMobile: true,
    },
  ];

  return (
    <section
      aria-label="Summary overview"
      className="cursor-default select-none overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60"
    >
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200/70 dark:divide-slate-800 sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
        {items.map((item) => (
          <div
            key={item.label}
            className={`px-3 py-2 sm:px-4 sm:py-3 ${
              item.spanTwoOnMobile ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <div className="flex items-center gap-1.5">
              {item.dot && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
              )}
              <p className="truncate text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {item.label}
              </p>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 sm:text-2xl">
                {item.value}
              </span>
              <span className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                {item.sub}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
