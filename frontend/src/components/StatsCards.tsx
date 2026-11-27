"use client";

import {
  CheckCircle2,
  ClipboardList,
  Megaphone,
  PhoneCall,
  PhoneForwarded,
  Star,
} from "lucide-react";
import type { DashboardStats } from "@/lib/types";

interface StatsCardsProps {
  stats: DashboardStats | null;
}

export function StatsCards({ stats }: StatsCardsProps) {
  const cards = [
    {
      label: "Total Lab Visits",
      value: stats?.total_visits ?? 0,
      sub: "Logged at reception",
      icon: ClipboardList,
      accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400",
    },
    {
      label: "Follow-Up Queued",
      value: stats?.followup_queued ?? 0,
      sub: "Routed to Executive Team",
      icon: PhoneForwarded,
      accent: "bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400",
    },
    {
      label: "Pending Executive Calls",
      value: stats?.pending_followups ?? 0,
      sub: "Awaiting feedback call",
      icon: PhoneCall,
      accent: "bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400",
      highlight: (stats?.pending_followups ?? 0) > 0,
    },
    {
      label: "Completed Calls",
      value: stats?.completed_followups ?? 0,
      sub:
        stats?.average_rating !== null && stats?.average_rating !== undefined
          ? `Avg rating ${stats.average_rating} / 5`
          : "No ratings yet",
      icon: stats?.average_rating ? Star : CheckCircle2,
      accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400",
    },
    {
      label: "Marketing Leads",
      value: stats?.marketing_leads ?? 0,
      sub: "Warm, hot & converted",
      icon: Megaphone,
      accent: "bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`rounded-2xl border bg-white p-5 shadow-xs transition dark:bg-slate-900 ${
              card.highlight
                ? "border-amber-300 ring-2 ring-amber-100 dark:border-amber-700 dark:ring-amber-900/40"
                : "border-slate-200/80 dark:border-slate-800"
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {card.value}
                </p>
              </div>
              <div className={`rounded-xl p-2.5 ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
          </div>
        );
      })}
    </div>
  );
}
