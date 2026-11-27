import {
  bsCreateHandler,
  bsCreateLabTest,
  bsCreateVisit,
  bsDeleteHandler,
  bsDeleteLabTest,
  bsDeleteVisit,
  bsDownloadSummaryCsv,
  bsDownloadVisitsCsv,
  bsGetReportsSummary,
  bsGetStats,
  bsListHandlers,
  bsListLabTests,
  bsListVisits,
  bsSeedSampleVisits,
  bsUpdateFollowUp,
  bsUpdateHandler,
  bsUpdateLabTest,
} from "./browserStore";
import {
  DashboardStats,
  FollowUpPayload,
  Handler,
  LabTest,
  ReportsSummary,
  Visit,
  VisitCreatePayload,
} from "./types";

const STORAGE_KEY = "visitpulse_api_url";
const MODE_KEY = "visitpulse_backend_mode";

export type BackendMode = "api" | "browser";

let activeMode: BackendMode = "api";

export function getActiveMode(): BackendMode {
  return activeMode;
}

export function setPreferredMode(mode: "auto" | BackendMode): void {
  if (typeof window === "undefined") return;
  if (mode === "auto") {
    window.localStorage.removeItem(MODE_KEY);
  } else {
    window.localStorage.setItem(MODE_KEY, mode);
    activeMode = mode;
  }
}

export function getDefaultApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
}

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
  }
  return getDefaultApiUrl().replace(/\/+$/, "");
}

export function setApiBaseUrl(url: string): void {
  if (typeof window === "undefined") return;
  const cleaned = url.trim().replace(/\/+$/, "");
  if (!cleaned) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, cleaned);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

/**
 * Check FastAPI health; if unreachable (e.g. static GitHub Pages without a hosted backend),
 * gracefully switch into Browser Storage Mode so every feature works standalone.
 */
export async function initConnection(): Promise<BackendMode> {
  if (typeof window !== "undefined") {
    const pref = window.localStorage.getItem(MODE_KEY);
    if (pref === "browser") {
      activeMode = "browser";
      return "browser";
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      await request("/health", { signal: controller.signal });
      activeMode = "api";
      return "api";
    } finally {
      clearTimeout(timer);
    }
  } catch {
    activeMode = "browser";
    return "browser";
  }
}

export async function fetchStats(): Promise<DashboardStats> {
  if (activeMode === "browser") return bsGetStats();
  return request("/api/stats");
}

// --- Handlers ---

export async function fetchHandlers(activeOnly = false): Promise<Handler[]> {
  if (activeMode === "browser") return bsListHandlers(activeOnly);
  return request(`/api/handlers${activeOnly ? "?active_only=true" : ""}`);
}

export async function createHandler(name: string, role: string): Promise<Handler> {
  if (activeMode === "browser") return bsCreateHandler(name, role);
  return request("/api/handlers", {
    method: "POST",
    body: JSON.stringify({ name, role }),
  });
}

export async function updateHandler(
  handlerId: number,
  payload: { name?: string; role?: string; is_active?: boolean }
): Promise<Handler> {
  if (activeMode === "browser") return bsUpdateHandler(handlerId, payload);
  return request(`/api/handlers/${handlerId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteHandler(handlerId: number): Promise<void> {
  if (activeMode === "browser") {
    bsDeleteHandler(handlerId);
    return;
  }
  return request(`/api/handlers/${handlerId}`, {
    method: "DELETE",
  });
}

// --- Lab Tests ---

export async function fetchLabTests(activeOnly = false): Promise<LabTest[]> {
  if (activeMode === "browser") return bsListLabTests(activeOnly);
  return request(`/api/tests${activeOnly ? "?active_only=true" : ""}`);
}

export async function createLabTest(name: string, sample_type: string): Promise<LabTest> {
  if (activeMode === "browser") return bsCreateLabTest(name, sample_type);
  return request("/api/tests", {
    method: "POST",
    body: JSON.stringify({ name, sample_type }),
  });
}

export async function updateLabTest(
  testId: number,
  payload: { name?: string; sample_type?: string; is_active?: boolean }
): Promise<LabTest> {
  if (activeMode === "browser") return bsUpdateLabTest(testId, payload);
  return request(`/api/tests/${testId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteLabTest(testId: number): Promise<void> {
  if (activeMode === "browser") {
    bsDeleteLabTest(testId);
    return;
  }
  return request(`/api/tests/${testId}`, {
    method: "DELETE",
  });
}

// --- Visits ---

export interface VisitQueryParams {
  q?: string;
  followup_required?: boolean;
  followup_status?: string;
  visit_category?: string;
  marketing_interest?: string;
}

export async function fetchVisits(params: VisitQueryParams = {}): Promise<Visit[]> {
  if (activeMode === "browser") return bsListVisits();
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.followup_required !== undefined) {
    search.set("followup_required", String(params.followup_required));
  }
  if (params.followup_status) search.set("followup_status", params.followup_status);
  if (params.visit_category) search.set("visit_category", params.visit_category);
  if (params.marketing_interest) search.set("marketing_interest", params.marketing_interest);

  const qs = search.toString();
  return request(`/api/visits${qs ? `?${qs}` : ""}`);
}

export async function createVisit(payload: VisitCreatePayload): Promise<Visit> {
  if (activeMode === "browser") return bsCreateVisit(payload);
  return request("/api/visits", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateFollowUp(visitId: number, payload: FollowUpPayload): Promise<Visit> {
  if (activeMode === "browser") return bsUpdateFollowUp(visitId, payload);
  return request(`/api/visits/${visitId}/followup`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteVisit(visitId: number): Promise<void> {
  if (activeMode === "browser") {
    bsDeleteVisit(visitId);
    return;
  }
  return request(`/api/visits/${visitId}`, {
    method: "DELETE",
  });
}

export async function seedSampleVisits(): Promise<Visit[]> {
  if (activeMode === "browser") return bsSeedSampleVisits();
  return request("/api/seed", {
    method: "POST",
  });
}

// --- Reports ---

export async function fetchReportsSummary(
  startDate?: string,
  endDate?: string
): Promise<ReportsSummary> {
  if (activeMode === "browser") return bsGetReportsSummary(startDate, endDate);
  const search = new URLSearchParams();
  if (startDate) search.set("start_date", startDate);
  if (endDate) search.set("end_date", endDate);
  const qs = search.toString();
  return request(`/api/reports/summary${qs ? `?${qs}` : ""}`);
}

export function downloadVisitsReportCsv(
  reportType: "all" | "pending_calls" | "marketing_leads" = "all",
  startDate?: string,
  endDate?: string
): void {
  if (activeMode === "browser") {
    bsDownloadVisitsCsv(reportType, startDate, endDate);
    return;
  }
  const search = new URLSearchParams();
  search.set("report_type", reportType);
  if (startDate) search.set("start_date", startDate);
  if (endDate) search.set("end_date", endDate);
  window.location.href = `${getApiBaseUrl()}/api/visits/export/csv?${search.toString()}`;
}

export function downloadSummaryReportCsv(
  summaryType: "category" | "handler",
  startDate?: string,
  endDate?: string
): void {
  if (activeMode === "browser") {
    bsDownloadSummaryCsv(summaryType, startDate, endDate);
    return;
  }
  const search = new URLSearchParams();
  search.set("summary_type", summaryType);
  if (startDate) search.set("start_date", startDate);
  if (endDate) search.set("end_date", endDate);
  window.location.href = `${getApiBaseUrl()}/api/reports/summary/csv?${search.toString()}`;
}
