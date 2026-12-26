# Architecture

## Request and evaluation flow

1. The browser calls FastAPI with a signed bearer token for protected operations.
2. FastAPI checks the account role, validates request data, and reads or writes normalized PostgreSQL records through SQLAlchemy.
3. The evaluation service loads the applicant evidence, vacancy criteria, and configured weights from PostgreSQL.
4. It passes a JSON payload to a fixed SWI-Prolog process. User strings remain data; they are never inserted into Prolog source text.
5. Prolog computes criterion scores, per-requirement matched/missing/unverified states, mandatory status, and an explanation.
6. FastAPI stores an evaluation snapshot. HR staff can compare candidates, verify evidence, write application notes, review interview and decision history, and record explicit, reasoned decisions.

Each evaluation is a short-lived Prolog process, so facts cannot leak between concurrent requests. PostgreSQL is the source of truth. The saved evaluation JSON preserves the inference result used during review.

## Components

- `frontend/`: Next.js applicant portal and HR dashboard.
- `backend/app/`: API routes, authorization, SQLAlchemy models, and Prolog integration.
- `backend/migrations/`: Alembic schema history.
- `backend/scripts/seed_demo.py`: repeatable fictional records and local demo staff.
- `prolog/`: deterministic inference engine and PlUnit tests.
- `docs/`: architecture and dataset provenance.

## Data model

Applicants have a self-service account link, contact/profile fields, education and experience entries, projects, skills, certifications, and supporting documents. Vacancies hold job details, lifecycle state, scoring weights, and dynamic requirements. Applications connect an applicant and vacancy; interviews, recruiter notes, human decisions, evaluations, and audit events are retained as separate records.

Applicant evidence starts unverified. Recruiters can verify profiles and evidence. The Prolog rules distinguish evidence that is absent from evidence that has not been verified. Mandatory status is reported separately from the weighted score.

## Scoring

Education, relevant experience, skills, and certifications each have a vacancy weight. A category with no applicable criteria is excluded and the remaining category weights are normalized to 100. Skill and certification category scores use each requirement's configured weight. A mandatory miss does not silently change the weighted score; it appears in mandatory status and the explanation for human review.

Education uses the stated level and optional field. Higher levels can meet a lower threshold only when field requirements match. Stored education entries can be marked verified individually. Experience is based on merged date ranges for records marked relevant when available, otherwise the applicant's stated years.

## Deployment notes

Docker Compose runs PostgreSQL, FastAPI/SWI-Prolog, and Next.js. API startup applies Alembic migrations. Uploaded files are limited to PDF, DOCX, or TXT and 5 MB per file, then stored in a persistent volume. Local demo secrets and passwords must be replaced before external deployment; this repository is a course project baseline, not a production security review.
