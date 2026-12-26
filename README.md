# Peoplewise HR Recruitment Workspace

Peoplewise is an explainable, Prolog-based Intelligent Human Resource Recruitment System built with **PostgreSQL 17**, **FastAPI**, **Next.js 16**, and **SWI-Prolog**. Prolog acts as the primary reasoning engine for requirement matching, degree-level normalization, weighted scoring, candidate ranking, and rule-trace explanations. Every score is strictly decision support; an authorized HR recruiter or administrator records the final employment decision.

---

## Technology Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Lucide Icons, Motion, Recharts | Public careers portal (with guest apply), applicant self-service portal, and HR/Admin dashboard |
| **Backend API** | FastAPI, Pydantic v2, Uvicorn, Python 3.12 | REST API, RBAC, PBKDF2-SHA256 + HS256 JWT auth, multipart CV upload validation, CSV/PDF report generation (ReportLab) |
| **Database & ORM** | PostgreSQL 17, SQLAlchemy 2.0, Alembic | Normalized relational storage for applicants, qualifications, vacancies, applications, interviews, notes, decisions, documents, and audit logs |
| **Reasoning Engine** | SWI-Prolog (`prolog/engine.pl`), PlUnit (`prolog/tests/recruitment_tests.pl`) | Dynamic fact assertion/cleanup, degree-to-level mapping, criterion evaluation, weight normalization, mandatory checks, ranking, and explanations |
| **Infrastructure** | Docker, Docker Compose | Containerized `db`, `api`, and `frontend` services with persistent `postgres_data` and `uploads_data` volumes |

---

## How the System Works (End-to-End Flow)

### 1. Public Careers Portal & Guest Application (No Account Required)
1. Unauthenticated visitors open `http://localhost:3002`, where `GET /api/vacancies` loads all active vacancies.
2. Clicking **Apply as Guest** opens [GuestApplicationModal.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/portal/GuestApplicationModal.tsx), allowing candidates to submit:
   - Personal info (`full_name`, `email`, `phone`, `location`, `summary`, `cover_note`)
   - Education level/field and structured `educations`
   - Relevant `experience_years` and structured `experiences`
   - `skills`, `certifications`, and `projects`
   - A **PDF or DOCX CV** (validated on the backend for 5 MB max size and `%PDF-` / `PK\x03\x04` magic bytes)
3. `POST /api/public/applications` stores the `Applicant` (`user_id=None`, `profile_verified=False`), sets all submitted evidence `verified=False`, saves the CV privately in `UPLOAD_DIR` (`SupportingDocument`), creates an `Application` (`status="submitted"`), writes an `AuditLog`, and returns a confirmation with a reference code (`PW-<vacancy_id>-<application_id>`).
4. Guest submissions cannot verify their own profiles, download private documents without auth, or overwrite an existing registered user's email (`409 Conflict`).

### 2. Authenticated Applicant Portal
1. Applicants can register (`POST /api/auth/register`) or sign in (`POST /api/auth/login`) using PBKDF2-SHA256 password hashing and HS256 JWT bearer tokens.
2. From [ApplicantDashboard.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/portal/ApplicantDashboard.tsx), they manage their profile, add/remove education, experience, skills, certifications, and projects, upload supporting documents (`POST /api/applicants/{id}/documents`), apply to active vacancies (`POST /api/applications`), and track their application status.

### 3. HR Verification, Prolog Evaluation & Ranking
1. **HR Verification:** Recruiters and administrators log into [HrDashboardApp.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/HrDashboardApp.tsx), view all applications (including guest applications), download private CVs (`GET /api/documents/{id}/download`), and verify or unverify the applicant's profile and individual education, experience, skill, certification, and project records.
2. **Preprocessing & Payload Serialization ([services.py](file:///home/kbdebain/Desktop/HR/backend/app/services.py)):**
   - Python merges overlapping relevant experience date intervals (`relevant_experience_years()`) into `experience_years` (verified) and `potential_experience_years` (all relevant).
   - Raw qualification strings (e.g., `"B.Sc. Computer Science"`), skills, certifications, experiences, and projects are serialized into JSON along with the vacancy's required education, field, minimum experience, category weights, and requirements.
   - Identifying fields (`full_name`, `email`, `phone`, `location`) are **excluded** from the Prolog payload.
3. **SWI-Prolog Inference ([prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl)):**
   - `evaluate/3` and `rank_candidates/3` use `setup_call_cleanup/3` and `clear_kb/0` to assert and retract dynamic facts (`kb_applicant/5`, `kb_applicant_exp/2`, `kb_education/4`, `kb_experience/5`, `kb_skill/3`, `kb_certification/3`, `kb_project/4`, `kb_vacancy/4`, `kb_weight/3`, `kb_requirement/6`) before and after every evaluation (including on errors) to prevent state leakage.
   - `qualification_level/2` maps raw degree names into canonical levels (`diploma`, `bachelor`, `master`, `phd`, `unknown`) and `education_rank/2` + `field_compatible/2` check degree hierarchy and field compatibility.
   - `criterion_result/4`, `category_score/8`, and `normalized_score/5` compute per-criterion scores, normalize configured weights across applicable criteria, and generate `rule_trace` and `requirement_details` (`matched`, `missing`, `unverified`, or `not_applicable`).
   - `mandatory_status/2` independently derives `matched`, `review_required`, or `unmet`, and `explanation/5` formats a human-readable summary always ending with `"Human review required."` (`human_review_required: true`).
4. **Ranking & Side-by-Side Comparison:** `GET /api/vacancies/{id}/ranking` ranks candidates by descending Prolog `overall_score` (with deterministic `applicant_id` tie-breaking), and `POST /api/vacancies/{id}/compare` compares 2–10 candidates side by side. An **Anonymize** toggle in the UI masks candidate identities during review.

### 4. Interviews, Human Decisions & Reports
- HR staff can schedule and record interview outcomes, add recruiter notes, and record the final decision (`offer_made`, `hired`, `not_selected`, `withdrawn`) with a mandatory written reason (`POST /api/applications/{id}/decision`).
- `GET /api/reports/vacancies/{id}` and `GET /api/reports/applicants/{id}` export **PDF** (ReportLab) and CSV reports (with formula-injection escaping).

---

## Start the System

Copy `.env.example` to `.env` and replace `JWT_SECRET` with a random secret (>= 32 characters) before using accounts beyond a local demo. Note that setting `ENVIRONMENT=production` enforces a non-default `JWT_SECRET` of at least 32 characters on startup.

```bash
docker compose up --build
```

- **Frontend Portal & Dashboard:** `http://localhost:3002`
- **API Documentation (Swagger):** `http://localhost:8000/docs`
- **Health Check:** `http://localhost:8000/health`

To load deterministic fictional records and local demo staff:

```bash
docker compose exec api python scripts/seed_demo.py
```

Demo staff accounts are `admin@example.com`, `recruiter1@example.com`, and `recruiter2@example.com`. Their default local password is `LocalDemo-HR-ChangeMe2026!` (override via `DEMO_STAFF_PASSWORD` before seeding). Applicant accounts can be registered from the portal or candidates can apply as guests without an account.

---

## Test

Run the FastAPI + integration test suite (26 tests, including the embedded PlUnit check, synthetic benchmark cases, guest application/CV upload, and security guards):

```bash
docker compose run --rm --no-deps api pytest -v
```

Run the SWI-Prolog PlUnit suite directly (17 tests):

```bash
docker compose run --rm --no-deps api swipl -q -s /workspace/prolog/tests/recruitment_tests.pl -g run_tests -t halt
```

---

## Main Routes

| Area | Routes |
| --- | --- |
| Public Careers | `GET /api/vacancies`, `POST /api/public/applications` |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password` |
| Applicant Self-Service | `GET/PUT/DELETE /api/profile`, `/api/profile/education`, `/api/profile/experience`, `/api/profile/evidence`, `/api/profile/projects` |
| HR Applicant & Verification | `GET/POST /api/applicants`, `GET /api/applicants/{id}/details`, `PATCH /api/applicants/{id}/verify`, `PATCH /api/applicants/{id}/education/{eid}/verify`, `PATCH /api/applicants/{id}/experience/{eid}/verify`, `PATCH /api/applicants/{id}/projects/{pid}/verify` |
| Vacancies & Evaluation | `POST /api/vacancies`, `PUT /api/vacancies/{id}`, `GET /api/admin/vacancies`, `POST /api/applicants/{id}/evaluate/{vid}`, `GET /api/vacancies/{id}/ranking`, `POST /api/vacancies/{id}/compare` |
| Applications & Decisions | `POST/GET /api/applications`, `PATCH /api/applications/{id}/status`, `POST/GET /api/applications/{id}/interviews`, `POST/GET /api/applications/{id}/notes`, `POST/GET /api/applications/{id}/decision(s)` |
| Documents & Reports | `POST/GET /api/applicants/{id}/documents`, `GET /api/documents/{id}/download`, `GET /api/reports/vacancies/{id}`, `GET /api/reports/applicants/{id}` |
| Administration & Catalog | `GET/POST /api/admin/users`, `PATCH /api/admin/users/{id}/active`, `GET /api/admin/audit-logs`, `GET /api/dashboard/statistics`, `GET /api/datasets/onet/occupations` |

---

## Project Structure

```text
backend/       FastAPI application, SQLAlchemy models, Alembic migrations, seed script, pytest suite
frontend/      Next.js public careers portal, applicant portal, and HR dashboard
prolog/        SWI-Prolog dynamic-fact scoring engine and PlUnit tests
data/          Documented O*NET 31.1 IT skill suggestions catalog (CC BY 4.0)
docs/          Architecture, academic documentation, dataset guidance, and synthetic benchmark
audit.md       Technical audit report
docker-compose.yml
```

Candidate and application demo records are fictional. The app uses a documented O*NET 31.1 subset to suggest occupation-related skills when HR creates a vacancy; see [docs/datasets.md](file:///home/kbdebain/Desktop/HR/docs/datasets.md). Do not place real resumes in the demo database.
