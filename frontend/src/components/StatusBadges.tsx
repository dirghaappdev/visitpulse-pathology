"use client";

import { Star } from "lucide-react";
import type { FollowUpStatus, MarketingInterest } from "@/lib/types";

const FOLLOWUP_STYLES: Record<FollowUpStatus, { label: string; className: string }> = {
  not_required: {
    label: "No Follow-Up",
    className:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  pending: {
    label: "Pending Call",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  },
  no_answer: {
    label: "No Answer",
    className:
      "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70",
  },
  scheduled: {
    label: "Callback Scheduled",
    className:
      "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
  },
  completed: {
    label: "Call Completed",
    className:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  },
};

const MARKETING_STYLES: Record<MarketingInterest, { label: string; className: string }> = {
  none: {
    label: "No Lead",
    className:
      "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
  warm: {
    label: "Warm Lead",
    className:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70",
  },
  hot: {
    label: "Hot Lead",
    className:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
  },
  converted: {
    label: "Converted",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  },
};

export function FollowUpBadge({ status }: { status: FollowUpStatus }) {
  const cfg = FOLLOWUP_STYLES[status] || FOLLOWUP_STYLES.not_required;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

export function MarketingBadge({ interest }: { interest: MarketingInterest }) {
  const cfg = MARKETING_STYLES[interest] || MARKETING_STYLES.none;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

export function RatingStars({ rating }: { rating: number | null }) {
  if (!rating) {
    return <span className="text-xs text-slate-400 dark:text-slate-500">Not rated</span>;
  }
  return (
    <div className="inline-flex items-center gap-0.5" title={`${rating} / 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`h-3.5 w-3.5 ${
            star <= rating
              ? "fill-amber-400 text-amber-400"
              : "text-slate-300 dark:text-slate-600"
          }`}
        />
      ))}
    </div>
  );
}
