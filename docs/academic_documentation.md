# Intelligent Human Resource Recruitment System Using Prolog — Academic Documentation

## 1. Project Background and Problem Statement

Recruitment teams routinely screen large numbers of applicant profiles against structured job requirements such as educational level, field of study, relevant work experience, technical skills, and professional certifications. Manual screening is time-consuming and prone to inconsistent criteria application, while opaque "black-box" machine learning models make it difficult to explain why a candidate was ranked high or low and risk introducing unexamined bias.

This project implements a **rule-based, explainable recruitment decision-support platform** built around **SWI-Prolog**, **FastAPI**, **PostgreSQL**, and **Next.js**. Every matching score is computed deterministically from explicit organizational rules and job-related applicant evidence, never from protected personal attributes, and never replaces human hiring authority.

## 2. Objectives, Scope, and Limitations

### General Objective
Design and implement a full-stack, explainable recruitment decision-support system in which SWI-Prolog performs requirement matching, weighted scoring, and explanation generation over normalized PostgreSQL records.

### Specific Objectives
1. Represent applicant evidence and dynamic vacancy criteria as structured data evaluated by SWI-Prolog rules.
2. Distinguish between **matched**, **confirmed missing**, and **unverified** qualifications so missing evidence is flagged for review rather than silently penalized.
3. Enforce configurable, normalized category weights (totaling 100%) and separate mandatory requirement status from weighted scores.
4. Provide role-based access control (`administrator`, `recruiter`, `applicant`), audit logging, interview/note tracking, and explicit reasoned human decisions.
5. Support deterministic candidate ranking, side-by-side comparison, anonymized review, and downloadable CSV/PDF evaluation reports.

### Scope and Limitations
- **Scope:** Covers applicant self-service, HR verification, dynamic vacancy and requirement configuration, Prolog evaluation, ranking, comparison, reporting, and human decision recording.
- **Limitations:**
  - The Prolog engine performs exact case-insensitive string matching for skill and certification names (`same_text/2`); it does not infer semantic synonyms (e.g., `"Postgres"` vs. `"PostgreSQL"`) unless standardized via the O*NET skill catalog.
  - Synthetic benchmark cases ([synthetic_benchmark.json](file:///home/kbdebain/Desktop/HR/docs/synthetic_benchmark.json)) validate rule behavior deterministically; they do not measure real-world hiring accuracy or predictive validity.
  - Each evaluation spawns a short-lived `swipl` process for strict cross-request isolation, which trades per-call process startup overhead for zero shared-state leakage.

## 3. Functional and Non-Functional Requirements

### Functional Requirements
- **FR1 (Authentication & RBAC):** Registration, JWT bearer login, password changes, staff account creation/deactivation, and server-side role enforcement.
- **FR2 (Applicant Profiles):** Self-service profile management, education, work experience (with date-range merging), projects, skills, certifications, and supporting document uploads (PDF, DOCX, TXT up to 5 MB).
- **FR3 (Vacancies & Requirements):** Draft/active/closed/archived lifecycle, configurable category weights totaling 100%, and dynamic mandatory/preferred skill and certification requirements with optional O*NET 31.1 skill suggestions.
- **FR4 (Prolog Evaluation & Ranking):** Isolated SWI-Prolog inference producing `overall_score`, `criterion_scores`, `requirement_details`, `mandatory_requirements_status`, and human-readable `explanation`; deterministic ranking with ascending `applicant_id` tie-breaking.
- **FR5 (Human Workflow & Reports):** Status tracking (`submitted` through `hired`/`not_selected`/`withdrawn`), interview scheduling/outcomes, recruiter notes, reasoned final decisions, and CSV/PDF reports.

### Non-Functional Requirements
- **NFR1 (Explainability & Fairness):** PII (`full_name`, `email`, `phone`, `location`) is excluded from the Prolog evaluation payload; HR can toggle anonymized candidate review.
- **NFR2 (Security):** PBKDF2-SHA256 password hashing (600,000 rounds), signed HS256 JWTs, parameterized SQLAlchemy queries, file magic-byte validation, and no arbitrary Prolog query execution from user input.
- **NFR3 (Reproducibility & Auditability):** Alembic schema migrations, persisted JSON evaluation snapshots, and immutable `audit_logs` records.

## 4. System Diagrams

### 4.1 System Architecture Diagram

```mermaid
flowchart TB
    Browser["Next.js Frontend (Port 3002)"]
    API["FastAPI Backend (Port 8000)"]
    DB[("PostgreSQL 17 (Alembic + SQLAlchemy)")]
    Prolog["SWI-Prolog Engine (prolog/engine.pl)"]
    Storage[("Uploads Volume (/workspace/storage/uploads)")]

    Browser -->|"HTTPS/JSON + Bearer JWT"| API
    API -->|"ORM Queries & Transactions"| DB
    API -->|"File Storage (PDF/DOCX/TXT)"| Storage
    API -->|"JSON via stdin (isolated subprocess)"| Prolog
    Prolog -->|"Structured JSON Evaluation"| API
```

### 4.2 Role & Use Case Overview

```mermaid
flowchart LR
    Applicant["Applicant"]
    Recruiter["HR Recruiter"]
    Admin["Administrator"]

    Applicant --> UC1["Register & Manage Profile"]
    Applicant --> UC2["Add Education, Experience, Projects & Docs"]
    Applicant --> UC3["Browse & Apply to Active Vacancies"]
    Applicant --> UC4["Track Application Status"]

    Recruiter --> UC5["Verify Applicant Evidence"]
    Recruiter --> UC6["Run Prolog Evaluations & Ranking"]
    Recruiter --> UC7["Compare Candidates & Export CSV/PDF"]
    Recruiter --> UC8["Schedule Interviews, Notes & Human Decisions"]

    Admin --> UC5
    Admin --> UC6
    Admin --> UC9["Create/Edit Vacancies & Weights"]
    Admin --> UC10["Manage Staff Accounts & Audit Logs"]
```

### 4.3 Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o| APPLICANTS : "owns profile"
    APPLICANTS ||--o{ APPLICANT_EDUCATIONS : "has"
    APPLICANTS ||--o{ APPLICANT_EXPERIENCES : "has"
    APPLICANTS ||--o{ APPLICANT_PROJECTS : "has"
    APPLICANTS ||--o{ SUPPORTING_DOCUMENTS : "uploads"
    APPLICANTS ||--o{ APPLICANT_SKILLS : "lists"
    SKILLS ||--o{ APPLICANT_SKILLS : "referenced by"
    APPLICANTS ||--o{ APPLICANT_CERTIFICATIONS : "holds"
    CERTIFICATIONS ||--o{ APPLICANT_CERTIFICATIONS : "referenced by"
    VACANCIES ||--o{ RECRUITMENT_REQUIREMENTS : "defines"
    APPLICANTS ||--o{ APPLICATIONS : "submits"
    VACANCIES ||--o{ APPLICATIONS : "receives"
    APPLICATIONS ||--o{ INTERVIEW_RECORDS : "tracks"
    APPLICATIONS ||--o{ RECRUITER_NOTES : "has"
    APPLICATIONS ||--o{ RECRUITMENT_DECISIONS : "records"
    APPLICANTS ||--o{ EVALUATIONS : "evaluated in"
    VACANCIES ||--o{ EVALUATIONS : "evaluated against"
```

### 4.4 Candidate Evaluation Sequence Diagram

```mermaid
sequenceDiagram
    actor HR as HR Recruiter
    participant UI as Next.js Dashboard
    participant API as FastAPI Backend
    participant DB as PostgreSQL
    participant PL as SWI-Prolog (engine.pl)

    HR->>UI: Click "Evaluate" for Applicant & Vacancy
    UI->>API: POST /api/applicants/{id}/evaluate/{vacancy_id}
    API->>DB: Load Applicant evidence + Vacancy criteria & weights
    API->>API: Strip PII, build JSON payload
    API->>PL: Spawn isolated swipl process (JSON on stdin)
    PL->>PL: Evaluate education, experience, skills, certifications
    PL-->>API: Return scores, requirement_details, mandatory_status, explanation
    API->>DB: Persist Evaluation snapshot & AuditLog
    API-->>UI: Return Evaluation JSON
    UI-->>HR: Display score, breakdown, mandatory status & explanation
```

### 4.5 Recruitment Workflow Activity Diagram

```mermaid
flowchart TD
    Start(["Applicant Registers & Completes Profile"]) --> Apply["Submit Application to Active Vacancy"]
    Apply --> Review["HR Reviews Profile & Supporting Documents"]
    Review --> Verify["HR Verifies Education / Experience / Skills"]
    Verify --> Eval["Run Prolog Evaluation & Ranking"]
    Eval --> Mandatory{"Mandatory Requirements?"}
    Mandatory -->|"matched"| Shortlist["HR Shortlists / Schedules Interview"]
    Mandatory -->|"review_required / unmet"| HumanCheck["Human Review of Missing or Unverified Evidence"]
    HumanCheck --> Shortlist
    HumanCheck --> Decline["Record Reasoned Decision: not_selected"]
    Shortlist --> Interview["Conduct & Complete Interview"]
    Interview --> Decision["Record Reasoned Decision: offer_made / hired / not_selected"]
```

## 5. Prolog Knowledge Representation, Inference Rules, and Scoring Algorithm

### 5.1 Knowledge Representation
Instead of interpolating untrusted user strings into Prolog source code, [services.py](file:///home/kbdebain/Desktop/HR/backend/app/services.py) serializes validated, PII-free applicant and vacancy data to JSON and passes it via `stdin` to [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl).

### 5.2 Inference Rules
- **Education (`education_eval/5`):** Maps `diploma (1) < bachelor (2) < master (3) < phd (4)` via `education_rank/2`. A higher degree satisfies a lower threshold only when `field_compatible/2` succeeds (matching `education_field`, `null`, or empty string). Verified `ApplicantEducation` records yield `matched`; unverified matching records yield `unverified`; legacy `education_level` requires `profile_verified == true` to yield `matched`.
- **Experience (`relevant_experience_years/2` & `experience_eval/5`):** Merges overlapping relevant dated intervals in Python. Unverified records do not count toward verified `experience_years` and instead populate `potential_experience_years` so Prolog flags them as `unverified`.
- **Skills & Certifications (`category_score/8`, `requirement_detail_entry/3`):** Each requirement has `mandatory`, `verified_only`, and `weight`. Missing evidence yields `missing` if `profile_verified == true`, or `unverified` if `profile_verified == false`.
- **Mandatory Status (`mandatory_status/2`):** Evaluated separately from the weighted score: `unmet` if any mandatory requirement is `missing`, `review_required` if any is `unverified`, and `matched` otherwise.

### 5.3 Weighted Scoring & Normalization
Configured weights (`education + experience + skills + certifications`) are validated by Pydantic to sum to `100`. In `normalized_score/5`:
1. Only categories with applicable criteria (`Applicable = true`) are included.
2. Each applicable category score (`0–100`) is multiplied by its configured weight and divided by the sum of applicable weights (`SumWeight`), rounded to two decimal places (`weighted_contribution`), and recorded in `rule_trace`.
3. `overall_score` is the rounded sum of applicable `RawPart` contributions (`round(RawTotal * 100) / 100`).

## 6. Testing and Evaluation Methodology

1. **Prolog Unit Tests (PlUnit):** [recruitment_tests.pl](file:///home/kbdebain/Desktop/HR/prolog/tests/recruitment_tests.pl) tests 14 deterministic rule cases (`full_match`, `absent_evidence_is_unverified`, `unmet_mandatory_is_separate_from_score`, `no_cert_requirements_normalizes_applicable_weights`, `higher_degree_in_matching_field_satisfies_lower_threshold`, `higher_degree_in_unrelated_field_does_not_match`, `preferred_unverified_requirement_does_not_fail_mandatory_status`, `verified_only_requires_verified_evidence`, `unverified_experience_records_need_review`, `unverified_legacy_education_needs_review`, `empty_education_field_treated_as_unrestricted`, `mandatory_certification_missing_sets_unmet`, `rule_trace_and_explanation_include_weights_and_contributions`, and `zero_weight_missing_skill_does_not_report_matched`).
2. **Backend Integration, Benchmark & Fairness Tests (Pytest):** [test_api.py](file:///home/kbdebain/Desktop/HR/backend/tests/test_api.py) executes 22 test items covering applicant/vacancy validation, live Prolog evaluation persistence, PlUnit execution, applicant registration/application workflow, role-based access control, deterministic tie-breaking, vacancy lifecycle transitions, all 7 parametrized `docs/synthetic_benchmark.json` cases, empty-string vs. `null` education fields, verification toggles, re-evaluation, CSV/PDF exports, subprocess error handling (`502`/`503`), and fairness (identical qualifications with different names/emails produce identical Prolog outputs).

## 7. Installation and User Manual

### Installation & Startup
1. Copy `.env.example` to `.env` and set a strong random `JWT_SECRET`.
2. Start all services:
   ```bash
   docker compose up --build -d
   ```
3. Seed fictional demo data (20 applicants, 5 vacancies, 1 admin, 2 recruiters):
   ```bash
   docker compose exec api python scripts/seed_demo.py
   ```
4. Run automated tests:
   ```bash
   docker compose exec api pytest -q
   docker compose exec api swipl -s /workspace/prolog/tests/recruitment_tests.pl -g run_tests -t halt
   ```

### User Manual Summary
- **Applicants (`http://localhost:3002`):** Browse open positions on the sign-in page, register an account, complete profile/education/experience/projects/skills, upload supporting documents (PDF/DOCX/TXT), apply to active vacancies, and track application status.
- **HR Recruiters:** Review applications, verify applicant evidence in the candidate details modal, run Prolog evaluations, toggle **Anonymize** for blind review, compare 2–10 candidates, refresh rankings, schedule/complete interviews, add notes, record reasoned human decisions, and export PDF/CSV reports.
- **Administrators:** Create/edit vacancies and weights (with optional O*NET 31.1 skill suggestions), manage vacancy lifecycle (`draft`/`active`/`closed`/`archived`), archive applicants, manage staff accounts, and review audit logs.
