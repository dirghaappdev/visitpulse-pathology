"use client";

import { useState } from "react";
import { Lock, MessageSquareText, PhoneCall, Tag, Trash2, User, X } from "lucide-react";
import { isValidAdminPin } from "@/lib/adminPin";
import { deleteVisit } from "@/lib/api";
import type { Visit } from "@/lib/types";
import { FollowUpBadge, MarketingBadge, RatingStars } from "./StatusBadges";

interface VisitDetailModalProps {
  visit: Visit;
  onClose: () => void;
  onOpenFollowUp: (visit: Visit) => void;
  onDeleted: (visitId: number) => void;
}

export function VisitDetailModal({
  visit,
  onClose,
  onOpenFollowUp,
  onDeleted,
}: VisitDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePin, setDeletePin] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleConfirmDelete(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = deletePin.trim();
    if (!isValidAdminPin(cleaned)) {
      setDeleteError("Incorrect admin PIN. Helpers cannot delete patient records.");
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteVisit(visit.id, cleaned);
      onDeleted(visit.id);
      onClose();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not delete patient record."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {visit.ticket_code}
              </span>
              <FollowUpBadge status={visit.followup_status} />
              <MarketingBadge interest={visit.marketing_interest} />
            </div>
            <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
              {visit.customer_name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Logged on {new Date(visit.created_at).toLocaleString()}
              {visit.handled_by ? ` • Handled by ${visit.handled_by}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-sm">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/60 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <User className="h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Phone & Email</p>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {visit.customer_phone}
                  {visit.customer_email ? ` • ${visit.customer_email}` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Tag className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pathology Visit Category
                </p>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {visit.visit_category}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {visit.tests_required.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Tests Required
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {visit.tests_required.map((testName) => (
                    <span
                      key={testName}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200"
                    >
                      {testName}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Reason for Visit / Notes
              </p>
              <p className="mt-1 rounded-xl border border-slate-100 bg-slate-50 p-3 text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                {visit.visit_reason}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Actions Taken at Time of Visit
              </p>
              <p className="mt-1 rounded-xl border border-slate-100 bg-slate-50 p-3 text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                {visit.actions_taken}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Executive Follow-Up & Marketing Log
              </span>
              <RatingStars rating={visit.satisfaction_rating} />
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs text-slate-700 dark:text-slate-300 sm:grid-cols-2">
              <div>
                <span className="font-semibold">Executive:</span>{" "}
                {visit.assigned_executive || "Unassigned"}
              </div>
              <div>
                <span className="font-semibold">Call Attempts:</span> {visit.call_attempts}
              </div>
              <div className="sm:col-span-2">
                <span className="font-semibold">Patient Feedback:</span>{" "}
                {visit.customer_feedback || "No feedback logged yet."}
              </div>
              <div className="sm:col-span-2">
                <span className="font-semibold">Marketing Notes:</span>{" "}
                {visit.marketing_notes || "No marketing notes yet."}
              </div>
            </div>

            {visit.followup_logs && visit.followup_logs.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <MessageSquareText className="h-3.5 w-3.5 text-indigo-500" />
                  Call & Comment History ({visit.followup_logs.length})
                </div>
                <div className="space-y-2">
                  {visit.followup_logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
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
                        <div className="mt-1">
                          <RatingStars rating={log.satisfaction_rating} />
                        </div>
                      )}
                      {log.customer_feedback && (
                        <p className="mt-1 text-slate-700 dark:text-slate-300">
                          <span className="font-semibold">Feedback:</span> {log.customer_feedback}
                        </p>
                      )}
                      {log.marketing_notes && (
                        <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                          <span className="font-semibold">Marketing:</span> {log.marketing_notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {confirmDelete && (
            <form
              onSubmit={handleConfirmDelete}
              className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-800/70 dark:bg-rose-950/40"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-900 dark:text-rose-200">
                <Lock className="h-4 w-4" />
                Admin PIN Required — Helpers cannot delete patient records
              </div>
              {deleteError && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                  {deleteError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  required
                  value={deletePin}
                  onChange={(e) => {
                    setDeletePin(e.target.value);
                    if (deleteError) setDeleteError(null);
                  }}
                  placeholder="Enter admin PIN"
                  className="flex-1 rounded-xl border border-rose-200 bg-white px-3 py-2 font-mono text-sm tracking-widest text-slate-900 outline-none focus:border-rose-500 dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setDeletePin("");
                    setDeleteError(null);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleting}
                  className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {deleting ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(true);
              setDeleteError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-300 dark:hover:bg-rose-950/60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Admin Delete
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFollowUp(visit);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <PhoneCall className="h-4 w-4" />
              Log Executive Call
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
