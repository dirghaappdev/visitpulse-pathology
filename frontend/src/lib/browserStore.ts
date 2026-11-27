import type {
  CategoryCount,
  CategoryReportRow,
  DashboardStats,
  FollowUpPayload,
  Handler,
  HandlerReportRow,
  LabTest,
  ReportsSummary,
  Visit,
  VisitCreatePayload,
} from "./types";

const VISITS_KEY = "visitpulse_browser_visits";
const HANDLERS_KEY = "visitpulse_browser_handlers";
const TESTS_KEY = "visitpulse_browser_tests";

const DEFAULT_HANDLERS: Omit<Handler, "id" | "created_at">[] = [
  { name: "Priya S.", role: "Reception / Front Desk", is_active: true },
  { name: "Rohan K.", role: "Phlebotomist", is_active: true },
  { name: "Amit D.", role: "Phlebotomist", is_active: true },
  { name: "Neha Verma", role: "Follow-Up Executive", is_active: true },
];

const DEFAULT_TESTS: Omit<LabTest, "id" | "created_at">[] = [
  { name: "CBC (Complete Blood Count)", sample_type: "Blood", is_active: true },
  { name: "Fasting Blood Sugar (FBS)", sample_type: "Blood", is_active: true },
  { name: "HbA1c", sample_type: "Blood", is_active: true },
  { name: "Lipid Profile", sample_type: "Blood", is_active: true },
  { name: "Thyroid Profile (T3, T4, TSH)", sample_type: "Blood", is_active: true },
  { name: "Liver Function Test (LFT)", sample_type: "Blood", is_active: true },
  { name: "Kidney Function Test (KFT)", sample_type: "Blood", is_active: true },
  { name: "Vitamin D (25-OH)", sample_type: "Blood", is_active: true },
  { name: "Vitamin B12", sample_type: "Blood", is_active: true },
  { name: "Urine Routine & Microscopy", sample_type: "Urine", is_active: true },
  { name: "Full Body Preventive Package", sample_type: "Health Package", is_active: true },
];

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function nextId<T extends { id: number }>(items: T[]): number {
  return items.reduce((max, item) => (item.id > max ? item.id : max), 0) + 1;
}

function getStoredVisits(): Visit[] {
  return readJson<Visit[]>(VISITS_KEY) || [];
}

function saveVisits(visits: Visit[]): void {
  writeJson(VISITS_KEY, visits);
}

// --- Handlers ---

export function bsListHandlers(activeOnly = false): Handler[] {
  let handlers = readJson<Handler[]>(HANDLERS_KEY);
  if (!handlers) {
    const now = new Date().toISOString();
    handlers = DEFAULT_HANDLERS.map((h, idx) => ({
      ...h,
      id: idx + 1,
      created_at: now,
    }));
    writeJson(HANDLERS_KEY, handlers);
  }
  const list = activeOnly ? handlers.filter((h) => h.is_active) : handlers;
  return [...list].sort((a, b) =>
    a.is_active === b.is_active ? a.name.localeCompare(b.name) : a.is_active ? -1 : 1
  );
}

export function bsCreateHandler(name: string, role: string): Handler {
  const cleanName = name.trim();
  const handlers = bsListHandlers();
  if (handlers.some((h) => h.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`Handler '${cleanName}' already exists.`);
  }
  const created: Handler = {
    id: nextId(handlers),
    name: cleanName,
    role: role.trim(),
    is_active: true,
    created_at: new Date().toISOString(),
  };
  writeJson(HANDLERS_KEY, [...handlers, created]);
  return created;
}

export function bsUpdateHandler(
  handlerId: number,
  payload: { name?: string; role?: string; is_active?: boolean }
): Handler {
  const handlers = bsListHandlers();
  const idx = handlers.findIndex((h) => h.id === handlerId);
  if (idx === -1) throw new Error("Handler not found");
  const updated: Handler = {
    ...handlers[idx],
    ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
    ...(payload.role !== undefined ? { role: payload.role.trim() } : {}),
    ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
  };
  handlers[idx] = updated;
  writeJson(HANDLERS_KEY, handlers);
  return updated;
}

export function bsDeleteHandler(handlerId: number): void {
  const handlers = bsListHandlers().filter((h) => h.id !== handlerId);
  writeJson(HANDLERS_KEY, handlers);
}

// --- Lab Tests ---

export function bsListLabTests(activeOnly = false): LabTest[] {
  let tests = readJson<LabTest[]>(TESTS_KEY);
  if (!tests) {
    const now = new Date().toISOString();
    tests = DEFAULT_TESTS.map((t, idx) => ({
      ...t,
      id: idx + 1,
      created_at: now,
    }));
    writeJson(TESTS_KEY, tests);
  }
  const list = activeOnly ? tests.filter((t) => t.is_active) : tests;
  return [...list].sort((a, b) =>
    a.is_active === b.is_active ? a.name.localeCompare(b.name) : a.is_active ? -1 : 1
  );
}

export function bsCreateLabTest(name: string, sampleType: string): LabTest {
  const cleanName = name.trim();
  const tests = bsListLabTests();
  if (tests.some((t) => t.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`Test '${cleanName}' already exists.`);
  }
  const created: LabTest = {
    id: nextId(tests),
    name: cleanName,
    sample_type: sampleType.trim(),
    is_active: true,
    created_at: new Date().toISOString(),
  };
  writeJson(TESTS_KEY, [...tests, created]);
  return created;
}

export function bsUpdateLabTest(
  testId: number,
  payload: { name?: string; sample_type?: string; is_active?: boolean }
): LabTest {
  const tests = bsListLabTests();
  const idx = tests.findIndex((t) => t.id === testId);
  if (idx === -1) throw new Error("Test not found");
  const updated: LabTest = {
    ...tests[idx],
    ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
    ...(payload.sample_type !== undefined ? { sample_type: payload.sample_type.trim() } : {}),
    ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
  };
  tests[idx] = updated;
  writeJson(TESTS_KEY, tests);
  return updated;
}

export function bsDeleteLabTest(testId: number): void {
  const tests = bsListLabTests().filter((t) => t.id !== testId);
  writeJson(TESTS_KEY, tests);
}

// --- Visits ---

export function bsListVisits(): Visit[] {
  return [...getStoredVisits()].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id
  );
}

export function bsCreateVisit(payload: VisitCreatePayload): Visit {
  const visits = getStoredVisits();
  const tests = Array.from(
    new Set(payload.tests_required.map((t) => t.trim()).filter(Boolean))
  );
  let reason = payload.visit_reason.trim();
  if (!reason && tests.length === 0) {
    throw new Error("Select at least one test required or enter a visit note/reason.");
  }
  if (!reason && tests.length > 0) {
    reason = tests.join(", ");
  }

  const id = nextId(visits);
  const year = new Date().getUTCFullYear();
  const now = new Date().toISOString();
  const needsFollowup = Boolean(payload.followup_required);

  const created: Visit = {
    id,
    ticket_code: `LAB-${year}-${String(id).padStart(4, "0")}`,
    customer_name: payload.customer_name.trim(),
    customer_phone: payload.customer_phone.trim(),
    customer_email: payload.customer_email?.trim() || null,
    visit_category: payload.visit_category.trim(),
    tests_required: tests,
    visit_reason: reason,
    actions_taken: payload.actions_taken.trim(),
    handled_by: payload.handled_by?.trim() || null,
    followup_required: needsFollowup,
    followup_status: needsFollowup ? "pending" : "not_required",
    assigned_executive: null,
    call_attempts: 0,
    last_called_at: null,
    customer_feedback: null,
    satisfaction_rating: null,
    marketing_interest: "none",
    marketing_notes: null,
    created_at: now,
    updated_at: now,
  };

  saveVisits([created, ...visits]);
  return created;
}

export function bsUpdateFollowUp(visitId: number, payload: FollowUpPayload): Visit {
  const visits = getStoredVisits();
  const idx = visits.findIndex((v) => v.id === visitId);
  if (idx === -1) throw new Error("Visit not found");
  const current = visits[idx];
  const now = new Date().toISOString();

  const updated: Visit = {
    ...current,
    followup_required: payload.followup_status !== "not_required",
    followup_status: payload.followup_status,
    assigned_executive:
      payload.assigned_executive !== undefined
        ? payload.assigned_executive?.trim() || null
        : current.assigned_executive,
    call_attempts: payload.increment_attempt ? current.call_attempts + 1 : current.call_attempts,
    last_called_at: payload.increment_attempt ? now : current.last_called_at,
    customer_feedback:
      payload.customer_feedback !== undefined
        ? payload.customer_feedback?.trim() || null
        : current.customer_feedback,
    satisfaction_rating:
      payload.satisfaction_rating !== undefined
        ? payload.satisfaction_rating
        : current.satisfaction_rating,
    marketing_interest: payload.marketing_interest,
    marketing_notes:
      payload.marketing_notes !== undefined
        ? payload.marketing_notes?.trim() || null
        : current.marketing_notes,
    updated_at: now,
  };

  visits[idx] = updated;
  saveVisits(visits);
  return updated;
}

export function bsDeleteVisit(visitId: number): void {
  saveVisits(getStoredVisits().filter((v) => v.id !== visitId));
}

export function bsSeedSampleVisits(): Visit[] {
  const existing = getStoredVisits();
  if (existing.length > 0) return bsListVisits();
  const now = new Date().toISOString();

  const samples: Visit[] = [
    {
      id: 1,
      ticket_code: "LAB-2026-0001",
      customer_name: "Aarav Mehta",
      customer_phone: "+91 98201 44120",
      customer_email: "aarav.mehta@example.com",
      visit_category: "Sample Collection (Walk-in)",
      tests_required: ["Fasting Blood Sugar (FBS)", "HbA1c", "Lipid Profile"],
      visit_reason: "Fasting morning walk-in blood draw.",
      actions_taken: "Sample collected & barcoded, receipt issued, 6 PM report ETA shared.",
      handled_by: "Priya S.",
      followup_required: true,
      followup_status: "pending",
      assigned_executive: null,
      call_attempts: 0,
      last_called_at: null,
      customer_feedback: null,
      satisfaction_rating: null,
      marketing_interest: "none",
      marketing_notes: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      ticket_code: "LAB-2026-0002",
      customer_name: "Sneha Kulkarni",
      customer_phone: "+91 97654 22019",
      customer_email: "sneha.k@example.com",
      visit_category: "Health Package / Screening",
      tests_required: ["Full Body Preventive Package", "Vitamin D (25-OH)"],
      visit_reason: "Booked preventive screening panel.",
      actions_taken:
        "Completed registration, applied package discount, collected blood & urine samples.",
      handled_by: "Rohan K.",
      followup_required: true,
      followup_status: "completed",
      assigned_executive: "Neha Verma",
      call_attempts: 1,
      last_called_at: now,
      customer_feedback:
        "Painless blood draw and clean waiting area. Received digital report on time.",
      satisfaction_rating: 5,
      marketing_interest: "hot",
      marketing_notes:
        "Interested in booking the Annual Family Preventive Package for 3 family members next month.",
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      ticket_code: "LAB-2026-0003",
      customer_name: "Vikram Joshi",
      customer_phone: "+91 98112 77341",
      customer_email: null,
      visit_category: "Billing & Package Pricing",
      tests_required: ["Vitamin D (25-OH)", "Vitamin B12", "Thyroid Profile (T3, T4, TSH)"],
      visit_reason: "Requested rate card for vitamin & thyroid tests.",
      actions_taken: "Shared package pricing brochure and fasting instructions.",
      handled_by: "Priya S.",
      followup_required: false,
      followup_status: "not_required",
      assigned_executive: null,
      call_attempts: 0,
      last_called_at: null,
      customer_feedback: null,
      satisfaction_rating: null,
      marketing_interest: "none",
      marketing_notes: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 4,
      ticket_code: "LAB-2026-0004",
      customer_name: "Meera Nair",
      customer_phone: "+91 99001 55318",
      customer_email: "meera.nair@example.com",
      visit_category: "Home Sample Collection",
      tests_required: ["CBC (Complete Blood Count)", "Kidney Function Test (KFT)"],
      visit_reason: "Morning home phlebotomist visit for elderly parent.",
      actions_taken: "Confirmed 7:30 AM home collection slot and sent SMS confirmation.",
      handled_by: "Amit D.",
      followup_required: true,
      followup_status: "scheduled",
      assigned_executive: "Neha Verma",
      call_attempts: 1,
      last_called_at: now,
      customer_feedback:
        "Requested callback at 5 PM to confirm report delivery and phlebotomist experience.",
      satisfaction_rating: null,
      marketing_interest: "warm",
      marketing_notes: "Interested in quarterly home-collection senior care subscription.",
      created_at: now,
      updated_at: now,
    },
  ];
  saveVisits(samples);
  return bsListVisits();
}

// --- Stats & Reports ---

export function bsGetStats(): DashboardStats {
  const visits = getStoredVisits();
  const ratings = visits
    .map((v) => v.satisfaction_rating)
    .filter((r): r is number => r !== null);
  const catCounts = new Map<string, number>();
  for (const v of visits) {
    catCounts.set(v.visit_category, (catCounts.get(v.visit_category) || 0) + 1);
  }
  const by_category: CategoryCount[] = Array.from(catCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total_visits: visits.length,
    followup_queued: visits.filter((v) => v.followup_required).length,
    pending_followups: visits.filter(
      (v) =>
        v.followup_required &&
        ["pending", "no_answer", "scheduled"].includes(v.followup_status)
    ).length,
    completed_followups: visits.filter((v) => v.followup_status === "completed").length,
    marketing_leads: visits.filter((v) =>
      ["warm", "hot", "converted"].includes(v.marketing_interest)
    ).length,
    average_rating:
      ratings.length > 0
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 100) / 100
        : null,
    by_category,
  };
}

function filterByDate(visits: Visit[], startDate?: string, endDate?: string): Visit[] {
  return visits.filter((v) => {
    const day = v.created_at.slice(0, 10);
    if (startDate && day < startDate) return false;
    if (endDate && day > endDate) return false;
    return true;
  });
}

export function bsGetReportsSummary(startDate?: string, endDate?: string): ReportsSummary {
  const visits = filterByDate(getStoredVisits(), startDate, endDate);
  const catMap = new Map<
    string,
    { total: number; queued: number; done: number; leads: number; ratings: number[] }
  >();
  const handlerMap = new Map<
    string,
    { total: number; queued: number; done: number; ratings: number[] }
  >();

  for (const v of visits) {
    const c = catMap.get(v.visit_category) || {
      total: 0,
      queued: 0,
      done: 0,
      leads: 0,
      ratings: [],
    };
    c.total += 1;
    if (v.followup_required) c.queued += 1;
    if (v.followup_status === "completed") c.done += 1;
    if (["warm", "hot", "converted"].includes(v.marketing_interest)) c.leads += 1;
    if (v.satisfaction_rating !== null) c.ratings.push(v.satisfaction_rating);
    catMap.set(v.visit_category, c);

    const hName = v.handled_by || "Unassigned";
    const h = handlerMap.get(hName) || { total: 0, queued: 0, done: 0, ratings: [] };
    h.total += 1;
    if (v.followup_required) h.queued += 1;
    if (v.followup_status === "completed") h.done += 1;
    if (v.satisfaction_rating !== null) h.ratings.push(v.satisfaction_rating);
    handlerMap.set(hName, h);
  }

  const by_category: CategoryReportRow[] = Array.from(catMap.entries())
    .map(([category, d]) => ({
      category,
      total_visits: d.total,
      followup_queued: d.queued,
      completed_calls: d.done,
      marketing_leads: d.leads,
      average_rating:
        d.ratings.length > 0
          ? Math.round((d.ratings.reduce((a, b) => a + b, 0) / d.ratings.length) * 100) / 100
          : null,
    }))
    .sort((a, b) => b.total_visits - a.total_visits);

  const by_handler: HandlerReportRow[] = Array.from(handlerMap.entries())
    .map(([handler_name, d]) => ({
      handler_name,
      total_visits: d.total,
      followup_queued: d.queued,
      completed_calls: d.done,
      average_rating:
        d.ratings.length > 0
          ? Math.round((d.ratings.reduce((a, b) => a + b, 0) / d.ratings.length) * 100) / 100
          : null,
    }))
    .sort((a, b) => b.total_visits - a.total_visits);

  return { total_visits: visits.length, by_category, by_handler };
}

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, rows: unknown[][]): void {
  const csv = rows.map((r) => r.map(escapeCsv).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function bsDownloadVisitsCsv(
  reportType: "all" | "pending_calls" | "marketing_leads" = "all",
  startDate?: string,
  endDate?: string
): void {
  let visits = filterByDate(bsListVisits(), startDate, endDate);
  let filename = "pathology-visits-report.csv";
  if (reportType === "pending_calls") {
    visits = visits.filter(
      (v) =>
        v.followup_required &&
        ["pending", "no_answer", "scheduled"].includes(v.followup_status)
    );
    filename = "pending-executive-calls.csv";
  } else if (reportType === "marketing_leads") {
    visits = visits.filter((v) => ["warm", "hot", "converted"].includes(v.marketing_interest));
    filename = "pathology-marketing-leads.csv";
  }

  const rows: unknown[][] = [
    [
      "Ticket Code",
      "Created At",
      "Customer Name",
      "Phone",
      "Email",
      "Visit Category",
      "Tests Required",
      "Visit Reason",
      "Actions Taken",
      "Handled By",
      "Follow-Up Queued",
      "Follow-Up Status",
      "Assigned Executive",
      "Call Attempts",
      "Satisfaction Rating",
      "Customer Feedback",
      "Marketing Interest",
      "Marketing Notes",
    ],
    ...visits.map((v) => [
      v.ticket_code,
      v.created_at,
      v.customer_name,
      v.customer_phone,
      v.customer_email || "",
      v.visit_category,
      (v.tests_required || []).join("; "),
      v.visit_reason,
      v.actions_taken,
      v.handled_by || "",
      v.followup_required ? "Yes" : "No",
      v.followup_status,
      v.assigned_executive || "",
      v.call_attempts,
      v.satisfaction_rating ?? "",
      v.customer_feedback || "",
      v.marketing_interest,
      v.marketing_notes || "",
    ]),
  ];
  triggerCsvDownload(filename, rows);
}

export function bsDownloadSummaryCsv(
  summaryType: "category" | "handler",
  startDate?: string,
  endDate?: string
): void {
  const summary = bsGetReportsSummary(startDate, endDate);
  if (summaryType === "category") {
    const rows: unknown[][] = [
      [
        "Pathology Visit Category",
        "Total Visits",
        "Follow-Up Queued",
        "Completed Calls",
        "Marketing Leads",
        "Avg Satisfaction Rating",
      ],
      ...summary.by_category.map((r) => [
        r.category,
        r.total_visits,
        r.followup_queued,
        r.completed_calls,
        r.marketing_leads,
        r.average_rating ?? "",
      ]),
    ];
    triggerCsvDownload("pathology-category-summary.csv", rows);
  } else {
    const rows: unknown[][] = [
      [
        "Handled By",
        "Total Visits",
        "Follow-Up Queued",
        "Completed Calls",
        "Avg Satisfaction Rating",
      ],
      ...summary.by_handler.map((r) => [
        r.handler_name,
        r.total_visits,
        r.followup_queued,
        r.completed_calls,
        r.average_rating ?? "",
      ]),
    ];
    triggerCsvDownload("pathology-handler-summary.csv", rows);
  }
}
