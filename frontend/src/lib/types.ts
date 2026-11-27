export type FollowUpStatus =
  | "not_required"
  | "pending"
  | "no_answer"
  | "scheduled"
  | "completed";

export type MarketingInterest = "none" | "warm" | "hot" | "converted";

export const PATHOLOGY_VISIT_CATEGORIES = [
  "Sample Collection (Walk-in)",
  "Home Sample Collection",
  "Report Collection / Inquiry",
  "Health Package / Screening",
  "Doctor / Clinic Referral",
  "Repeat Test / Sample Redraw",
  "Billing & Package Pricing",
  "Complaint / Report Delay",
] as const;

export const HANDLER_ROLES = [
  "Reception / Front Desk",
  "Phlebotomist",
  "Lab Technician",
  "Follow-Up Executive",
  "Lab Manager",
] as const;

export const TEST_SAMPLE_TYPES = [
  "Blood",
  "Urine",
  "Stool / Swab",
  "Imaging / ECG",
  "Health Package",
  "Other",
] as const;

export interface Handler {
  id: number;
  name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface LabTest {
  id: number;
  name: string;
  sample_type: string;
  is_active: boolean;
  created_at: string;
}

export interface FollowUpLog {
  id: number;
  visit_id: number;
  handler_name: string;
  followup_status: FollowUpStatus;
  customer_feedback: string | null;
  satisfaction_rating: number | null;
  marketing_interest: MarketingInterest;
  marketing_notes: string | null;
  created_at: string;
}

export interface Visit {
  id: number;
  ticket_code: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  visit_category: string;
  tests_required: string[];
  visit_reason: string;
  actions_taken: string;
  handled_by: string | null;

  followup_required: boolean;
  followup_status: FollowUpStatus;
  assigned_executive: string | null;
  call_attempts: number;
  last_called_at: string | null;

  customer_feedback: string | null;
  satisfaction_rating: number | null;
  marketing_interest: MarketingInterest;
  marketing_notes: string | null;
  followup_logs: FollowUpLog[];

  created_at: string;
  updated_at: string;
}

export interface VisitCreatePayload {
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  visit_category: string;
  tests_required: string[];
  visit_reason: string;
  actions_taken: string;
  handled_by?: string | null;
  followup_required: boolean;
}

export interface FollowUpPayload {
  followup_status: FollowUpStatus;
  assigned_executive: string;
  increment_attempt: boolean;
  customer_feedback?: string | null;
  satisfaction_rating?: number | null;
  marketing_interest: MarketingInterest;
  marketing_notes?: string | null;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface DashboardStats {
  total_visits: number;
  followup_queued: number;
  pending_followups: number;
  completed_followups: number;
  marketing_leads: number;
  average_rating: number | null;
  by_category: CategoryCount[];
}

export interface CategoryReportRow {
  category: string;
  total_visits: number;
  followup_queued: number;
  completed_calls: number;
  marketing_leads: number;
  average_rating: number | null;
}

export interface HandlerReportRow {
  handler_name: string;
  total_visits: number;
  followup_queued: number;
  calls_logged: number;
  completed_calls: number;
  marketing_leads: number;
  average_rating: number | null;
}

export interface HandlerActivityRow {
  id: number;
  visit_id: number;
  ticket_code: string;
  customer_name: string;
  customer_phone: string;
  visit_category: string;
  handler_name: string;
  followup_status: FollowUpStatus;
  satisfaction_rating: number | null;
  customer_feedback: string | null;
  marketing_interest: MarketingInterest;
  marketing_notes: string | null;
  created_at: string;
}

export interface ReportsSummary {
  total_visits: number;
  by_category: CategoryReportRow[];
  by_handler: HandlerReportRow[];
}

export interface MarketingTip {
  title: string;
  tag: string;
  reason: string;
  pitch: string;
}

export interface MarketingInsights {
  previous_visits_count: number;
  last_visit_date: string | null;
  past_tests: string[];
  past_categories: string[];
  last_satisfaction_rating: number | null;
  last_marketing_interest: string | null;
  last_marketing_notes: string | null;
  tips: MarketingTip[];
}
