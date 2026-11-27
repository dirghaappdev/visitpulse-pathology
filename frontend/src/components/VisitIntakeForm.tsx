"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  FlaskConical,
  History,
  Lightbulb,
  PlusCircle,
  Search,
  Settings,
  X,
} from "lucide-react";
import { createVisit, fetchMarketingInsights } from "@/lib/api";
import {
  PATHOLOGY_VISIT_CATEGORIES,
  type Handler,
  type LabTest,
  type MarketingInsights,
  type Visit,
} from "@/lib/types";

const QUICK_ACTIONS = [
  "Sample collected & receipt issued",
  "Home collection slot booked",
  "Digital report shared",
  "Package pricing shared",
];

interface VisitIntakeFormProps {
  handlers: Handler[];
  labTests: LabTest[];
  onCreated: (visit: Visit) => void;
  onOpenHandlerSettings: () => void;
  onOpenTestsSettings: () => void;
}

export function VisitIntakeForm({
  handlers,
  labTests,
  onCreated,
  onOpenHandlerSettings,
  onOpenTestsSettings,
}: VisitIntakeFormProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [visitCategory, setVisitCategory] = useState<string>(PATHOLOGY_VISIT_CATEGORIES[0]);
  const [handledBy, setHandledBy] = useState("");
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [visitReason, setVisitReason] = useState("");
  const [actionsTaken, setActionsTaken] = useState("");
  const [followupRequired, setFollowupRequired] = useState(true);

  const [testPickerOpen, setTestPickerOpen] = useState(false);
  const [testSearch, setTestSearch] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successVisit, setSuccessVisit] = useState<Visit | null>(null);
  const [insights, setInsights] = useState<MarketingInsights | null>(null);

  const activeHandlers = handlers.filter((h) => h.is_active);
  const activeTests = useMemo(() => labTests.filter((t) => t.is_active), [labTests]);

  const phoneDigits = customerPhone.replace(/\D/g, "");
  const shouldFetchInsights = phoneDigits.length >= 6 || selectedTests.length > 0;

  useEffect(() => {
    if (!shouldFetchInsights) {
      setInsights(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchMarketingInsights({
        phone: phoneDigits.length >= 6 ? customerPhone : undefined,
        tests: selectedTests,
        category: visitCategory,
      })
        .then((data) => {
          if (!cancelled) setInsights(data);
        })
        .catch(() => {
          // ignore transient tip lookup errors while typing
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shouldFetchInsights, customerPhone, phoneDigits.length, selectedTests, visitCategory]);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    if (!q) return activeTests;
    return activeTests.filter(
      (t) =>
        t.name.toLowerCase().includes(q) || t.sample_type.toLowerCase().includes(q)
    );
  }, [activeTests, testSearch]);

  function toggleTest(testName: string) {
    setSelectedTests((prev) =>
      prev.includes(testName)
        ? prev.filter((item) => item !== testName)
        : [...prev, testName]
    );
  }

  function applyQuickAction(actionText: string) {
    setActionsTaken((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return actionText;
      if (trimmed.toLowerCase().includes(actionText.toLowerCase())) return prev;
      return `${trimmed}; ${actionText}`;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessVisit(null);

    if (!handledBy.trim()) {
      setError("Please select a handler (Handled By) before saving the visit.");
      return;
    }

    if (selectedTests.length === 0 && !visitReason.trim()) {
      setError("Please select at least one test required or enter visit notes.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createVisit({
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail || null,
        visit_category: visitCategory,
        tests_required: selectedTests,
        visit_reason: visitReason,
        actions_taken: actionsTaken,
        handled_by: handledBy.trim(),
        followup_required: followupRequired,
      });

      setSuccessVisit(created);
      onCreated(created);

      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setSelectedTests([]);
      setVisitReason("");
      setActionsTaken("");
      setFollowupRequired(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save visit.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-slate-800 dark:focus:ring-indigo-900/50";
  const labelClass =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400";

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Quick Lab Visit Entry
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Capture patient info, tests required, and actions taken.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
            {error}
          </div>
        )}

        {successVisit && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="font-semibold">
                {successVisit.ticket_code} saved for {successVisit.customer_name}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                {successVisit.followup_required
                  ? "Queued in Executive Call Queue for feedback & marketing."
                  : "Saved to visit records."}
              </p>
            </div>
          </div>
        )}

        {/* Row 1: Patient Info */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className={labelClass}>Patient Name *</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Aarav Mehta"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Phone *</label>
            <input
              type="tel"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+91 98201 44120"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Email (Optional)</label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="patient@example.com"
              className={inputClass}
            />
          </div>
        </div>

        {/* Row 2: Category & Handled By */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>Visit Category *</label>
            <select
              value={visitCategory}
              onChange={(e) => setVisitCategory(e.target.value)}
              className={inputClass}
            >
              {PATHOLOGY_VISIT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Handled By *
              </label>
              <button
                type="button"
                onClick={onOpenHandlerSettings}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                <Settings className="h-3 w-3" />
                Manage
              </button>
            </div>
            <select
              required
              value={handledBy}
              onChange={(e) => {
                setHandledBy(e.target.value);
                if (error) setError(null);
              }}
              className={inputClass}
            >
              <option value="">Select handler...</option>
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
        </div>

        {/* Row 3: Tests Required Popup Selector */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Tests Required
            </label>
            <button
              type="button"
              onClick={onOpenTestsSettings}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <Settings className="h-3 w-3" />
              Add / manage tests
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTestPickerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                {selectedTests.length > 0
                  ? `Select Tests (${selectedTests.length})`
                  : "Select Tests..."}
              </button>

              {selectedTests.length === 0 ? (
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  Click to pick CBC, HbA1c, Thyroid, Packages, etc.
                </span>
              ) : (
                selectedTests.map((testName) => (
                  <span
                    key={testName}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200"
                  >
                    {testName}
                    <button
                      type="button"
                      onClick={() => toggleTest(testName)}
                      className="rounded-full p-0.5 text-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-900 dark:hover:text-indigo-200"
                      title="Remove test"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Row 4: Simplified Notes & Actions */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>
              Notes / Additional Reason{" "}
              <span className="font-normal normal-case text-slate-400 dark:text-slate-500">
                {selectedTests.length > 0 ? "(Optional)" : "*"}
              </span>
            </label>
            <textarea
              rows={2}
              value={visitReason}
              onChange={(e) => setVisitReason(e.target.value)}
              placeholder={
                selectedTests.length > 0
                  ? "Optional extra notes (doctor name, fasting status, etc.)"
                  : "Reason for visit (or select tests above)..."
              }
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Actions Taken *</label>
            <textarea
              required
              rows={2}
              value={actionsTaken}
              onChange={(e) => setActionsTaken(e.target.value)}
              placeholder="Sample collected, receipt issued, report shared..."
              className={inputClass}
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => applyQuickAction(action)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                >
                  + {action}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 5: Smart Marketing Tips & Past History for Handler */}
        {insights && (insights.previous_visits_count > 0 || insights.tips.length > 0) && (
          <div className="mt-4 rounded-xl border border-amber-200/90 bg-amber-50/50 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Marketing Tips for Handler
              </div>
              {insights.previous_visits_count > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200">
                  <History className="h-3 w-3" />
                  Returning Customer ({insights.previous_visits_count} past visit
                  {insights.previous_visits_count === 1 ? "" : "s"})
                </span>
              )}
            </div>

            {insights.previous_visits_count > 0 && insights.past_tests.length > 0 && (
              <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold">Past tests:</span>{" "}
                {insights.past_tests.slice(0, 5).join(", ")}
                {insights.last_satisfaction_rating
                  ? ` • Last rating: ${insights.last_satisfaction_rating}/5`
                  : ""}
              </p>
            )}

            <div className="mt-2.5 space-y-2">
              {insights.tips.slice(0, 3).map((tip) => (
                <div
                  key={tip.title}
                  className="rounded-lg border border-amber-200/70 bg-white/90 px-3 py-2 text-xs dark:border-amber-800/40 dark:bg-slate-900/80"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      {tip.tag}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {tip.title}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{tip.pitch}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Row 6: Follow-up toggle & Submit */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={followupRequired}
              onChange={(e) => setFollowupRequired(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800"
            />
            Queue for Executive Feedback & Marketing Call
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <PlusCircle className="h-4 w-4" />
            {submitting ? "Saving..." : "Save Visit"}
          </button>
        </div>
      </form>

      {/* Tests Required Popup */}
      {testPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Select Tests Required
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedTests.length} selected
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTestPickerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                  placeholder="Search tests (e.g. CBC, Thyroid, Vitamin D)..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
                />
              </div>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-4">
              {filteredTests.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching active tests found.
                </p>
              ) : (
                filteredTests.map((t) => {
                  const checked = selectedTests.includes(t.name);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTest(t.name)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                        checked
                          ? "border-indigo-300 bg-indigo-50/70 text-indigo-950 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-100"
                          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div>
                        <p className="font-medium">{t.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t.sample_type}
                        </p>
                      </div>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                          checked
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800"
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setTestPickerOpen(false);
                  onOpenTestsSettings();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                <Settings className="h-3.5 w-3.5" />
                Add new test in Settings
              </button>

              <div className="flex items-center gap-2">
                {selectedTests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTests([])}
                    className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTestPickerOpen(false)}
                  className="rounded-xl bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
