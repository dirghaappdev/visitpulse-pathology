import {
  DashboardStats,
  FollowUpPayload,
  Handler,
  HandlerActivityRow,
  LabTest,
  MarketingInsights,
  ReportsSummary,
  Visit,
  VisitCreatePayload,
} from "./types";

const STORAGE_KEY = "visitpulse_api_url";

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

export async function checkHealth(): Promise<{ status: string; service: string }> {
  return request("/health");
}

export async function fetchStats(): Promise<DashboardStats> {
  return request("/api/stats");
}

// --- Handlers ---

export async function fetchHandlers(activeOnly = false): Promise<Handler[]> {
  return request(`/api/handlers${activeOnly ? "?active_only=true" : ""}`);
}

export async function createHandler(name: string, role: string): Promise<Handler> {
  return request("/api/handlers", {
    method: "POST",
    body: JSON.stringify({ name, role }),
  });
}

export async function updateHandler(
  handlerId: number,
  payload: { name?: string; role?: string; is_active?: boolean }
): Promise<Handler> {
  return request(`/api/handlers/${handlerId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteHandler(handlerId: number): Promise<void> {
  return request(`/api/handlers/${handlerId}`, {
    method: "DELETE",
  });
}

// --- Lab Tests ---

export async function fetchLabTests(activeOnly = false): Promise<LabTest[]> {
  return request(`/api/tests${activeOnly ? "?active_only=true" : ""}`);
}

export async function createLabTest(name: string, sample_type: string): Promise<LabTest> {
  return request("/api/tests", {
    method: "POST",
    body: JSON.stringify({ name, sample_type }),
  });
}

export async function updateLabTest(
  testId: number,
  payload: { name?: string; sample_type?: string; is_active?: boolean }
): Promise<LabTest> {
  return request(`/api/tests/${testId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteLabTest(testId: number): Promise<void> {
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
  return request("/api/visits", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateFollowUp(visitId: number, payload: FollowUpPayload): Promise<Visit> {
  return request(`/api/visits/${visitId}/followup`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteVisit(visitId: number, adminPin: string): Promise<void> {
  return request(`/api/visits/${visitId}`, {
    method: "DELETE",
    headers: {
      "X-Admin-Pin": adminPin.trim(),
    },
  });
}

// --- Reports ---

export async function fetchReportsSummary(
  startDate?: string,
  endDate?: string
): Promise<ReportsSummary> {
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
  const search = new URLSearchParams();
  search.set("summary_type", summaryType);
  if (startDate) search.set("start_date", startDate);
  if (endDate) search.set("end_date", endDate);
  window.location.href = `${getApiBaseUrl()}/api/reports/summary/csv?${search.toString()}`;
}

export async function fetchHandlerActivityReport(params: {
  handlerName?: string;
  startDate?: string;
  endDate?: string;
}): Promise<HandlerActivityRow[]> {
  const search = new URLSearchParams();
  if (params.handlerName) search.set("handler_name", params.handlerName);
  if (params.startDate) search.set("start_date", params.startDate);
  if (params.endDate) search.set("end_date", params.endDate);
  const qs = search.toString();
  return request(`/api/reports/handler-activity${qs ? `?${qs}` : ""}`);
}

export function downloadHandlerActivityCsv(params: {
  handlerName?: string;
  startDate?: string;
  endDate?: string;
}): void {
  const search = new URLSearchParams();
  if (params.handlerName) search.set("handler_name", params.handlerName);
  if (params.startDate) search.set("start_date", params.startDate);
  if (params.endDate) search.set("end_date", params.endDate);
  window.location.href = `${getApiBaseUrl()}/api/reports/handler-activity/csv?${search.toString()}`;
}

// --- Marketing Tips ---

export async function fetchMarketingInsights(params: {
  phone?: string;
  tests?: string[];
  category?: string;
}): Promise<MarketingInsights> {
  const search = new URLSearchParams();
  if (params.phone && params.phone.trim()) search.set("phone", params.phone.trim());
  if (params.tests && params.tests.length > 0) {
    search.set("tests", params.tests.join(","));
  }
  if (params.category) search.set("category", params.category);
  const qs = search.toString();
  return request(`/api/marketing-tips${qs ? `?${qs}` : ""}`);
}

export async function fetchVisitMarketingInsights(
  visitId: number
): Promise<MarketingInsights> {
  return request(`/api/visits/${visitId}/marketing-tips`);
}
