"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ClipboardPlus,
  Download,
  FlaskConical,
  ListFilter,
  Microscope,
  Moon,
  PhoneCall,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Tag,
} from "lucide-react";
import { AdminSettingsModal, type SettingsTab } from "@/components/AdminSettingsModal";
import { FollowUpModal } from "@/components/FollowUpModal";
import { StatsCards } from "@/components/StatsCards";
import { FollowUpBadge, MarketingBadge, RatingStars } from "@/components/StatusBadges";
import { VisitDetailModal } from "@/components/VisitDetailModal";
import { VisitIntakeForm } from "@/components/VisitIntakeForm";
import {
  checkHealth,
  downloadVisitsReportCsv,
  fetchHandlers,
  fetchLabTests,
  fetchStats,
  fetchVisits,
  getApiBaseUrl,
} from "@/lib/api";
import {
  PATHOLOGY_VISIT_CATEGORIES,
  type DashboardStats,
  type Handler,
  type LabTest,
  type Visit,
} from "@/lib/types";

type TabKey = "intake" | "executive" | "records";
const THEME_STORAGE_KEY = "visitpulse_theme";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabKey>("intake");
  const [darkMode, setDarkMode] = useState(false);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [handlers, setHandlers] = useState<Handler[]>([]);
  const [labTests, setLabTests] = useState<LabTest[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [execFilter, setExecFilter] = useState<"actionable" | "completed" | "all">("actionable");

  // Modals
  const [followUpTarget, setFollowUpTarget] = useState<Visit | null>(null);
  const [detailTarget, setDetailTarget] = useState<Visit | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);

  // Theme initialization & sync
  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark =
      saved === "dark" ||
      (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDarkMode(prefersDark);
    document.documentElement.classList.toggle("dark", prefersDark);
  }, []);

  function toggleTheme() {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      return next;
    });
  }

  const loadHandlers = useCallback(async () => {
    const data = await fetchHandlers();
    setHandlers(data);
  }, []);

  const loadLabTests = useCallback(async () => {
    const data = await fetchLabTests();
    setLabTests(data);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await checkHealth();
      setApiOnline(true);
      const [visitsData, statsData, handlersData, testsData] = await Promise.all([
        fetchVisits(),
        fetchStats(),
        fetchHandlers(),
        fetchLabTests(),
      ]);
      setVisits(visitsData);
      setStats(statsData);
      setHandlers(handlersData);
      setLabTests(testsData);
    } catch (err) {
      setApiOnline(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to connect to the backend server."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function handleVisitCreated(newVisit: Visit) {
    setVisits((prev) => [newVisit, ...prev]);
    fetchStats().then(setStats).catch(() => {});
  }

  function handleVisitUpdated(updated: Visit) {
    setVisits((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    fetchStats().then(setStats).catch(() => {});
  }

  function handleVisitDeleted(deletedId: number) {
    setVisits((prev) => prev.filter((v) => v.id !== deletedId));
    fetchStats().then(setStats).catch(() => {});
  }

  const executiveQueue = useMemo(() => {
    const queue = visits.filter((v) => v.followup_required);
    if (execFilter === "actionable") {
      return queue.filter((v) =>
        ["pending", "no_answer", "scheduled"].includes(v.followup_status)
      );
    }
    if (execFilter === "completed") {
      return queue.filter((v) => v.followup_status === "completed");
    }
    return queue;
  }, [visits, execFilter]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visits.filter((v) => {
      if (categoryFilter !== "all" && v.visit_category !== categoryFilter) return false;
      if (statusFilter !== "all" && v.followup_status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.ticket_code.toLowerCase().includes(q) ||
        v.customer_name.toLowerCase().includes(q) ||
        v.customer_phone.toLowerCase().includes(q) ||
        v.visit_category.toLowerCase().includes(q) ||
        v.tests_required.some((t) => t.toLowerCase().includes(q)) ||
        v.visit_reason.toLowerCase().includes(q) ||
        v.actions_taken.toLowerCase().includes(q) ||
        (v.handled_by || "").toLowerCase().includes(q)
      );
    });
  }, [visits, searchQuery, categoryFilter, statusFilter]);

  const pendingCount = stats?.pending_followups ?? 0;

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs sm:h-10 sm:w-10">
              <Microscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg">
                LIFE-SPAN
              </h1>
              <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                Pathology Lab Visit Tracker & Executive Follow-Up Hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSettingsTab("connection")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                apiOnline
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                  : apiOnline === false
                  ? "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
              title={`Server URL: ${getApiBaseUrl()}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiOnline
                    ? "bg-emerald-500"
                    : apiOnline === false
                    ? "bg-rose-500"
                    : "bg-slate-400"
                }`}
              />
              <span className="sm:hidden">
                {apiOnline === null ? "..." : apiOnline ? "Live" : "Offline"}
              </span>
              <span className="hidden sm:inline">
                {apiOnline === null
                  ? "Checking Server..."
                  : apiOnline
                  ? "Server Connected"
                  : "Server Offline"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => downloadVisitsReportCsv("all")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:px-3"
              title="Export CSV"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>

            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              title="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}
              title={darkMode ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700 sm:px-2.5"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="hidden md:inline">{darkMode ? "Light" : "Dark"}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsTab("handlers")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 p-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 dark:border-indigo-500/40 dark:bg-indigo-600 dark:hover:bg-indigo-500 sm:px-3"
              title="Admin Settings: Manage Handlers, Tests & Pull Reports"
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {apiOnline === null && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Connecting to server...
          </div>
        )}

        {apiOnline === false && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-5 text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">
                  Cannot reach backend server at{" "}
                  <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-xs dark:bg-rose-900/70">
                    {getApiBaseUrl()}
                  </code>
                </p>
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg} — Check that the server is running or configure the URL in Settings.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadAll}
                className="rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab("connection")}
                className="rounded-xl bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Configure Server URL
              </button>
            </div>
          </div>
        )}

        {apiOnline === true && (
          <div className="flex flex-col gap-5">
            {/* Segmented Navigation Tabs (single-row on phone & desktop) */}
            <nav
              aria-label="Workspace sections"
              className="order-1 grid grid-cols-3 gap-1 rounded-2xl border border-slate-200/90 bg-slate-200/70 p-1 dark:border-slate-800 dark:bg-slate-900 sm:inline-flex sm:w-fit"
            >
              <button
                type="button"
                onClick={() => setActiveTab("intake")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition sm:px-4 sm:py-2.5 sm:text-sm ${
                  activeTab === "intake"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-indigo-600 dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <ClipboardPlus className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Intake</span>
                <span className="hidden sm:inline">Front-Desk Intake</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("executive")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition sm:px-4 sm:py-2.5 sm:text-sm ${
                  activeTab === "executive"
                    ? "bg-white text-indigo-700 shadow-xs dark:bg-indigo-600 dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Calls</span>
                <span className="hidden sm:inline">Executive Call Queue</span>
                {pendingCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      activeTab === "executive"
                        ? "bg-indigo-100 text-indigo-700 dark:bg-white dark:text-indigo-700"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300"
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("records")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition sm:px-4 sm:py-2.5 sm:text-sm ${
                  activeTab === "records"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-indigo-600 dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <ListFilter className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Visits ({visits.length})</span>
                <span className="hidden sm:inline">All Lab Visits ({visits.length})</span>
              </button>
            </nav>

            {/* Read-only Summary Strip (below content on mobile, below tabs on desktop) */}
            <div className="order-3 lg:order-2">
              <StatsCards stats={stats} />
            </div>

            {/* Active Tab Workspace */}
            <div className="order-2 lg:order-3">

        {/* TAB 1: Front Desk Intake */}
        {activeTab === "intake" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <VisitIntakeForm
                handlers={handlers}
                labTests={labTests}
                onCreated={handleVisitCreated}
                onOpenHandlerSettings={() => setSettingsTab("handlers")}
                onOpenTestsSettings={() => setSettingsTab("tests")}
              />
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Recent Lab Visits
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab("records")}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    View all
                  </button>
                </div>

                {visits.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No visits logged yet. Submit your first visit on the left.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {visits.slice(0, 5).map((v) => (
                      <div
                        key={v.id}
                        onClick={() => setDetailTarget(v)}
                        className="cursor-pointer rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/30 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
                            {v.ticket_code}
                          </span>
                          <FollowUpBadge status={v.followup_status} />
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {v.customer_name}
                        </p>
                        {v.tests_required.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {v.tests_required.slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                              >
                                <FlaskConical className="h-2.5 w-2.5 text-indigo-500 dark:text-indigo-400" />
                                {t}
                              </span>
                            ))}
                            {v.tests_required.length > 3 && (
                              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                +{v.tests_required.length - 3} more
                              </span>
                            )}
                          </div>
                        )}
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {v.visit_reason}
                        </p>
                        <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                          <Tag className="h-3 w-3" />
                          {v.visit_category}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Executive Call Queue */}
        {activeTab === "executive" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Executive Feedback & Marketing Call Queue
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Patients & customers routed for follow-up appear here for the executive team
                  to collect feedback and pitch preventive health packages.
                </p>
              </div>

              <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setExecFilter("actionable")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    execFilter === "actionable"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Action Needed
                </button>
                <button
                  type="button"
                  onClick={() => setExecFilter("completed")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    execFilter === "completed"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Completed
                </button>
                <button
                  type="button"
                  onClick={() => setExecFilter("all")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    execFilter === "all"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  All Queued
                </button>
              </div>
            </div>

            {executiveQueue.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
                <PhoneCall className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No follow-up calls in this view
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Visits routed to the executive team from Front-Desk Intake will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {executiveQueue.map((visit) => (
                  <div
                    key={visit.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {visit.ticket_code}
                          </span>
                          <FollowUpBadge status={visit.followup_status} />
                          <MarketingBadge interest={visit.marketing_interest} />
                        </div>
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {visit.call_attempts} call{visit.call_attempts === 1 ? "" : "s"}
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {visit.customer_name}
                        </h3>
                        <a
                          href={`tel:${visit.customer_phone}`}
                          className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {visit.customer_phone}
                        </a>
                      </div>

                      <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                        <Tag className="h-3.5 w-3.5" />
                        {visit.visit_category}
                      </div>

                      {visit.tests_required.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {visit.tests_required.map((testName) => (
                            <span
                              key={testName}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <FlaskConical className="h-3 w-3 text-indigo-500 dark:text-indigo-400" />
                              {testName}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                        <p>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Visit Reason:
                          </span>{" "}
                          {visit.visit_reason}
                        </p>
                        <p>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Actions Taken:
                          </span>{" "}
                          {visit.actions_taken}
                        </p>
                        {visit.customer_feedback && (
                          <p className="rounded-lg bg-emerald-50/70 p-2 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                            <span className="font-semibold">Feedback:</span>{" "}
                            {visit.customer_feedback}
                          </p>
                        )}
                        {visit.marketing_notes && (
                          <p className="rounded-lg bg-rose-50/70 p-2 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
                            <span className="font-semibold">Marketing:</span>{" "}
                            {visit.marketing_notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
                      <RatingStars rating={visit.satisfaction_rating} />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(visit)}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => setFollowUpTarget(visit)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          Log Call & Feedback
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: All Visits & Reports */}
        {activeTab === "records" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="relative min-w-[240px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ticket, patient, phone, test, handler, or reason..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">All Pathology Categories</option>
                {PATHOLOGY_VISIT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">All Follow-Up Statuses</option>
                <option value="pending">Pending Call</option>
                <option value="no_answer">No Answer</option>
                <option value="scheduled">Callback Scheduled</option>
                <option value="completed">Call Completed</option>
                <option value="not_required">No Follow-Up Required</option>
              </select>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="px-4 py-3.5">Ticket</th>
                      <th className="px-4 py-3.5">Patient / Customer</th>
                      <th className="px-4 py-3.5">Category & Handler</th>
                      <th className="px-4 py-3.5">Tests & Actions</th>
                      <th className="px-4 py-3.5">Follow-Up</th>
                      <th className="px-4 py-3.5">Marketing</th>
                      <th className="px-4 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                        >
                          No matching lab visit records found.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((v) => (
                        <tr
                          key={v.id}
                          onClick={() => setDetailTarget(v)}
                          className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {v.ticket_code}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {v.customer_name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {v.customer_phone}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                              <Tag className="h-3 w-3" />
                              {v.visit_category}
                            </span>
                            {v.handled_by && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                By {v.handled_by}
                              </p>
                            )}
                          </td>
                          <td className="max-w-xs px-4 py-3.5">
                            <p className="line-clamp-1 font-medium text-slate-800 dark:text-slate-200">
                              {v.tests_required.length > 0
                                ? v.tests_required.join(", ")
                                : v.visit_reason}
                            </p>
                            <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {v.actions_taken}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <FollowUpBadge status={v.followup_status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <MarketingBadge interest={v.marketing_interest} />
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setFollowUpTarget(v)}
                              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
                            >
                              Log Call
                            </button>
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
            </div>
          </div>
        )}
      </main>

      {followUpTarget && (
        <FollowUpModal
          visit={followUpTarget}
          handlers={handlers}
          onClose={() => setFollowUpTarget(null)}
          onUpdated={handleVisitUpdated}
        />
      )}

      {detailTarget && (
        <VisitDetailModal
          visit={detailTarget}
          onClose={() => setDetailTarget(null)}
          onOpenFollowUp={(v) => setFollowUpTarget(v)}
          onDeleted={handleVisitDeleted}
        />
      )}

      {settingsTab && (
        <AdminSettingsModal
          initialTab={settingsTab}
          handlers={handlers}
          labTests={labTests}
          onClose={() => setSettingsTab(null)}
          onHandlersChanged={loadHandlers}
          onTestsChanged={loadLabTests}
          onApiSaved={loadAll}
        />
      )}
    </div>
  );
}
