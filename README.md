# Peoplewise HR Recruitment Workspace

A runnable recruitment workflow built around PostgreSQL, FastAPI, Next.js, and an SWI‑Prolog rules engine. Prolog performs requirement matching, weighted scoring, and explanations. Every score is decision support; an authorized recruiter records the final outcome.

## What is included

- Applicant registration, profile updates, job history, education and portfolio records, evidence, and supporting document storage.
- HR and applicant roles, signed bearer sessions, password changes, administrator staff management, and account deactivation.
- Vacancy creation and editing, required and preferred skill/certification rules, per requirement weights, and configurable evaluation category weights.
- Applications, status history, interview scheduling and outcomes, recruiter notes, and reasoned human decisions.
- Prolog based evaluations with matched, missing, and unverified evidence states, explanations, and deterministic tie handling.
- HR dashboard, applicant self service, rankings, comparison API, aggregate statistics, CSV/PDF reports, audit records, and fictional seed data.
- Alembic migrations and API/Prolog tests.

## Start the system

Copy `.env.example` to `.env` and replace `JWT_SECRET` with a random secret before using accounts beyond a local demo. Then run:

```bash
docker compose up --build
```

Open the dashboard at `http://localhost:3002`, API documentation at `http://localhost:8000/docs`, and health check at `http://localhost:8000/health`. The dashboard uses host port 3002 to avoid common local port conflicts. The API container runs Alembic migrations when it starts.

To load deterministic fictional records and local demo staff:

```bash
docker compose exec api python scripts/seed_demo.py
```

Demo staff accounts are `admin@example.com`, `recruiter1@example.com`, and `recruiter2@example.com`. Their default local password is `LocalDemo-HR-ChangeMe2026!`; set `DEMO_STAFF_PASSWORD` in the environment before seeding to choose another. Do not use this default outside a local demo. Applicant accounts can be registered from the dashboard.

## Test

```bash
docker compose run --rm api pytest -q
```

The Prolog suite also runs directly in the API image:

```bash
docker compose exec api swipl -q -s /workspace/prolog/tests/recruitment_tests.pl -g run_tests -t halt
```

## Main routes

| Area | Routes |
| --- | --- |
| Authentication | `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/change-password` |
| Applicants | `/api/profile`, `/api/profile/education`, `/api/profile/experience`, `/api/profile/evidence`, `/api/applicants` |
| Vacancies | `/api/vacancies`, `/api/admin/vacancies`, `/api/vacancies/{id}/ranking`, `/api/vacancies/{id}/compare` |
| Applications | `/api/applications`, `/api/applications/{id}/status`, `/api/applications/{id}/interviews`, `/api/applications/{id}/decisions`, `/api/applications/{id}/notes`, `/api/applications/{id}/decision` |
| Documents and reports | `/api/applicants/{id}/documents`, `/api/reports/vacancies/{id}`, `/api/reports/applicants/{id}` |
| Administration | `/api/admin/users`, `/api/admin/audit-logs`, `/api/dashboard/statistics` |

## Project structure

```text
backend/       FastAPI application, SQLAlchemy models, migrations, seed script, tests
frontend/      Next.js applicant portal and HR dashboard
prolog/        SWI-Prolog scoring engine and PlUnit tests
docs/          Architecture and dataset guidance
09.md          Project requirements and dataset notes
```

Candidate and application demo records are fictional. The app uses a documented O*NET 31.1 subset to suggest occupation related skills when HR creates a vacancy; see [docs/datasets.md](docs/datasets.md). Do not place real resumes in the demo database.
