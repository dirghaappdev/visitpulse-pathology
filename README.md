# VisitPulse Pathology — Lab Visit & Executive Follow-Up Hub

A full-stack **Next.js + FastAPI** web application for pathology labs to track patient/customer visits, actions taken at reception, and executive follow-up calls for patient feedback and preventive package marketing.

## Important Hosting Note (GitHub Pages + FastAPI)

**GitHub Pages only hosts static files (HTML, CSS, JS)** and cannot execute a Python/FastAPI server. To support GitHub Pages cleanly:

1. **Frontend (`frontend/`)**: Built with **Next.js (App Router, TypeScript, Tailwind CSS)** configured with `output: "export"` so it compiles into static files (`frontend/out`) and deploys directly to **GitHub Pages** via `.github/workflows/deploy-pages.yml`.
2. **Backend (`backend/`)**: Built with **FastAPI + SQLAlchemy + SQLite** (PostgreSQL-ready via `DATABASE_URL`). Deploy the backend to any Python host such as **Render** (using the included `render.yaml`), **Railway**, **Fly.io**, or your own server (`Dockerfile` included).
3. In the frontend UI, click the **FastAPI Connected / Backend Offline** pill in the top bar at any time to point the GitHub Pages site to your deployed FastAPI URL (or set `NEXT_PUBLIC_API_URL` as a GitHub Repository Variable).

---

## Pathology Lab Visit Categories

- `Sample Collection (Walk-in)`
- `Home Sample Collection`
- `Report Collection / Inquiry`
- `Health Package / Screening`
- `Doctor / Clinic Referral`
- `Repeat Test / Sample Redraw`
- `Billing & Package Pricing`
- `Complaint / Report Delay`

## Workflow

1. **Front-Desk Intake**: Enter patient/customer contact details, pathology visit category, reason for visit / tests requested, and actions taken at that time.
2. **Executive Follow-Up Routing**: Keep **Yes — Queue Follow-Up Call** enabled (or toggle off for quick walk-in inquiries) so the ticket appears in the **Executive Call Queue** with status `Pending Call`.
3. **Executive Call Queue**: The follow-up/marketing team opens the **Executive Call Queue** tab, calls the patient/customer, and logs call outcome (`Pending`, `No Answer`, `Callback Scheduled`, `Call Completed`), 1–5 star satisfaction rating, feedback, and marketing lead status (`None`, `Warm`, `Hot`, `Converted`) + notes.
4. **All Lab Visits & Reports**: Search, filter by pathology category or follow-up status, inspect full visit timelines, or export a CSV report.

---

## Local Development

### 1. Start the FastAPI Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8005
```

Interactive Swagger API docs are available at `http://127.0.0.1:8005/docs`.

### 2. Start the Next.js Frontend

```powershell
cd frontend
npm install
npm run dev -- --port 3005
```

Open `http://localhost:3005`.
