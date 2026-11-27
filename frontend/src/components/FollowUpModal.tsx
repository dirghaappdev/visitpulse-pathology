"use client";

import { useEffect, useState } from "react";
import { History, Lightbulb, MessageSquareText, PhoneCall, Star, X } from "lucide-react";
import { fetchVisitMarketingInsights, updateFollowUp } from "@/lib/api";
import { FollowUpBadge, MarketingBadge, RatingStars } from "./StatusBadges";
import type {
  FollowUpStatus,
  Handler,
  MarketingInsights,
  MarketingInterest,
  Visit,
} from "@/lib/types";

interface FollowUpModalProps {
  visit: Visit;
  handlers: Handler[];
  onClose: () => void;
  onUpdated: (visit: Visit) => void;
}

export function FollowUpModal({ visit, handlers, onClose, onUpdated }: FollowUpModalProps) {
  const [followupStatus, setFollowupStatus] = useState<FollowUpStatus>(
    visit.followup_status === "not_required" ? "completed" : visit.followup_status
  );
  const [assignedExecutive, setAssignedExecutive] = useState(visit.assigned_executive || "");
  const [incrementAttempt, setIncrementAttempt] = useState(true);
  const [satisfactionRating, setSatisfactionRating] = useState<number>(
    visit.satisfaction_rating || 5
  );
  const [includeRating, setIncludeRating] = useState(visit.satisfaction_rating !== null);
  const [customerFeedback, setCustomerFeedback] = useState(visit.customer_feedback || "");
  const [marketingInterest, setMarketingInterest] = useState<MarketingInterest>(
    visit.marketing_interest || "none"
  );
  const [marketingNotes, setMarketingNotes] = useState(visit.marketing_notes || "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [insights, setInsights] = useState<MarketingInsights | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchVisitMarketingInsights(visit.id)
      .then((data) => {
        if (!cancelled) setInsights(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visit.id]);

  function applyPitch(pitch: string) {
    setMarketingNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return pitch;
      if (trimmed.includes(pitch)) return prev;
      return `${trimmed}; ${pitch}`;
    });
  }

  const activeHandlers = handlers.filter((h) => h.is_active);
  const hasCurrentInList =
    !assignedExecutive || activeHandlers.some((h) => h.name === assignedExecutive);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const handlerName = assignedExecutive.trim();
    if (!handlerName) {
      setError("Please select a handler / executive before saving call or feedback.");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateFollowUp(visit.id, {
        followup_status: followupStatus,
        assigned_executive: handlerName,
        increment_attempt: incrementAttempt,
        customer_feedback: customerFeedback || null,
        satisfaction_rating: includeRating ? satisfactionRating : null,
        marketing_interest: marketingInterest,
        marketing_notes: marketingNotes || null,
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save follow-up.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Executive Follow-Up & Marketing Call
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {visit.ticket_code} • {visit.customer_name} ({visit.customer_phone})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5 p-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                  Visit Category:{" "}
                </span>
                {visit.visit_category}
              </div>
              {visit.tests_required.length > 0 && (
                <div className="sm:col-span-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Tests Required:{" "}
                  </span>
                  {visit.tests_required.join(", ")}
                </div>
              )}
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Visit Reason:{" "}
                </span>
                {visit.visit_reason}
              </div>
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Actions Taken:{" "}
                </span>
                {visit.actions_taken}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Handler / Executive *
              </label>
              <select
                required
                value={assignedExecutive}
                onChange={(e) => {
                  setAssignedExecutive(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
              >
                <option value="">Select handler...</option>
                {!hasCurrentInList && (
                  <option value={assignedExecutive}>{assignedExecutive}</option>
                )}
                {activeHandlers.map((h) => (
                  <option key={h.id} value={h.name}>
                    {h.name} ({h.role})
                  </option>
                ))}
              </select>
              {activeHandlers.length === 0 && (
                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                  No active handlers found. Add one in Settings → Manage Handlers first.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Call Outcome Status *
              </label>
              <select
                value={followupStatus}
                onChange={(e) => setFollowupStatus(e.target.value as FollowUpStatus)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
              >
                <option value="pending">Pending Call</option>
                <option value="no_answer">Called — No Answer</option>
                <option value="scheduled">Callback Scheduled</option>
                <option value="completed">Call Completed</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={incrementAttempt}
              onChange={(e) => setIncrementAttempt(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 dark:border-slate-600 dark:bg-slate-800"
            />
            Count this save as a new call attempt (currently {visit.call_attempts})
          </label>

          {/* Rating & Feedback */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeRating}
                  onChange={(e) => setIncludeRating(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 dark:border-slate-600 dark:bg-slate-800"
                />
                Record Patient Satisfaction Rating
              </label>

              {includeRating && (
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setSatisfactionRating(star)}
                      className="rounded-md p-1 transition hover:scale-110"
                      title={`Rate ${star} / 5`}
                    >
                      <Star
                        className={`h-5 w-5 ${
                          star <= satisfactionRating
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300 dark:text-slate-600"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {satisfactionRating}/5
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Patient / Customer Feedback Notes
              </label>
              <textarea
                rows={3}
                value={customerFeedback}
                onChange={(e) => setCustomerFeedback(e.target.value)}
                placeholder="Feedback on sample collection experience, wait time, hygiene, or report delivery..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          {/* Marketing Tips & Past History */}
          {insights && (insights.previous_visits_count > 0 || insights.tips.length > 0) && (
            <div className="space-y-2.5 rounded-xl border border-amber-200/90 bg-amber-50/50 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  Suggested Marketing Tips
                </span>
                {insights.previous_visits_count > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200">
                    <History className="h-3 w-3" />
                    {insights.previous_visits_count} earlier visit
                    {insights.previous_visits_count === 1 ? "" : "s"}
                    {insights.past_tests.length > 0
                      ? ` (${insights.past_tests.slice(0, 3).join(", ")})`
                      : ""}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {insights.tips.slice(0, 3).map((tip) => (
                  <div
                    key={tip.title}
                    className="flex flex-col gap-1.5 rounded-lg border border-amber-200/70 bg-white/90 p-2.5 text-xs dark:border-amber-800/40 dark:bg-slate-900/80 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          {tip.tag}
                        </span>
                        {tip.title}
                      </p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{tip.pitch}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyPitch(tip.pitch)}
                      className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300"
                    >
                      + Use Pitch
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Marketing */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-rose-100 bg-rose-50/30 p-4 dark:border-rose-900/50 dark:bg-rose-950/20 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Marketing Interest
              </label>
              <select
                value={marketingInterest}
                onChange={(e) => setMarketingInterest(e.target.value as MarketingInterest)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="none">No Lead / Not Interested</option>
                <option value="warm">Warm Lead</option>
                <option value="hot">Hot Lead</option>
                <option value="converted">Converted / Booked Package</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Marketing Pitch & Next Steps
              </label>
              <input
                type="text"
                value={marketingNotes}
                onChange={(e) => setMarketingNotes(e.target.value)}
                placeholder="e.g. Interested in annual full-body checkup, senior home collection, or family discount"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Call Log"}
            </button>
          </div>

          {visit.followup_logs && visit.followup_logs.length > 0 && (
            <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                <MessageSquareText className="h-4 w-4 text-indigo-500" />
                Handler Comment History ({visit.followup_logs.length})
              </div>
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                {visit.followup_logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {log.handler_name}
                        </span>
                        <FollowUpBadge status={log.followup_status} />
                        <MarketingBadge interest={log.marketing_interest} />
                      </div>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                    {log.satisfaction_rating !== null && (
                      <div className="mt-1.5">
                        <RatingStars rating={log.satisfaction_rating} />
                      </div>
                    )}
                    {log.customer_feedback && (
                      <p className="mt-1.5 text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">Feedback:</span> {log.customer_feedback}
                      </p>
                    )}
                    {log.marketing_notes && (
                      <p className="mt-1 text-slate-600 dark:text-slate-400">
                        <span className="font-semibold">Marketing:</span> {log.marketing_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
