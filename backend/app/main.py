import csv
import io
import os
from datetime import date, datetime, time, timezone
from typing import Literal
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import String, cast, func, inspect, or_, text
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine, get_db
from .models import Handler, LabTest, Visit
from .schemas import (
    CategoryCount,
    CategoryReportRow,
    DashboardStats,
    FollowUpUpdate,
    HandlerCreate,
    HandlerOut,
    HandlerReportRow,
    HandlerUpdate,
    LabTestCreate,
    LabTestOut,
    LabTestUpdate,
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

DEFAULT_HANDLERS = [
    ("Priya S.", "Reception / Front Desk"),
    ("Rohan K.", "Phlebotomist"),
    ("Amit D.", "Phlebotomist"),
    ("Neha Verma", "Follow-Up Executive"),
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
    """Create tables, migrate columns if needed, and seed default handlers & lab tests once."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    handlers_existed = "handlers" in existing_tables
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
                conn.execute(text("ALTER TABLE visits ADD COLUMN tests_required TEXT DEFAULT '[]'"))

    with SessionLocal() as db:
        if not handlers_existed and db.query(Handler).count() == 0:
            db.add_all([Handler(name=n, role=r) for n, r in DEFAULT_HANDLERS])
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


def _compute_reports_summary(
    db: Session, start_date: date | None, end_date: date | None
) -> ReportsSummary:
    visits = _apply_date_range(db.query(Visit), start_date, end_date).all()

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

        h_name = v.handled_by or "Unassigned"
        h = handler_map.setdefault(
            h_name,
            {
                "total_visits": 0,
                "followup_queued": 0,
                "completed_calls": 0,
                "ratings": [],
            },
        )
        h["total_visits"] += 1
        if v.followup_required:
            h["followup_queued"] += 1
        if v.followup_status == "completed":
            h["completed_calls"] += 1
        if v.satisfaction_rating is not None:
            h["ratings"].append(v.satisfaction_rating)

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
            completed_calls=d["completed_calls"],
            average_rating=(
                round(sum(d["ratings"]) / len(d["ratings"]), 2) if d["ratings"] else None
            ),
        )
        for h_name, d in sorted(
            handler_map.items(), key=lambda item: item[1]["total_visits"], reverse=True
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
                "Handled By",
                "Total Visits",
                "Follow-Up Queued",
                "Completed Calls",
                "Avg Satisfaction Rating",
            ]
        )
        for row in summary.by_handler:
            writer.writerow(
                [
                    row.handler_name,
                    row.total_visits,
                    row.followup_queued,
                    row.completed_calls,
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

    visit.followup_required = payload.followup_status != "not_required"
    visit.followup_status = payload.followup_status
    if payload.assigned_executive is not None:
        visit.assigned_executive = _clean_optional(payload.assigned_executive)
    if payload.increment_attempt:
        visit.call_attempts += 1
        visit.last_called_at = datetime.now(timezone.utc)
    if payload.customer_feedback is not None:
        visit.customer_feedback = _clean_optional(payload.customer_feedback)
    if payload.satisfaction_rating is not None:
        visit.satisfaction_rating = payload.satisfaction_rating
    visit.marketing_interest = payload.marketing_interest
    if payload.marketing_notes is not None:
        visit.marketing_notes = _clean_optional(payload.marketing_notes)

    db.commit()
    db.refresh(visit)
    return visit


@app.delete("/api/visits/{visit_id}", status_code=204)
def delete_visit(visit_id: int, db: Session = Depends(get_db)):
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


@app.post("/api/seed", response_model=list[VisitOut])
def seed_sample_visits(db: Session = Depends(get_db)):
    """Insert sample pathology lab visits if the database is empty."""
    existing = db.query(Visit).count()
    if existing > 0:
        return db.query(Visit).order_by(Visit.created_at.desc()).all()

    samples = [
        Visit(
            ticket_code="LAB-2026-0001",
            customer_name="Aarav Mehta",
            customer_phone="+91 98201 44120",
            customer_email="aarav.mehta@example.com",
            visit_category="Sample Collection (Walk-in)",
            tests_required=["Fasting Blood Sugar (FBS)", "HbA1c", "Lipid Profile"],
            visit_reason="Fasting morning walk-in blood draw.",
            actions_taken="Sample collected & barcoded, receipt issued, 6 PM report ETA shared.",
            handled_by="Priya S.",
            followup_required=True,
            followup_status="pending",
        ),
        Visit(
            ticket_code="LAB-2026-0002",
            customer_name="Sneha Kulkarni",
            customer_phone="+91 97654 22019",
            customer_email="sneha.k@example.com",
            visit_category="Health Package / Screening",
            tests_required=["Full Body Preventive Package", "Vitamin D (25-OH)"],
            visit_reason="Booked preventive screening panel.",
            actions_taken="Completed registration, applied package discount, collected blood & urine samples.",
            handled_by="Rohan K.",
            followup_required=True,
            followup_status="completed",
            assigned_executive="Neha Verma",
            call_attempts=1,
            last_called_at=datetime.now(timezone.utc),
            customer_feedback="Painless blood draw and clean waiting area. Received digital report on time.",
            satisfaction_rating=5,
            marketing_interest="hot",
            marketing_notes="Interested in booking the Annual Family Preventive Package for 3 family members next month.",
        ),
        Visit(
            ticket_code="LAB-2026-0003",
            customer_name="Vikram Joshi",
            customer_phone="+91 98112 77341",
            customer_email=None,
            visit_category="Billing & Package Pricing",
            tests_required=["Vitamin D (25-OH)", "Vitamin B12", "Thyroid Profile (T3, T4, TSH)"],
            visit_reason="Requested rate card for vitamin & thyroid tests.",
            actions_taken="Shared package pricing brochure and fasting instructions.",
            handled_by="Priya S.",
            followup_required=False,
            followup_status="not_required",
        ),
        Visit(
            ticket_code="LAB-2026-0004",
            customer_name="Meera Nair",
            customer_phone="+91 99001 55318",
            customer_email="meera.nair@example.com",
            visit_category="Home Sample Collection",
            tests_required=["CBC (Complete Blood Count)", "Kidney Function Test (KFT)"],
            visit_reason="Morning home phlebotomist visit for elderly parent.",
            actions_taken="Confirmed 7:30 AM home collection slot and sent SMS confirmation.",
            handled_by="Amit D.",
            followup_required=True,
            followup_status="scheduled",
            assigned_executive="Neha Verma",
            call_attempts=1,
            last_called_at=datetime.now(timezone.utc),
            customer_feedback="Requested callback at 5 PM to confirm report delivery and phlebotomist experience.",
            marketing_interest="warm",
            marketing_notes="Interested in quarterly home-collection senior care subscription.",
        ),
    ]
    db.add_all(samples)
    db.commit()
    return db.query(Visit).order_by(Visit.created_at.desc(), Visit.id.desc()).all()
