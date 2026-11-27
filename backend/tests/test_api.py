from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import PATHOLOGY_CATEGORIES, app, get_expected_admin_pin

SQLALCHEMY_TEST_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_TEST_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


def setup_function():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


client = TestClient(app)


def test_visit_with_tests_only_auto_fills_reason():
    res = client.post(
        "/api/visits",
        json={
            "customer_name": "Karan Patel",
            "customer_phone": "+91 98100 11111",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["CBC (Complete Blood Count)", "HbA1c"],
            "visit_reason": "",
            "actions_taken": "Collected blood sample and issued receipt",
            "handled_by": "Priya S.",
            "followup_required": False,
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["ticket_code"].startswith("LAB-")
    assert data["tests_required"] == ["CBC (Complete Blood Count)", "HbA1c"]
    assert data["visit_reason"] == "CBC (Complete Blood Count), HbA1c"
    assert data["followup_required"] is False
    assert data["followup_status"] == "not_required"


def test_visit_requires_handler():
    missing = client.post(
        "/api/visits",
        json={
            "customer_name": "No Handler",
            "customer_phone": "9999999999",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["CBC (Complete Blood Count)"],
            "visit_reason": "Routine",
            "actions_taken": "Checked desk",
        },
    )
    assert missing.status_code == 422

    blank = client.post(
        "/api/visits",
        json={
            "customer_name": "Blank Handler",
            "customer_phone": "9999999999",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["CBC (Complete Blood Count)"],
            "visit_reason": "Routine",
            "actions_taken": "Checked desk",
            "handled_by": "   ",
        },
    )
    assert blank.status_code == 422


def test_visit_requires_tests_or_reason():
    res = client.post(
        "/api/visits",
        json={
            "customer_name": "Empty Reason",
            "customer_phone": "9999999999",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": [],
            "visit_reason": "",
            "actions_taken": "Checked desk",
            "handled_by": "Priya S.",
        },
    )
    assert res.status_code == 422


def test_pathology_visit_queued_for_executive_followup():
    res = client.post(
        "/api/visits",
        json={
            "customer_name": "Riya Sharma",
            "customer_phone": "+91 98200 22222",
            "customer_email": "riya@example.com",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["Thyroid Profile (T3, T4, TSH)", "CBC (Complete Blood Count)"],
            "visit_reason": "Fasting morning draw",
            "actions_taken": "Collected sample, generated barcode receipt, shared report portal link",
            "handled_by": "Amit D.",
            "followup_required": True,
        },
    )
    assert res.status_code == 201
    created = res.json()
    assert created["followup_required"] is True
    assert created["followup_status"] == "pending"

    followup = client.patch(
        f"/api/visits/{created['id']}/followup",
        json={
            "followup_status": "completed",
            "assigned_executive": "Neha Verma",
            "increment_attempt": True,
            "customer_feedback": "Smooth sample collection and timely digital report",
            "satisfaction_rating": 5,
            "marketing_interest": "hot",
            "marketing_notes": "Interested in annual preventive screening package",
        },
    )
    assert followup.status_code == 200
    updated = followup.json()
    assert updated["followup_status"] == "completed"
    assert updated["call_attempts"] == 1
    assert updated["satisfaction_rating"] == 5
    assert updated["marketing_interest"] == "hot"


def test_handlers_and_lab_tests_crud():
    h_res = client.post(
        "/api/handlers",
        json={"name": "Dr. Kavita Deshmukh", "role": "Lab Manager"},
    )
    assert h_res.status_code == 201
    handler_id = h_res.json()["id"]
    assert (
        client.post(
            "/api/handlers",
            json={"name": "dr. kavita deshmukh", "role": "Lab Manager"},
        ).status_code
        == 409
    )
    assert client.delete(f"/api/handlers/{handler_id}").status_code == 204

    t_res = client.post(
        "/api/tests",
        json={"name": "Ferritin Serum", "sample_type": "Blood"},
    )
    assert t_res.status_code == 201
    test_id = t_res.json()["id"]
    assert (
        client.post(
            "/api/tests",
            json={"name": "ferritin serum", "sample_type": "Blood"},
        ).status_code
        == 409
    )
    patch_t = client.patch(f"/api/tests/{test_id}", json={"is_active": False})
    assert patch_t.status_code == 200
    assert patch_t.json()["is_active"] is False
    assert client.delete(f"/api/tests/{test_id}").status_code == 204


def test_pathology_categories_and_reports_exports():
    cats = client.get("/api/categories").json()
    assert cats == PATHOLOGY_CATEGORIES

    client.post(
        "/api/visits",
        json={
            "customer_name": "Aarav Mehta",
            "customer_phone": "+91 98201 44120",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["HbA1c", "Lipid Profile"],
            "visit_reason": "Fasting walk-in",
            "actions_taken": "Collected sample",
            "handled_by": "Priya S.",
            "followup_required": True,
        },
    )

    summary = client.get("/api/reports/summary").json()
    assert summary["total_visits"] == 1

    csv_res = client.get("/api/visits/export/csv", params={"report_type": "all"})
    assert csv_res.status_code == 200
    assert "Tests Required" in csv_res.text
    assert "HbA1c" in csv_res.text


def test_delete_patient_record_requires_admin_pin():
    res = client.post(
        "/api/visits",
        json={
            "customer_name": "Protected Patient",
            "customer_phone": "+91 98111 22233",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["CBC (Complete Blood Count)"],
            "visit_reason": "Routine test",
            "actions_taken": "Collected sample",
            "handled_by": "Priya S.",
        },
    )
    assert res.status_code == 201
    visit_id = res.json()["id"]

    assert client.delete(f"/api/visits/{visit_id}").status_code == 403
    assert (
        client.delete(
            f"/api/visits/{visit_id}", headers={"X-Admin-Pin": "000000"}
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/visits/{visit_id}", headers={"X-Admin-Pin": get_expected_admin_pin()}
        ).status_code
        == 204
    )


def test_dynamic_daily_admin_pin_format():
    ist = timezone(timedelta(hours=5, minutes=30))
    assert get_expected_admin_pin(datetime(2026, 11, 27, 17, 55, tzinfo=ist)) == "278127"
    assert get_expected_admin_pin(datetime(2026, 11, 28, 9, 0, tzinfo=ist)) == "278128"
    assert get_expected_admin_pin(datetime(2026, 12, 1, 0, 15, tzinfo=ist)) == "278101"


def test_marketing_tips_from_tests_and_past_history():
    # First visit for returning patient
    first = client.post(
        "/api/visits",
        json={
            "customer_name": "Nikhil Joshi",
            "customer_phone": "+91 98220 55443",
            "visit_category": "Home Sample Collection",
            "tests_required": ["Thyroid Profile (T3, T4, TSH)"],
            "visit_reason": "Routine thyroid check",
            "actions_taken": "Collected home sample",
            "handled_by": "Amit D.",
            "followup_required": True,
        },
    ).json()

    client.patch(
        f"/api/visits/{first['id']}/followup",
        json={
            "followup_status": "completed",
            "assigned_executive": "Neha",
            "increment_attempt": True,
            "customer_feedback": "Good experience",
            "satisfaction_rating": 5,
            "marketing_interest": "warm",
            "marketing_notes": "Asked about parent preventive package",
        },
    )

    # Second lookup with unformatted 10-digit phone + HbA1c selected
    insights = client.get(
        "/api/marketing-tips",
        params={"phone": "9822055443", "tests": "HbA1c,Lipid Profile"},
    ).json()
    assert insights["previous_visits_count"] == 1
    assert "Thyroid Profile (T3, T4, TSH)" in insights["past_tests"]
    assert insights["last_satisfaction_rating"] == 5
    assert "parent preventive package" in insights["last_marketing_notes"]
    titles = [tip["title"] for tip in insights["tips"]]
    assert any("HbA1c" in t for t in titles)
    assert any("Loyalty" in t or "Previous Marketing" in t for t in titles)

    # Per-visit tips endpoint
    visit_tips = client.get(f"/api/visits/{first['id']}/marketing-tips").json()
    assert visit_tips["previous_visits_count"] == 0
    assert any("Thyroid" in tip["reason"] or "Vitamin" in tip["title"] for tip in visit_tips["tips"])


def test_followup_requires_handler_selection():
    visit = client.post(
        "/api/visits",
        json={
            "customer_name": "Anita Rao",
            "customer_phone": "+91 98230 12345",
            "visit_category": "Sample Collection (Walk-in)",
            "tests_required": ["CBC (Complete Blood Count)"],
            "visit_reason": "Routine blood draw",
            "actions_taken": "Sample collected",
            "handled_by": "Priya S.",
        },
    ).json()

    missing = client.patch(
        f"/api/visits/{visit['id']}/followup",
        json={
            "followup_status": "completed",
            "customer_feedback": "Good",
            "marketing_interest": "none",
        },
    )
    assert missing.status_code == 422

    blank = client.patch(
        f"/api/visits/{visit['id']}/followup",
        json={
            "followup_status": "completed",
            "assigned_executive": "   ",
            "customer_feedback": "Good",
            "marketing_interest": "none",
        },
    )
    assert blank.status_code == 422


def test_followup_comment_history_and_handlerwise_admin_reports():
    visit = client.post(
        "/api/visits",
        json={
            "customer_name": "Suresh Menon",
            "customer_phone": "+91 98230 99887",
            "visit_category": "Health Package / Screening",
            "tests_required": ["Full Body Preventive Package"],
            "visit_reason": "Booked annual package",
            "actions_taken": "Collected samples",
            "handled_by": "Priya S.",
        },
    ).json()

    # First call by Neha (no answer)
    res1 = client.patch(
        f"/api/visits/{visit['id']}/followup",
        json={
            "followup_status": "no_answer",
            "assigned_executive": "Neha Verma",
            "increment_attempt": True,
            "customer_feedback": "Phone rang, customer asked to call after 5 PM",
            "marketing_interest": "none",
        },
    )
    assert res1.status_code == 200
    assert len(res1.json()["followup_logs"]) == 1

    # Second call by Amit (completed)
    res2 = client.patch(
        f"/api/visits/{visit['id']}/followup",
        json={
            "followup_status": "completed",
            "assigned_executive": "Amit D.",
            "increment_attempt": True,
            "customer_feedback": "Very satisfied with morning phlebotomist",
            "satisfaction_rating": 5,
            "marketing_interest": "hot",
            "marketing_notes": "Wants spouse add-on package",
        },
    )
    assert res2.status_code == 200
    logs = res2.json()["followup_logs"]
    assert len(logs) == 2
    assert logs[0]["handler_name"] == "Amit D."
    assert logs[1]["handler_name"] == "Neha Verma"

    summary = client.get("/api/reports/summary").json()
    by_h = {row["handler_name"]: row for row in summary["by_handler"]}
    assert by_h["Priya S."]["total_visits"] == 1
    assert by_h["Neha Verma"]["calls_logged"] == 1
    assert by_h["Amit D."]["completed_calls"] == 1
    assert by_h["Amit D."]["marketing_leads"] == 1

    act = client.get("/api/reports/handler-activity", params={"handler_name": "Amit D."}).json()
    assert len(act) == 1
    assert act[0]["customer_name"] == "Suresh Menon"

    act_csv = client.get("/api/reports/handler-activity/csv")
    assert act_csv.status_code == 200
    assert "Handler Feedback Comment" in act_csv.text
    assert "Very satisfied with morning phlebotomist" in act_csv.text

    handler_csv = client.get("/api/reports/summary/csv", params={"summary_type": "handler"})
    assert handler_csv.status_code == 200
    assert "Feedback Calls Logged" in handler_csv.text
