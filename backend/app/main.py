import csv
import io
import os
import re
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import String, cast, func, inspect, or_, text
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine, get_db
from .models import FollowUpLog, Handler, LabTest, Visit
from .schemas import (
    CategoryCount,
    CategoryReportRow,
    DashboardStats,
    FollowUpUpdate,
    HandlerActivityRow,
    HandlerCreate,
    HandlerOut,
    HandlerReportRow,
    HandlerUpdate,
    LabTestCreate,
    LabTestOut,
    LabTestUpdate,
    MarketingInsightsOut,
    MarketingTipOut,
    ReportsSummary,
    VisitCreate,
    VisitOut,
    VisitUpdate,
)

PATHOLOGY_CATEGORIES = [
    "Sample Collection (Walk-in)",
    "Home Sample Collection",
    "Report Collection / Inquiry",
    "Health Package / Screening",
    "Doctor / Clinic Referral",
    "Repeat Test / Sample Redraw",
    "Billing & Package Pricing",
    "Complaint / Report Delay",
]

DEFAULT_LAB_TESTS = [
    ("CBC (Complete Blood Count)", "Blood"),
    ("Fasting Blood Sugar (FBS)", "Blood"),
    ("HbA1c", "Blood"),
    ("Lipid Profile", "Blood"),
    ("Thyroid Profile (T3, T4, TSH)", "Blood"),
    ("Liver Function Test (LFT)", "Blood"),
    ("Kidney Function Test (KFT)", "Blood"),
    ("Vitamin D (25-OH)", "Blood"),
    ("Vitamin B12", "Blood"),
    ("Urine Routine & Microscopy", "Urine"),
    ("Full Body Preventive Package", "Health Package"),
]


def _ensure_clean_schema() -> None:
    """Create tables, migrate columns if needed, and seed default lab tests once."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    tests_existed = "lab_tests" in existing_tables

    Base.metadata.create_all(bind=engine)

    if "visits" in existing_tables:
        cols = {c["name"] for c in inspector.get_columns("visits")}
        legacy_cols = [
            "device_submitted",
            "device_type",
            "device_brand_model",
            "device_serial",
            "device_condition",
        ]
        with engine.begin() as conn:
            if any(col in cols for col in legacy_cols):
                conn.execute(text("DROP INDEX IF EXISTS ix_visits_device_submitted"))
                for col in legacy_cols:
                    if col in cols:
                        conn.execute(text(f"ALTER TABLE visits DROP COLUMN {col}"))
            if "tests_required" not in cols:
                if engine.dialect.name == "postgresql":
                    conn.execute(
                        text("ALTER TABLE visits ADD COLUMN tests_required JSON NOT NULL DEFAULT '[]'::json")
                    )
                else:
                    conn.execute(
                        text("ALTER TABLE visits ADD COLUMN tests_required TEXT DEFAULT '[]'")
                    )

    with SessionLocal() as db:
        if not tests_existed and db.query(LabTest).count() == 0:
            db.add_all([LabTest(name=n, sample_type=s) for n, s in DEFAULT_LAB_TESTS])
            db.commit()


_ensure_clean_schema()

app = FastAPI(
    title="VisitPulse Pathology API",
    description="Pathology Lab Customer Visit Intake, Tests, Handlers & Executive Follow-Up API",
    version="1.3.0",
)

raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False if "*" in allowed_origins else True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _generate_ticket_code(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    max_id = db.query(func.max(Visit.id)).scalar() or 0
    return f"LAB-{year}-{max_id + 1:04d}"


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _clean_tests_list(tests: list[str] | None) -> list[str]:
    if not tests:
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in tests:
        name = item.strip()
        if name and name.lower() not in seen:
            seen.add(name.lower())
            cleaned.append(name)
    return cleaned


def _normalize_phone(phone: str | None) -> str:
    if not phone:
        return ""
    digits = re.sub(r"\D", "", phone)
    return digits[-10:] if len(digits) > 10 else digits


def _find_matching_visits_by_phone(
    db: Session, phone: str | None, exclude_visit_id: int | None = None
) -> list[Visit]:
    norm = _normalize_phone(phone)
    if len(norm) < 6:
        return []
    all_visits = db.query(Visit).order_by(Visit.created_at.desc(), Visit.id.desc()).all()
    matched: list[Visit] = []
    for v in all_visits:
        if exclude_visit_id is not None and v.id == exclude_visit_id:
            continue
        if _normalize_phone(v.customer_phone) == norm:
            matched.append(v)
    return matched


def _build_marketing_insights(
    past_visits: list[Visit],
    current_tests: list[str],
    visit_category: str | None = None,
) -> MarketingInsightsOut:
    past_tests: list[str] = []
    seen_past_tests: set[str] = set()
    past_categories: list[str] = []
    seen_cats: set[str] = set()

    for v in past_visits:
        if v.visit_category and v.visit_category not in seen_cats:
            seen_cats.add(v.visit_category)
            past_categories.append(v.visit_category)
        for t in v.tests_required or []:
            if t.lower() not in seen_past_tests:
                seen_past_tests.add(t.lower())
                past_tests.append(t)

    latest = past_visits[0] if past_visits else None
    last_rating = next(
        (v.satisfaction_rating for v in past_visits if v.satisfaction_rating is not None),
        None,
    )
    last_interest = next(
        (v.marketing_interest for v in past_visits if v.marketing_interest and v.marketing_interest != "none"),
        latest.marketing_interest if latest else None,
    )
    last_notes = next(
        (v.marketing_notes for v in past_visits if v.marketing_notes),
        None,
    )

    combined_text = " ".join(
        [*(current_tests or []), *past_tests, visit_category or "", *past_categories]
    ).lower()

    tips: list[MarketingTipOut] = []

    # 1. Past relationship & service recovery / follow-up tips
    if last_rating is not None and last_rating <= 3:
        tips.append(
            MarketingTipOut(
                title="Prioritize Service Recovery First",
                tag="Past History",
                reason=f"Previous satisfaction rating was {last_rating}/5.",
                pitch="Confirm today's wait time and report delivery are smooth before pitching any package.",
            )
        )

    if last_notes:
        tips.append(
            MarketingTipOut(
                title="Continue Previous Marketing Discussion",
                tag="Past History",
                reason=f"Earlier lead status: {(last_interest or 'warm').upper()}",
                pitch=f"Follow up on previous note: \"{last_notes}\"",
            )
        )

    if len(past_visits) >= 1:
        sample_history = ", ".join(past_tests[:3]) if past_tests else (past_categories[0] if past_categories else "previous visit")
        tips.append(
            MarketingTipOut(
                title="Returning Patient Loyalty & Family Add-On",
                tag="Repeat Visitor",
                reason=f"{len(past_visits)} past visit(s) on record ({sample_history}).",
                pitch="Thank them for returning to LIFE-SPAN and offer a family preventive package discount or free morning home collection.",
            )
        )

    # 2. Pathology test-based cross-sell & recall tips
    if any(k in combined_text for k in ("hba1c", "sugar", "fbs", "ppbs", "glucose", "diabet")):
        tips.append(
            MarketingTipOut(
                title="90-Day HbA1c & Diabetic Care Combo",
                tag="Test Insight",
                reason="Blood sugar / HbA1c test detected.",
                pitch="Suggest a 3-month HbA1c reminder and pairing with Kidney Function (KFT) + Lipid Profile for complete diabetes monitoring.",
            )
        )

    if any(k in combined_text for k in ("thyroid", "tsh", "t3", "t4")):
        tips.append(
            MarketingTipOut(
                title="Vitamin D & B12 Energy Check + 3–6 Mo Recall",
                tag="Test Insight",
                reason="Thyroid profile detected.",
                pitch="Mention Vitamin D & B12 screening (commonly checked with thyroid for fatigue) and offer an automated 3–6 month TSH reminder.",
            )
        )

    if any(k in combined_text for k in ("lipid", "cholesterol", "cardiac", "heart", "ecg")):
        tips.append(
            MarketingTipOut(
                title="Heart & Metabolic Wellness Upgrade",
                tag="Test Insight",
                reason="Lipid / cardiac screening detected.",
                pitch="Recommend upgrading to the Preventive Heart & Wellness Panel (Lipid, Fasting Sugar, LFT, KFT) on their next checkup.",
            )
        )

    if any(k in combined_text for k in ("vitamin", "b12", "cbc", "ferritin", "iron", "hemoglobin")):
        tips.append(
            MarketingTipOut(
                title="8–12 Week Post-Supplement Re-Check",
                tag="Test Insight",
                reason="Vitamin / CBC / Iron profile detected.",
                pitch="Inform them that follow-up checks in 8–12 weeks help track supplement progress—offer easy WhatsApp/phone home collection booking.",
            )
        )

    if any(k in combined_text for k in ("lft", "liver", "kft", "kidney", "renal", "creatinine", "uric")):
        tips.append(
            MarketingTipOut(
                title="Full Body Preventive Package Value Pitch",
                tag="Test Insight",
                reason="Organ function test (LFT/KFT) detected.",
                pitch="Show how the Full Body Preventive Package covers CBC, Sugar, Thyroid, Liver, and Kidney together at better value than individual tests.",
            )
        )

    if any(k in combined_text for k in ("package", "preventive", "full body", "screening")):
        tips.append(
            MarketingTipOut(
                title="Family & Spouse Preventive Bundle",
                tag="Package Upsell",
                reason="Interested in health screening package.",
                pitch="Pitch a spouse or senior-parent add-on package with priority morning home sample collection.",
            )
        )

    if "home" in (visit_category or "").lower() or any("home" in c.lower() for c in past_categories):
        tips.append(
            MarketingTipOut(
                title="Priority Morning Home Collection",
                tag="Convenience",
                reason="Patient prefers home phlebotomy.",
                pitch="Highlight LIFE-SPAN's early-morning home sample pickup for routine follow-ups or elderly family members.",
            )
        )

    if not tips:
        tips.append(
            MarketingTipOut(
                title="Preventive Checkup & Home Collection Awareness",
                tag="General Tip",
                reason="Great opportunity to introduce LIFE-SPAN packages.",
                pitch="Share our Full Body Preventive Package brochure and let them know morning home sample collection is available on call.",
            )
        )

    return MarketingInsightsOut(
        previous_visits_count=len(past_visits),
        last_visit_date=latest.created_at if latest else None,
        past_tests=past_tests,
        past_categories=past_categories,
        last_satisfaction_rating=last_rating,
        last_marketing_interest=last_interest,
        last_marketing_notes=last_notes,
        tips=tips[:5],
    )


def _apply_date_range(query, start_date: date | None, end_date: date | None):
    if start_date:
        start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        query = query.filter(Visit.created_at >= start_dt)
    if end_date:
        end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        query = query.filter(Visit.created_at <= end_dt)
    return query


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "visitpulse-fastapi"}


@app.get("/api/categories", response_model=list[str])
def get_categories():
    return PATHOLOGY_CATEGORIES


# --- Handlers (Admin-managed staff dropdown) ---


@app.get("/api/handlers", response_model=list[HandlerOut])
def list_handlers(
    active_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    query = db.query(Handler)
    if active_only:
        query = query.filter(Handler.is_active.is_(True))
    return query.order_by(Handler.is_active.desc(), Handler.name.asc()).all()


@app.post("/api/handlers", response_model=HandlerOut, status_code=201)
def create_handler(payload: HandlerCreate, db: Session = Depends(get_db)):
    clean_name = payload.name.strip()
    existing = db.query(Handler).filter(func.lower(Handler.name) == clean_name.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Handler '{clean_name}' already exists.")

    handler = Handler(name=clean_name, role=payload.role.strip())
    db.add(handler)
    db.commit()
    db.refresh(handler)
    return handler


@app.patch("/api/handlers/{handler_id}", response_model=HandlerOut)
def update_handler(handler_id: int, payload: HandlerUpdate, db: Session = Depends(get_db)):
    handler = db.query(Handler).filter(Handler.id == handler_id).first()
    if not handler:
        raise HTTPException(status_code=404, detail="Handler not found")

    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        clean_name = data["name"].strip()
        dup = (
            db.query(Handler)
            .filter(func.lower(Handler.name) == clean_name.lower(), Handler.id != handler_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail=f"Handler '{clean_name}' already exists.")
        handler.name = clean_name
    if "role" in data and data["role"] is not None:
        handler.role = data["role"].strip()
    if "is_active" in data and data["is_active"] is not None:
        handler.is_active = data["is_active"]

    db.commit()
    db.refresh(handler)
    return handler


@app.delete("/api/handlers/{handler_id}", status_code=204)
def delete_handler(handler_id: int, db: Session = Depends(get_db)):
    handler = db.query(Handler).filter(Handler.id == handler_id).first()
    if not handler:
        raise HTTPException(status_code=404, detail="Handler not found")
    db.delete(handler)
    db.commit()
    return None


# --- Lab Tests (Admin-managed Tests Required popup) ---


@app.get("/api/tests", response_model=list[LabTestOut])
def list_lab_tests(
    active_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    query = db.query(LabTest)
    if active_only:
        query = query.filter(LabTest.is_active.is_(True))
    return query.order_by(LabTest.is_active.desc(), LabTest.name.asc()).all()


@app.post("/api/tests", response_model=LabTestOut, status_code=201)
def create_lab_test(payload: LabTestCreate, db: Session = Depends(get_db)):
    clean_name = payload.name.strip()
    existing = db.query(LabTest).filter(func.lower(LabTest.name) == clean_name.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Test '{clean_name}' already exists.")

    lab_test = LabTest(name=clean_name, sample_type=payload.sample_type.strip())
    db.add(lab_test)
    db.commit()
    db.refresh(lab_test)
    return lab_test


@app.patch("/api/tests/{test_id}", response_model=LabTestOut)
def update_lab_test(test_id: int, payload: LabTestUpdate, db: Session = Depends(get_db)):
    lab_test = db.query(LabTest).filter(LabTest.id == test_id).first()
    if not lab_test:
        raise HTTPException(status_code=404, detail="Test not found")

    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        clean_name = data["name"].strip()
        dup = (
            db.query(LabTest)
            .filter(func.lower(LabTest.name) == clean_name.lower(), LabTest.id != test_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail=f"Test '{clean_name}' already exists.")
        lab_test.name = clean_name
    if "sample_type" in data and data["sample_type"] is not None:
        lab_test.sample_type = data["sample_type"].strip()
    if "is_active" in data and data["is_active"] is not None:
        lab_test.is_active = data["is_active"]

    db.commit()
    db.refresh(lab_test)
    return lab_test


@app.delete("/api/tests/{test_id}", status_code=204)
def delete_lab_test(test_id: int, db: Session = Depends(get_db)):
    lab_test = db.query(LabTest).filter(LabTest.id == test_id).first()
    if not lab_test:
        raise HTTPException(status_code=404, detail="Test not found")
    db.delete(lab_test)
    db.commit()
    return None


# --- Stats & Reports ---


@app.get("/api/stats", response_model=DashboardStats)
def get_stats(db: Session = Depends(get_db)):
    total_visits = db.query(func.count(Visit.id)).scalar() or 0
    followup_queued = (
        db.query(func.count(Visit.id)).filter(Visit.followup_required.is_(True)).scalar() or 0
    )
    pending_followups = (
        db.query(func.count(Visit.id))
        .filter(
            Visit.followup_required.is_(True),
            Visit.followup_status.in_(["pending", "no_answer", "scheduled"]),
        )
        .scalar()
        or 0
    )
    completed_followups = (
        db.query(func.count(Visit.id))
        .filter(Visit.followup_status == "completed")
        .scalar()
        or 0
    )
    marketing_leads = (
        db.query(func.count(Visit.id))
        .filter(Visit.marketing_interest.in_(["warm", "hot", "converted"]))
        .scalar()
        or 0
    )
    avg_rating = db.query(func.avg(Visit.satisfaction_rating)).scalar()
    category_rows = (
        db.query(Visit.visit_category, func.count(Visit.id))
        .group_by(Visit.visit_category)
        .order_by(func.count(Visit.id).desc())
        .all()
    )

    return DashboardStats(
        total_visits=total_visits,
        followup_queued=followup_queued,
        pending_followups=pending_followups,
        completed_followups=completed_followups,
        marketing_leads=marketing_leads,
        average_rating=round(float(avg_rating), 2) if avg_rating is not None else None,
        by_category=[CategoryCount(category=row[0], count=row[1]) for row in category_rows],
    )


def _ensure_handler_bucket(handler_map: dict[str, dict], name: str) -> dict:
    return handler_map.setdefault(
        name,
        {
            "total_visits": 0,
            "followup_queued": 0,
            "calls_logged": 0,
            "completed_calls": 0,
            "marketing_leads": 0,
            "ratings": [],
        },
    )


def _compute_reports_summary(
    db: Session, start_date: date | None, end_date: date | None
) -> ReportsSummary:
    visits = _apply_date_range(db.query(Visit), start_date, end_date).all()

    logs_query = db.query(FollowUpLog)
    if start_date:
        start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        logs_query = logs_query.filter(FollowUpLog.created_at >= start_dt)
    if end_date:
        end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        logs_query = logs_query.filter(FollowUpLog.created_at <= end_dt)
    logs = logs_query.all()

    cat_map: dict[str, dict] = {}
    handler_map: dict[str, dict] = {}

    for v in visits:
        c = cat_map.setdefault(
            v.visit_category,
            {
                "total_visits": 0,
                "followup_queued": 0,
                "completed_calls": 0,
                "marketing_leads": 0,
                "ratings": [],
            },
        )
        c["total_visits"] += 1
        if v.followup_required:
            c["followup_queued"] += 1
        if v.followup_status == "completed":
            c["completed_calls"] += 1
        if v.marketing_interest in ("warm", "hot", "converted"):
            c["marketing_leads"] += 1
        if v.satisfaction_rating is not None:
            c["ratings"].append(v.satisfaction_rating)

        intake_handler = v.handled_by or "Unassigned"
        h = _ensure_handler_bucket(handler_map, intake_handler)
        h["total_visits"] += 1
        if v.followup_required:
            h["followup_queued"] += 1

        # Backward compatibility for visits logged before FollowUpLog table existed
        if v.assigned_executive and not v.followup_logs:
            exec_bucket = _ensure_handler_bucket(handler_map, v.assigned_executive)
            exec_bucket["calls_logged"] += max(v.call_attempts, 1)
            if v.followup_status == "completed":
                exec_bucket["completed_calls"] += 1
            if v.marketing_interest in ("warm", "hot", "converted"):
                exec_bucket["marketing_leads"] += 1
            if v.satisfaction_rating is not None:
                exec_bucket["ratings"].append(v.satisfaction_rating)

    for log in logs:
        h = _ensure_handler_bucket(handler_map, log.handler_name)
        h["calls_logged"] += 1
        if log.followup_status == "completed":
            h["completed_calls"] += 1
        if log.marketing_interest in ("warm", "hot", "converted"):
            h["marketing_leads"] += 1
        if log.satisfaction_rating is not None:
            h["ratings"].append(log.satisfaction_rating)

    by_category = [
        CategoryReportRow(
            category=cat,
            total_visits=d["total_visits"],
            followup_queued=d["followup_queued"],
            completed_calls=d["completed_calls"],
            marketing_leads=d["marketing_leads"],
            average_rating=(
                round(sum(d["ratings"]) / len(d["ratings"]), 2) if d["ratings"] else None
            ),
        )
        for cat, d in sorted(cat_map.items(), key=lambda item: item[1]["total_visits"], reverse=True)
    ]

    by_handler = [
        HandlerReportRow(
            handler_name=h_name,
            total_visits=d["total_visits"],
            followup_queued=d["followup_queued"],
            calls_logged=d["calls_logged"],
            completed_calls=d["completed_calls"],
            marketing_leads=d["marketing_leads"],
            average_rating=(
                round(sum(d["ratings"]) / len(d["ratings"]), 2) if d["ratings"] else None
            ),
        )
        for h_name, d in sorted(
            handler_map.items(),
            key=lambda item: (item[1]["calls_logged"] + item[1]["total_visits"]),
            reverse=True,
        )
    ]

    return ReportsSummary(
        total_visits=len(visits),
        by_category=by_category,
        by_handler=by_handler,
    )


@app.get("/api/reports/summary", response_model=ReportsSummary)
def get_reports_summary(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return _compute_reports_summary(db, start_date, end_date)


@app.get("/api/reports/summary/csv")
def export_summary_csv(
    summary_type: Literal["category", "handler"] = Query(default="category"),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    summary = _compute_reports_summary(db, start_date, end_date)
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    if summary_type == "category":
        writer.writerow(
            [
                "Pathology Visit Category",
                "Total Visits",
                "Follow-Up Queued",
                "Completed Calls",
                "Marketing Leads",
                "Avg Satisfaction Rating",
            ]
        )
        for row in summary.by_category:
            writer.writerow(
                [
                    row.category,
                    row.total_visits,
                    row.followup_queued,
                    row.completed_calls,
                    row.marketing_leads,
                    row.average_rating if row.average_rating is not None else "",
                ]
            )
        filename = "pathology-category-summary.csv"
    else:
        writer.writerow(
            [
                "Handler Name",
                "Intake Visits",
                "Follow-Up Queued",
                "Feedback Calls Logged",
                "Completed Calls",
                "Marketing Leads",
                "Avg Satisfaction Rating",
            ]
        )
        for row in summary.by_handler:
            writer.writerow(
                [
                    row.handler_name,
                    row.total_visits,
                    row.followup_queued,
                    row.calls_logged,
                    row.completed_calls,
                    row.marketing_leads,
                    row.average_rating if row.average_rating is not None else "",
                ]
            )
        filename = "pathology-handler-summary.csv"

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


def _query_handler_activity(
    db: Session,
    handler_name: str | None,
    start_date: date | None,
    end_date: date | None,
) -> list[HandlerActivityRow]:
    query = db.query(FollowUpLog, Visit).join(Visit, FollowUpLog.visit_id == Visit.id)
    if handler_name and handler_name.strip():
        query = query.filter(FollowUpLog.handler_name == handler_name.strip())
    if start_date:
        start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        query = query.filter(FollowUpLog.created_at >= start_dt)
    if end_date:
        end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        query = query.filter(FollowUpLog.created_at <= end_dt)

    rows = query.order_by(FollowUpLog.created_at.desc(), FollowUpLog.id.desc()).all()
    return [
        HandlerActivityRow(
            id=log.id,
            visit_id=visit.id,
            ticket_code=visit.ticket_code,
            customer_name=visit.customer_name,
            customer_phone=visit.customer_phone,
            visit_category=visit.visit_category,
            handler_name=log.handler_name,
            followup_status=log.followup_status,
            satisfaction_rating=log.satisfaction_rating,
            customer_feedback=log.customer_feedback,
            marketing_interest=log.marketing_interest,
            marketing_notes=log.marketing_notes,
            created_at=log.created_at,
        )
        for log, visit in rows
    ]


@app.get("/api/reports/handler-activity", response_model=list[HandlerActivityRow])
def get_handler_activity_report(
    handler_name: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return _query_handler_activity(db, handler_name, start_date, end_date)


@app.get("/api/reports/handler-activity/csv")
def export_handler_activity_csv(
    handler_name: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    rows = _query_handler_activity(db, handler_name, start_date, end_date)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Call Timestamp",
            "Handler Name",
            "Ticket Code",
            "Customer Name",
            "Phone",
            "Visit Category",
            "Call Outcome",
            "Satisfaction Rating",
            "Handler Feedback Comment",
            "Marketing Interest",
            "Marketing Notes",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r.created_at.isoformat(),
                r.handler_name,
                r.ticket_code,
                r.customer_name,
                r.customer_phone,
                r.visit_category,
                r.followup_status,
                r.satisfaction_rating if r.satisfaction_rating is not None else "",
                r.customer_feedback or "",
                r.marketing_interest,
                r.marketing_notes or "",
            ]
        )
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=handler-wise-call-history.csv"},
    )


# --- Visits CRUD ---


@app.get("/api/visits", response_model=list[VisitOut])
def list_visits(
    q: str | None = Query(default=None, description="Search customer, ticket, tests, category, reason"),
    followup_required: bool | None = Query(default=None),
    followup_status: str | None = Query(default=None),
    visit_category: str | None = Query(default=None),
    marketing_interest: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Visit)

    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Visit.ticket_code.ilike(term),
                Visit.customer_name.ilike(term),
                Visit.customer_phone.ilike(term),
                Visit.customer_email.ilike(term),
                Visit.visit_category.ilike(term),
                cast(Visit.tests_required, String).ilike(term),
                Visit.visit_reason.ilike(term),
                Visit.actions_taken.ilike(term),
                Visit.handled_by.ilike(term),
            )
        )

    if followup_required is not None:
        query = query.filter(Visit.followup_required.is_(followup_required))

    if followup_status:
        statuses = [s.strip() for s in followup_status.split(",") if s.strip()]
        if statuses:
            query = query.filter(Visit.followup_status.in_(statuses))

    if visit_category:
        query = query.filter(Visit.visit_category == visit_category)

    if marketing_interest:
        query = query.filter(Visit.marketing_interest == marketing_interest)

    return query.order_by(Visit.created_at.desc(), Visit.id.desc()).all()


@app.post("/api/visits", response_model=VisitOut, status_code=201)
def create_visit(payload: VisitCreate, db: Session = Depends(get_db)):
    tests = _clean_tests_list(payload.tests_required)
    reason = payload.visit_reason.strip()
    if not reason and not tests:
        raise HTTPException(
            status_code=422,
            detail="Select at least one test required or enter a visit note/reason.",
        )
    if not reason and tests:
        reason = ", ".join(tests)

    needs_followup = bool(payload.followup_required)
    visit = Visit(
        ticket_code=_generate_ticket_code(db),
        customer_name=payload.customer_name.strip(),
        customer_phone=payload.customer_phone.strip(),
        customer_email=_clean_optional(payload.customer_email),
        visit_category=payload.visit_category.strip(),
        tests_required=tests,
        visit_reason=reason,
        actions_taken=payload.actions_taken.strip(),
        handled_by=_clean_optional(payload.handled_by),
        followup_required=needs_followup,
        followup_status="pending" if needs_followup else "not_required",
    )
    db.add(visit)
    db.commit()
    db.refresh(visit)
    return visit


@app.get("/api/marketing-tips", response_model=MarketingInsightsOut)
def get_marketing_tips(
    phone: str | None = Query(default=None),
    tests: str | None = Query(default=None, description="Comma-separated selected test names"),
    category: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    past_visits = _find_matching_visits_by_phone(db, phone)
    selected_tests = [t.strip() for t in (tests or "").split(",") if t.strip()]
    return _build_marketing_insights(past_visits, selected_tests, category)


@app.get("/api/visits/{visit_id}/marketing-tips", response_model=MarketingInsightsOut)
def get_visit_marketing_tips(visit_id: int, db: Session = Depends(get_db)):
    visit = db.query(Visit).filter(Visit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=404, detail="Visit not found")
    past_visits = _find_matching_visits_by_phone(
        db, visit.customer_phone, exclude_visit_id=visit.id
    )
    return _build_marketing_insights(
        past_visits, visit.tests_required or [], visit.visit_category
    )


@app.get("/api/visits/{visit_id}", response_model=VisitOut)
def get_visit(visit_id: int, db: Session = Depends(get_db)):
    visit = db.query(Visit).filter(Visit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=404, detail="Visit not found")
    return visit


@app.patch("/api/visits/{visit_id}", response_model=VisitOut)
def update_visit(visit_id: int, payload: VisitUpdate, db: Session = Depends(get_db)):
    visit = db.query(Visit).filter(Visit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=404, detail="Visit not found")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if field == "tests_required":
            value = _clean_tests_list(value)
        elif isinstance(value, str):
            value = value.strip()
            if field in {"customer_email", "handled_by"}:
                value = value or None
        setattr(visit, field, value)

    if visit.followup_required and visit.followup_status == "not_required":
        visit.followup_status = "pending"
    elif "followup_required" in data and not visit.followup_required:
        visit.followup_status = "not_required"

    db.commit()
    db.refresh(visit)
    return visit


@app.patch("/api/visits/{visit_id}/followup", response_model=VisitOut)
def log_followup(visit_id: int, payload: FollowUpUpdate, db: Session = Depends(get_db)):
    visit = db.query(Visit).filter(Visit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=404, detail="Visit not found")

    handler_name = payload.assigned_executive.strip()
    cleaned_feedback = _clean_optional(payload.customer_feedback)
    cleaned_marketing = _clean_optional(payload.marketing_notes)

    visit.followup_required = payload.followup_status != "not_required"
    visit.followup_status = payload.followup_status
    visit.assigned_executive = handler_name
    if payload.increment_attempt:
        visit.call_attempts += 1
        visit.last_called_at = datetime.now(timezone.utc)
    if payload.customer_feedback is not None:
        visit.customer_feedback = cleaned_feedback
    if payload.satisfaction_rating is not None:
        visit.satisfaction_rating = payload.satisfaction_rating
    visit.marketing_interest = payload.marketing_interest
    if payload.marketing_notes is not None:
        visit.marketing_notes = cleaned_marketing

    log_entry = FollowUpLog(
        visit_id=visit.id,
        handler_name=handler_name,
        followup_status=payload.followup_status,
        customer_feedback=cleaned_feedback,
        satisfaction_rating=payload.satisfaction_rating,
        marketing_interest=payload.marketing_interest,
        marketing_notes=cleaned_marketing,
    )
    db.add(log_entry)
    db.commit()
    db.refresh(visit)
    return visit


ADMIN_PIN_PREFIX = os.getenv("ADMIN_PIN_PREFIX", "2781")
ADMIN_PIN_TZ_OFFSET_MINUTES = int(os.getenv("ADMIN_PIN_TZ_OFFSET_MINUTES", "330"))


def get_expected_admin_pin(now: datetime | None = None) -> str:
    """Return dynamic daily Admin PIN ('2781' + DD in lab timezone, default +05:30)."""
    override = os.getenv("ADMIN_PIN", "").strip()
    if override:
        return override
    tz = timezone(timedelta(minutes=ADMIN_PIN_TZ_OFFSET_MINUTES))
    current = now.astimezone(tz) if now else datetime.now(tz)
    return f"{ADMIN_PIN_PREFIX}{current.day:02d}"


@app.delete("/api/visits/{visit_id}", status_code=204)
def delete_visit(
    visit_id: int,
    x_admin_pin: str | None = Header(default=None, alias="X-Admin-Pin"),
    db: Session = Depends(get_db),
):
    if (x_admin_pin or "").strip() != get_expected_admin_pin():
        raise HTTPException(
            status_code=403,
            detail="Admin PIN required. Helpers are not allowed to delete patient records.",
        )
    visit = db.query(Visit).filter(Visit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=404, detail="Visit not found")
    db.delete(visit)
    db.commit()
    return None


@app.get("/api/visits/export/csv")
def export_visits_csv(
    report_type: Literal["all", "pending_calls", "marketing_leads"] = Query(default="all"),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = _apply_date_range(db.query(Visit), start_date, end_date)
    if report_type == "pending_calls":
        query = query.filter(
            Visit.followup_required.is_(True),
            Visit.followup_status.in_(["pending", "no_answer", "scheduled"]),
        )
        filename = "pending-executive-calls.csv"
    elif report_type == "marketing_leads":
        query = query.filter(Visit.marketing_interest.in_(["warm", "hot", "converted"]))
        filename = "pathology-marketing-leads.csv"
    else:
        filename = "pathology-visits-report.csv"

    visits = query.order_by(Visit.created_at.desc(), Visit.id.desc()).all()
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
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
        ]
    )
    for v in visits:
        writer.writerow(
            [
                v.ticket_code,
                v.created_at.isoformat(),
                v.customer_name,
                v.customer_phone,
                v.customer_email or "",
                v.visit_category,
                "; ".join(v.tests_required or []),
                v.visit_reason,
                v.actions_taken,
                v.handled_by or "",
                "Yes" if v.followup_required else "No",
                v.followup_status,
                v.assigned_executive or "",
                v.call_attempts,
                v.satisfaction_rating or "",
                v.customer_feedback or "",
                v.marketing_interest,
                v.marketing_notes or "",
            ]
        )

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )

