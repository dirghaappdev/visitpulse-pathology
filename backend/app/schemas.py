from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator

FollowUpStatus = Literal["not_required", "pending", "no_answer", "scheduled", "completed"]
MarketingInterest = Literal["none", "warm", "hot", "converted"]


class HandlerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    role: str = Field(default="Reception / Front Desk", min_length=1, max_length=60)


class HandlerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    role: str | None = Field(default=None, min_length=1, max_length=60)
    is_active: bool | None = None


class HandlerOut(BaseModel):
    id: int
    name: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class LabTestCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=140)
    sample_type: str = Field(default="Blood", min_length=1, max_length=60)


class LabTestUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    sample_type: str | None = Field(default=None, min_length=1, max_length=60)
    is_active: bool | None = None


class LabTestOut(BaseModel):
    id: int
    name: str
    sample_type: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class VisitBase(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=120)
    customer_phone: str = Field(..., min_length=3, max_length=40)
    customer_email: str | None = Field(default=None, max_length=160)
    visit_category: str = Field(
        default="Sample Collection (Walk-in)", min_length=1, max_length=80
    )
    tests_required: list[str] = Field(default_factory=list)
    visit_reason: str = Field(default="")
    actions_taken: str = Field(..., min_length=1)
    handled_by: str = Field(..., min_length=1, max_length=100)
    followup_required: bool = True

    @field_validator("handled_by")
    @classmethod
    def require_non_empty_intake_handler(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Handler selection (Handled By) is required before saving a visit.")
        return cleaned


class VisitCreate(VisitBase):
    pass


class VisitUpdate(BaseModel):
    customer_name: str | None = Field(default=None, min_length=1, max_length=120)
    customer_phone: str | None = Field(default=None, min_length=3, max_length=40)
    customer_email: str | None = Field(default=None, max_length=160)
    visit_category: str | None = Field(default=None, min_length=1, max_length=80)
    tests_required: list[str] | None = None
    visit_reason: str | None = None
    actions_taken: str | None = Field(default=None, min_length=1)
    handled_by: str | None = Field(default=None, max_length=100)
    followup_required: bool | None = None


class FollowUpUpdate(BaseModel):
    followup_status: FollowUpStatus
    assigned_executive: str = Field(..., min_length=1, max_length=100)
    increment_attempt: bool = True
    customer_feedback: str | None = None
    satisfaction_rating: int | None = Field(default=None, ge=1, le=5)
    marketing_interest: MarketingInterest = "none"
    marketing_notes: str | None = None

    @field_validator("assigned_executive")
    @classmethod
    def require_non_empty_handler(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Handler selection is required before saving call/feedback.")
        return cleaned


class FollowUpLogOut(BaseModel):
    id: int
    visit_id: int
    handler_name: str
    followup_status: str
    customer_feedback: str | None
    satisfaction_rating: int | None
    marketing_interest: str
    marketing_notes: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class VisitOut(BaseModel):
    id: int
    ticket_code: str
    customer_name: str
    customer_phone: str
    customer_email: str | None
    visit_category: str
    tests_required: list[str] = Field(default_factory=list)
    visit_reason: str
    actions_taken: str
    handled_by: str | None

    followup_required: bool
    followup_status: str
    assigned_executive: str | None
    call_attempts: int
    last_called_at: datetime | None

    customer_feedback: str | None
    satisfaction_rating: int | None
    marketing_interest: str
    marketing_notes: str | None
    followup_logs: list[FollowUpLogOut] = Field(default_factory=list)

    created_at: datetime
    updated_at: datetime

    @field_validator("tests_required", mode="before")
    @classmethod
    def coerce_tests_list(cls, value):
        if value is None:
            return []
        return value

    model_config = {"from_attributes": True}


class CategoryCount(BaseModel):
    category: str
    count: int


class DashboardStats(BaseModel):
    total_visits: int
    followup_queued: int
    pending_followups: int
    completed_followups: int
    marketing_leads: int
    average_rating: float | None
    by_category: list[CategoryCount]


class CategoryReportRow(BaseModel):
    category: str
    total_visits: int
    followup_queued: int
    completed_calls: int
    marketing_leads: int
    average_rating: float | None


class HandlerReportRow(BaseModel):
    handler_name: str
    total_visits: int
    followup_queued: int
    calls_logged: int
    completed_calls: int
    marketing_leads: int
    average_rating: float | None


class HandlerActivityRow(BaseModel):
    id: int
    visit_id: int
    ticket_code: str
    customer_name: str
    customer_phone: str
    visit_category: str
    handler_name: str
    followup_status: str
    satisfaction_rating: int | None
    customer_feedback: str | None
    marketing_interest: str
    marketing_notes: str | None
    created_at: datetime


class ReportsSummary(BaseModel):
    total_visits: int
    by_category: list[CategoryReportRow]
    by_handler: list[HandlerReportRow]


class MarketingTipOut(BaseModel):
    title: str
    tag: str
    reason: str
    pitch: str


class MarketingInsightsOut(BaseModel):
    previous_visits_count: int
    last_visit_date: datetime | None
    past_tests: list[str]
    past_categories: list[str]
    last_satisfaction_rating: int | None
    last_marketing_interest: str | None
    last_marketing_notes: str | None
    tips: list[MarketingTipOut]
