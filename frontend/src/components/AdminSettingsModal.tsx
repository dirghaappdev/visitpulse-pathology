"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Lock,
  Plus,
  Server,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { isValidAdminPin } from "@/lib/adminPin";
import {
  createHandler,
  createLabTest,
  deleteHandler,
  deleteLabTest,
  downloadHandlerActivityCsv,
  downloadSummaryReportCsv,
  downloadVisitsReportCsv,
  fetchHandlerActivityReport,
  fetchReportsSummary,
  getApiBaseUrl,
  getDefaultApiUrl,
  setApiBaseUrl,
  updateHandler,
  updateLabTest,
} from "@/lib/api";
import {
  HANDLER_ROLES,
  TEST_SAMPLE_TYPES,
  type Handler,
  type HandlerActivityRow,
  type LabTest,
  type ReportsSummary,
} from "@/lib/types";

export type SettingsTab = "handlers" | "tests" | "reports" | "connection";

interface AdminSettingsModalProps {
  initialTab?: SettingsTab;
  handlers: Handler[];
  labTests: LabTest[];
  onClose: () => void;
  onHandlersChanged: () => Promise<void> | void;
  onTestsChanged: () => Promise<void> | void;
  onApiSaved: () => void;
}

export function AdminSettingsModal({
  initialTab = "handlers",
  handlers,
  labTests,
  onClose,
  onHandlersChanged,
  onTestsChanged,
  onApiSaved,
}: AdminSettingsModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  // Handlers tab state
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<string>(HANDLER_ROLES[0]);
  const [handlerBusy, setHandlerBusy] = useState(false);
  const [handlerError, setHandlerError] = useState<string | null>(null);

  // Lab Tests tab state
  const [newTestName, setNewTestName] = useState("");
  const [newSampleType, setNewSampleType] = useState<string>(TEST_SAMPLE_TYPES[0]);
  const [testBusy, setTestBusy] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  // Reports tab state
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedReportHandler, setSelectedReportHandler] = useState("");
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [handlerActivity, setHandlerActivity] = useState<HandlerActivityRow[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Connection tab state
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());

  function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (isValidAdminPin(pinInput)) {
      setUnlocked(true);
      setPinError(null);
      setPinInput("");
    } else {
      setPinError("Incorrect admin PIN. Please try again.");
    }
  }

  const loadSummary = useCallback(async () => {
    setLoadingReports(true);
    setReportError(null);
    try {
      const [summaryData, activityData] = await Promise.all([
        fetchReportsSummary(startDate || undefined, endDate || undefined),
        fetchHandlerActivityReport({
          handlerName: selectedReportHandler || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
      ]);
      setSummary(summaryData);
      setHandlerActivity(activityData);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Failed to load report summary.");
    } finally {
      setLoadingReports(false);
    }
  }, [startDate, endDate, selectedReportHandler]);

  useEffect(() => {
    if (unlocked && tab === "reports") {
      loadSummary();
    }
  }, [unlocked, tab, loadSummary]);

  async function handleAddHandler(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setHandlerBusy(true);
    setHandlerError(null);
    try {
      await createHandler(newName.trim(), newRole);
      setNewName("");
      await onHandlersChanged();
    } catch (err) {
      setHandlerError(err instanceof Error ? err.message : "Could not add handler.");
    } finally {
      setHandlerBusy(false);
    }
  }

  async function handleToggleHandlerActive(h: Handler) {
    setHandlerBusy(true);
    setHandlerError(null);
    try {
      await updateHandler(h.id, { is_active: !h.is_active });
      await onHandlersChanged();
    } catch (err) {
      setHandlerError(err instanceof Error ? err.message : "Could not update handler.");
    } finally {
      setHandlerBusy(false);
    }
  }

  async function handleDeleteHandler(h: Handler) {
    setHandlerBusy(true);
    setHandlerError(null);
    try {
      await deleteHandler(h.id);
      await onHandlersChanged();
    } catch (err) {
      setHandlerError(err instanceof Error ? err.message : "Could not remove handler.");
    } finally {
      setHandlerBusy(false);
    }
  }

  async function handleAddLabTest(e: React.FormEvent) {
    e.preventDefault();
    if (!newTestName.trim()) return;
    setTestBusy(true);
    setTestError(null);
    try {
      await createLabTest(newTestName.trim(), newSampleType);
      setNewTestName("");
      await onTestsChanged();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Could not add test.");
    } finally {
      setTestBusy(false);
    }
  }

  async function handleToggleTestActive(t: LabTest) {
    setTestBusy(true);
    setTestError(null);
    try {
      await updateLabTest(t.id, { is_active: !t.is_active });
      await onTestsChanged();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Could not update test.");
    } finally {
      setTestBusy(false);
    }
  }

  async function handleDeleteLabTest(t: LabTest) {
    setTestBusy(true);
    setTestError(null);
    try {
      await deleteLabTest(t.id);
      await onTestsChanged();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Could not remove test.");
    } finally {
      setTestBusy(false);
    }
  }

  function handleSaveApi(e: React.FormEvent) {
    e.preventDefault();
    setApiBaseUrl(apiUrl);
    onApiSaved();
    onClose();
  }

  function handleResetApi() {
    const def = getDefaultApiUrl();
    setApiUrl(def);
    setApiBaseUrl("");
    onApiSaved();
    onClose();
  }

  const inputClass =
    "rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400";

  if (!unlocked) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-slate-900 p-2.5 text-white dark:bg-indigo-600">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Admin Verification
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enter the admin PIN to access settings, handlers, tests, and reports.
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

          <form onSubmit={handleUnlock} className="space-y-4 p-6">
            {pinError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                {pinError}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Admin PIN *
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                required
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  if (pinError) setPinError(null);
                }}
                placeholder="Enter 6-digit admin PIN"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <ShieldCheck className="h-4 w-4" />
                Unlock Settings
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-slate-900 p-2.5 text-white dark:bg-indigo-600">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Admin Settings & Reports Console
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage handlers, pathology tests, filtered reports, and server connection.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUnlocked(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Lock settings"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3 dark:border-slate-800 dark:bg-slate-800/50">
          <button
            type="button"
            onClick={() => setTab("handlers")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === "handlers"
                ? "bg-slate-900 text-white shadow-xs dark:bg-indigo-600"
                : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Manage Handlers ({handlers.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("tests")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === "tests"
                ? "bg-slate-900 text-white shadow-xs dark:bg-indigo-600"
                : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Manage Tests ({labTests.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("reports")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === "reports"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Reports & Exports
          </button>

          <button
            type="button"
            onClick={() => setTab("connection")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === "connection"
                ? "bg-slate-900 text-white shadow-xs dark:bg-indigo-600"
                : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            API Connection
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: MANAGE HANDLERS */}
          {tab === "handlers" && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddHandler}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Add New Staff Handler
                </h4>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Active handlers appear in the &ldquo;Handled By&rdquo; and Executive dropdowns.
                </p>

                {handlerError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                    {handlerError}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Staff full name (e.g. Dr. Kavita D.)"
                    className={inputClass}
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className={inputClass}
                  >
                    {HANDLER_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={handlerBusy}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    Add Handler
                  </button>
                </div>
              </form>

              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="px-4 py-3">Handler Name</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {handlers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          No handlers configured yet. Add your first staff handler above.
                        </td>
                      </tr>
                    ) : (
                      handlers.map((h) => (
                        <tr key={h.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                            {h.name}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                            {h.role}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                h.is_active
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              <UserCheck className="h-3 w-3" />
                              {h.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={handlerBusy}
                                onClick={() => handleToggleHandlerActive(h)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                {h.is_active ? "Deactivate" : "Activate"}
                              </button>
                              <button
                                type="button"
                                disabled={handlerBusy}
                                onClick={() => handleDeleteHandler(h)}
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800/70 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                title="Remove handler"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: MANAGE TESTS */}
          {tab === "tests" && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddLabTest}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Add Pathology Test or Health Package
                </h4>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Active tests appear in the &ldquo;Tests Required&rdquo; popup on the reception form.
                </p>

                {testError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                    {testError}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={newTestName}
                    onChange={(e) => setNewTestName(e.target.value)}
                    placeholder="Test name (e.g. Ferritin Serum)"
                    className={inputClass}
                  />
                  <select
                    value={newSampleType}
                    onChange={(e) => setNewSampleType(e.target.value)}
                    className={inputClass}
                  >
                    {TEST_SAMPLE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={testBusy}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    Add Test
                  </button>
                </div>
              </form>

              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="px-4 py-3">Test / Package Name</th>
                      <th className="px-4 py-3">Sample / Type</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {labTests.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          No tests configured yet. Add your first pathology test above.
                        </td>
                      </tr>
                    ) : (
                      labTests.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                            {t.name}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                            {t.sample_type}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                t.is_active
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {t.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={testBusy}
                                onClick={() => handleToggleTestActive(t)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                {t.is_active ? "Deactivate" : "Activate"}
                              </button>
                              <button
                                type="button"
                                disabled={testBusy}
                                onClick={() => handleDeleteLabTest(t)}
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800/70 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                title="Remove test"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: REPORTS & EXPORTS */}
          {tab === "reports" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      From Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Filter Handler
                    </label>
                    <select
                      value={selectedReportHandler}
                      onChange={(e) => setSelectedReportHandler(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">All Handlers</option>
                      {handlers.map((h) => (
                        <option key={h.id} value={h.name}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(startDate || endDate || selectedReportHandler) && (
                    <button
                      type="button"
                      onClick={() => {
                        setStartDate("");
                        setEndDate("");
                        setSelectedReportHandler("");
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Matching visits:{" "}
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {loadingReports ? "Loading..." : summary?.total_visits ?? 0}
                  </span>
                </div>
              </div>

              {reportError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                  {reportError}
                </div>
              )}

              <div>
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Pull Downloadable CSV Reports
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    {
                      title: "All Lab Visits Report",
                      desc: "Complete log of visits, tests, actions, ratings & marketing notes.",
                      onDownload: () =>
                        downloadVisitsReportCsv(
                          "all",
                          startDate || undefined,
                          endDate || undefined
                        ),
                    },
                    {
                      title: "Pending Executive Calls",
                      desc: "Customers awaiting follow-up, no-answer, or scheduled callbacks.",
                      onDownload: () =>
                        downloadVisitsReportCsv(
                          "pending_calls",
                          startDate || undefined,
                          endDate || undefined
                        ),
                    },
                    {
                      title: "Marketing Leads Report",
                      desc: "Warm, hot, and converted leads for preventive health campaigns.",
                      onDownload: () =>
                        downloadVisitsReportCsv(
                          "marketing_leads",
                          startDate || undefined,
                          endDate || undefined
                        ),
                    },
                    {
                      title: "Category-Wise Summary",
                      desc: "Aggregated counts, completion & ratings per pathology category.",
                      onDownload: () =>
                        downloadSummaryReportCsv(
                          "category",
                          startDate || undefined,
                          endDate || undefined
                        ),
                    },
                    {
                      title: "Handler Performance Report",
                      desc: "Intake visits, calls logged, completed calls & ratings by handler.",
                      onDownload: () =>
                        downloadSummaryReportCsv(
                          "handler",
                          startDate || undefined,
                          endDate || undefined
                        ),
                    },
                    {
                      title: "Handler Call & Comment History",
                      desc: "Every feedback call comment & marketing note logged by handlers.",
                      onDownload: () =>
                        downloadHandlerActivityCsv({
                          handlerName: selectedReportHandler || undefined,
                          startDate: startDate || undefined,
                          endDate: endDate || undefined,
                        }),
                    },
                  ].map((rep) => (
                    <button
                      key={rep.title}
                      type="button"
                      onClick={rep.onDownload}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                          <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                          <span className="text-sm">{rep.title}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {rep.desc}
                        </p>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <Download className="h-3.5 w-3.5" />
                        Download CSV
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    Category Breakdown Preview
                  </div>
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">Visits</th>
                        <th className="px-3 py-2 text-right">Leads</th>
                        <th className="px-3 py-2 text-right">Avg ★</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {!summary || summary.by_category.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-3 py-6 text-center text-slate-400 dark:text-slate-500"
                          >
                            No visit data in range.
                          </td>
                        </tr>
                      ) : (
                        summary.by_category.map((row) => (
                          <tr key={row.category}>
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                              {row.category}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {row.total_visits}
                            </td>
                            <td className="px-3 py-2 text-right">{row.marketing_leads}</td>
                            <td className="px-3 py-2 text-right">
                              {row.average_rating ?? "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    Handler Performance Preview
                  </div>
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="px-3 py-2">Handler</th>
                        <th className="px-3 py-2 text-right">Intake</th>
                        <th className="px-3 py-2 text-right">Calls</th>
                        <th className="px-3 py-2 text-right">Done</th>
                        <th className="px-3 py-2 text-right">Leads</th>
                        <th className="px-3 py-2 text-right">Avg ★</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {!summary || summary.by_handler.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-3 py-6 text-center text-slate-400 dark:text-slate-500"
                          >
                            No handler data in range.
                          </td>
                        </tr>
                      ) : (
                        summary.by_handler.map((row) => (
                          <tr key={row.handler_name}>
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                              {row.handler_name}
                            </td>
                            <td className="px-3 py-2 text-right">{row.total_visits}</td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {row.calls_logged}
                            </td>
                            <td className="px-3 py-2 text-right">{row.completed_calls}</td>
                            <td className="px-3 py-2 text-right">{row.marketing_leads}</td>
                            <td className="px-3 py-2 text-right">
                              {row.average_rating ?? "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <span>
                    Handler-Wise Call &amp; Comment Log ({handlerActivity.length})
                  </span>
                  {selectedReportHandler && (
                    <span className="font-normal normal-case text-indigo-600 dark:text-indigo-400">
                      Filtered: {selectedReportHandler}
                    </span>
                  )}
                </div>
                <div className="max-h-64 overflow-x-auto overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="px-3 py-2">When</th>
                        <th className="px-3 py-2">Handler</th>
                        <th className="px-3 py-2">Patient</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Feedback Comment / Marketing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {handlerActivity.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-3 py-6 text-center text-slate-400 dark:text-slate-500"
                          >
                            No handler feedback calls logged for this filter.
                          </td>
                        </tr>
                      ) : (
                        handlerActivity.map((act) => (
                          <tr key={act.id}>
                            <td className="whitespace-nowrap px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {new Date(act.created_at).toLocaleString()}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                              {act.handler_name}
                            </td>
                            <td className="px-3 py-2">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {act.customer_name}
                              </span>
                              <span className="ml-1 font-mono text-[10px] text-slate-400">
                                ({act.ticket_code})
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 capitalize">
                              {act.followup_status.replace("_", " ")}
                              {act.satisfaction_rating ? ` • ${act.satisfaction_rating}★` : ""}
                            </td>
                            <td className="max-w-xs px-3 py-2 text-slate-600 dark:text-slate-300">
                              <p className="line-clamp-2">
                                {act.customer_feedback || act.marketing_notes || "—"}
                              </p>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SERVER CONNECTION */}
          {tab === "connection" && (
            <form onSubmit={handleSaveApi} className="max-w-lg space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Backend Server URL
                </label>
                <input
                  type="url"
                  required
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://visitpulse-pathology.onrender.com"
                  className={`w-full ${inputClass}`}
                />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Default from build env (
                  <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">
                    NEXT_PUBLIC_API_URL
                  </code>
                  ): <span className="font-mono">{getDefaultApiUrl()}</span>
                </p>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleResetApi}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Reset to default
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Save & Reconnect
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
