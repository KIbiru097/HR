# Audit Report — Intelligent Human Resource Recruitment System

**Repository:** `/home/kbdebain/Desktop/HR`  
**Audit Reference:** [com.md](file:///home/kbdebain/Desktop/HR/com.md)  
**Deliverable Note:** Created as a single consolidated [audit.md](file:///home/kbdebain/Desktop/HR/audit.md) per user request (section 13 of `com.md` also outlines a 7-file split under `docs/audit/` if needed later).

---

## Verification Scope: Runtime vs. Static Inspection

### Runtime Verification Executed (Docker)
All runtime builds and test suites ran in the project's Docker images (`hr-api:latest`, `hr-frontend:latest`) on branch `feat/guest-application` after the latest edits:
- **`pytest -v` (`backend/tests/test_api.py`)**: **26 passed, 1 Starlette deprecation warning**, including:
  - `test_prolog_plunit_suite` (executes real `swipl` PlUnit suite via subprocess)
  - All 7 parameterized cases from [docs/synthetic_benchmark.json](file:///home/kbdebain/Desktop/HR/docs/synthetic_benchmark.json)
  - `test_applicant_payload_passes_raw_qualifications_experiences_and_projects`
  - `test_resolve_jwt_secret_requires_secure_secret_in_production`
  - `test_guest_application_cv_upload_duplicates_and_hr_access`
  - `test_guest_submission_cannot_overwrite_registered_applicant`
- **`swipl -q -s /workspace/prolog/tests/recruitment_tests.pl -g run_tests -t halt`**: **18 / 18 PlUnit tests passed** (`0` failures), including `degree_name_mapping_in_prolog`, `asserted_facts_cleaned_up_after_evaluation_and_error`, `rank_candidates_orders_by_score_and_cleans_up`, and `rank_candidates_equal_score_ties_break_ascending_id_and_queries_records`.
- **`docker compose build` (`frontend/` `npm run build`)**: Exited with code `0` (TypeScript verification and Next.js production build passed).

### Static Inspection Only (Not Executed in a Browser Runner)
- **Browser DOM / Interactive UI E2E tests:** `frontend/package.json` does not include Playwright, Cypress, Jest, or React Testing Library. Therefore, interactive browser DOM rendering of the candidate evaluation view, verification checkboxes, `offer_made` `<select>`, and `RequirementMatrix` trace table was verified by **strict TypeScript compilation, Next.js production build, and backend API runtime tests**, while live mouse/DOM interaction in a browser remains verified by static inspection.

---

## 1. Executive Summary

The repository implements a complete **Prolog-based Intelligent Human Resource Recruitment System** built with **Next.js 16**, **FastAPI**, **PostgreSQL 17 / SQLAlchemy 2.0 / Alembic**, and **SWI-Prolog** ([prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl)).

- **Prolog is genuinely the primary reasoning engine:** Requirement matching, degree-name-to-level mapping (`qualification_level/2`), criterion scoring, weight normalization, mandatory status derivation, structured rule-trace emission, candidate ranking (`rank_candidates/3`), and explanation generation all execute inside [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl). Python ([services.py](file:///home/kbdebain/Desktop/HR/backend/app/services.py)) merges overlapping relevant experience date intervals, serializes raw applicant/vacancy records, and invokes `swipl`.
- **Public Guest Careers Flow (`feat/guest-application`):** Visitors can browse active vacancies and click **Apply as Guest** ([GuestApplicationModal.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/portal/GuestApplicationModal.tsx)) to submit personal details, education, experience, skills, certifications, projects, and a validated PDF/DOCX CV (`POST /api/public/applications`) without creating an account. All guest records default to unverified (`profile_verified=False`, `verified=False`), and CVs remain private behind HR authentication.
- **HR Projects Verification:** [CandidateDrawer.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/CandidateDrawer.tsx) and [CandidateEvaluationView.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/CandidateEvaluationView.tsx) render candidate `projects` alongside education, experience, skills, certifications, and downloadable documents for HR verification.
- **Knowledge vs. Inference Separation:** Vacancy rules, criterion weights, and applicant evidence live in PostgreSQL. HR can create or edit vacancies and verify evidence without editing Prolog code.
- **Human-in-the-Loop Safeguards:** Every evaluation sets `human_review_required: true`, separates `mandatory_requirements_status` from `overall_score`, and requires an HR user to submit explicit decisions with a written reason.
- **Improvements Completed & Verified:**
  1. **Empty-string vs. `null` consistency:** Normalized blank strings (`""` / whitespace) to `None` in [schemas.py](file:///home/kbdebain/Desktop/HR/backend/app/schemas.py) (`ApplicantCreate`, `VacancyCreate`/`VacancyUpdate`, `ProfileUpdate`) and [services.py](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L28-L32), and treated `""` equivalently to `null` in `field_compatible/2` ([engine.pl#L166-L171](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L166-L171)).
  2. **Enhanced explanation & real Prolog `rule_trace`:** [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L187-L316) now outputs `rule_trace` (criterion applicability, status, rule atom, raw score, configured/normalized weights, weighted contribution, and evidence summary), `rule` on each item in `requirement_details`, and an enriched `explanation` listing matched, missing, and unverified requirements plus criterion weight/score math.
  3. **Frontend Rule Trace & Evaluation UI:** [CandidateEvaluationView.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/CandidateEvaluationView.tsx), [MatchScore.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/MatchScore.tsx), [EvaluationExplanation.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/EvaluationExplanation.tsx), and [RequirementMatrix.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/RequirementMatrix.tsx) display the real Prolog `rule_trace` and `requirement_details` across single evaluations, ranking rows, and side-by-side comparisons without fabricating frontend reasoning.
  4. **Workflow, Frontend & Security Fixes:** Fixed `evaluate` status regression ([main.py#L131-L133](file:///home/kbdebain/Desktop/HR/backend/app/main.py#L131-L133)), frontend evaluation route `/api/applicants/{applicant_id}/evaluate/{vacancy_id}` ([HrDashboardApp.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/HrDashboardApp.tsx)), uniform `roles("applicant")` guards on `/api/profile*` ([workflow.py](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py)), CSV formula-injection escaping ([workflow.py#L454-L470](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L454-L470)), `profile_verified` toggle, consistent anonymize masking, and zero-weight missing requirement status in [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl).
- **Academic Knowledge Representation Update (`fix/prolog-facts-and-gaps`):** [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl) now converts applicant and vacancy JSON into explicit asserted dynamic Prolog facts (`kb_applicant/5`, `kb_applicant_exp/2`, `kb_education/4`, `kb_experience/5`, `kb_skill/3`, `kb_certification/3`, `kb_project/4`, `kb_vacancy/4`, `kb_weight/3`, `kb_requirement/6`), clears them before and after every evaluation (including errors) via `setup_call_cleanup/3`, and performs degree-name-to-level mapping (`qualification_level/2`) in Prolog while keeping overlapping experience interval merging in Python ([services.py](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L82-L105)). [security.py](file:///home/kbdebain/Desktop/HR/backend/app/security.py#L18-L31) also enforces a secure non-default `JWT_SECRET` (≥ 32 chars) when `ENVIRONMENT`/`APP_ENV` is `production`.

---

## 2. Current Implemented Architecture & Evaluation Flow

| Layer | Key Files | Purpose |
| --- | --- | --- |
| **Frontend** | [page.tsx](file:///home/kbdebain/Desktop/HR/frontend/app/page.tsx), [AuthScreen.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/portal/AuthScreen.tsx), [ApplicantDashboard.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/portal/ApplicantDashboard.tsx), [HrDashboardApp.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/HrDashboardApp.tsx), [CandidateEvaluationView.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/CandidateEvaluationView.tsx) | Modular role-based Next.js UI (applicants, recruiters, administrators) |
| **API & Workflow** | [main.py](file:///home/kbdebain/Desktop/HR/backend/app/main.py), [workflow.py](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py), [schemas.py](file:///home/kbdebain/Desktop/HR/backend/app/schemas.py), [security.py](file:///home/kbdebain/Desktop/HR/backend/app/security.py) | Auth (PBKDF2-SHA256 + HS256 JWT), RBAC, applications, interviews, notes, decisions, CSV/PDF reports, audit logs |
| **Database & Migrations** | [models.py](file:///home/kbdebain/Desktop/HR/backend/app/models.py), [0001_core.py](file:///home/kbdebain/Desktop/HR/backend/migrations/versions/0001_core.py) – [0004_recruiter_notes.py](file:///home/kbdebain/Desktop/HR/backend/migrations/versions/0004_recruiter_notes.py) | Normalized PostgreSQL schema; all 4 migrations match `models.py` |
| **Prolog Bridge** | [services.py](file:///home/kbdebain/Desktop/HR/backend/app/services.py) | Serializes applicant/vacancy payloads, merges experience intervals, executes `swipl` |
| **Inference Engine** | [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl) | Criterion evaluation, weight normalization, mandatory status, `rule_trace`, explanation |
| **Datasets & Tests** | [onet_31_1_it_skill_suggestions.csv](file:///home/kbdebain/Desktop/HR/data/onet_31_1_it_skill_suggestions.csv), [seed_demo.py](file:///home/kbdebain/Desktop/HR/backend/scripts/seed_demo.py), [synthetic_benchmark.json](file:///home/kbdebain/Desktop/HR/docs/synthetic_benchmark.json), [test_api.py](file:///home/kbdebain/Desktop/HR/backend/tests/test_api.py), [recruitment_tests.pl](file:///home/kbdebain/Desktop/HR/prolog/tests/recruitment_tests.pl) | O*NET 31.1 suggestions, fictional seed records, synthetic benchmark, API & PlUnit tests |

### End-to-End Evaluation Trace
1. **Frontend:** HR selects a vacancy and clicks **Evaluate** in [CandidateTable.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/CandidateTable.tsx) or [CandidateEvaluationView.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/CandidateEvaluationView.tsx) (`POST /api/applicants/{applicant_id}/evaluate/{vacancy_id}`).
2. **FastAPI:** [evaluate](file:///home/kbdebain/Desktop/HR/backend/app/main.py#L126-L139) enforces `administrator` or `recruiter` role and calls `evaluate_and_store(db, applicant_id, vacancy_id)` ([services.py#L158-L169](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L158-L169)).
3. **Payload Construction:** `applicant_payload()` ([services.py#L46-L69](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L46-L69)) and `vacancy_payload()` ([services.py#L101-L114](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L101-L114)) normalize optional strings and pass raw `qualifications`, `experiences`, `projects`, `skills`, and `certifications`. `relevant_experience_years()` ([services.py#L75-L98](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L75-L98)) merges overlapping date intervals; Prolog performs `qualification_level/2` degree-name mapping.
4. **Prolog Subprocess:** `evaluate_with_prolog()` ([services.py#L124-L139](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L124-L139)) executes `swipl -q -s prolog/engine.pl -g main -t halt` (8s timeout) via `stdin`/`stdout`.
5. **Persistence & Display:** Stores the JSON result in `evaluations`, advances `"submitted"` / `"under_review"` applications to `"evaluation_completed"` (preserving later stages such as `"offer_made"`), writes an `AuditLog` entry, and renders `MatchScore`, `EvaluationExplanation`, and `RequirementMatrix` from the returned Prolog data.

---

## 3. Knowledge-Based Agent & Prolog Reasoning Audit

### A. Knowledge Base (KB)
All 10 required domain concepts are explicitly represented:
- **Stored Domain Data (PostgreSQL):** `Applicant`, `ApplicantEducation`, `ApplicantExperience`, `ApplicantProject`, `Skill`, `Certification`, `ApplicantSkill`, `ApplicantCertification` (each with `verified` flags), `Vacancy`, and `RecruitmentRequirement` (`mandatory`, `verified_only`, `weight`).
- **Declarative Domain Rules (Prolog):** Education hierarchy (`education_rank/2`, lines 173–182), field matching (`field_compatible/2`, lines 166–171), evidence matching (`item_satisfied/3`, lines 92–99), mandatory evaluation (`mandatory_status/2`, lines 278–283), and weighted normalization (`normalized_score/5`, lines 187–198).

### B. Prolog Facts & Dynamic Knowledge Base
- `main/0` ([prolog/engine.pl#L16-L26](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L16-L26)) reads JSON via `atom_json_dict/3` and `evaluate/3` / `rank_candidates/3` assert explicit dynamic Prolog facts (`kb_applicant/5`, `kb_applicant_exp/2`, `kb_education/4`, `kb_experience/5`, `kb_skill/3`, `kb_certification/3`, `kb_project/4`, `kb_vacancy/4`, `kb_weight/3`, `kb_requirement/6`) inside `setup_call_cleanup/3` with `clear_kb/0` before and after every evaluation (including errors).
- All Prolog evaluation rules (`criterion_result/4`, `education_eval/5`, `experience_eval/5`, `category_score/8`, `requirement_details/3`, `applicant_evidence/4`) query these asserted facts rather than raw JSON dicts, preventing state leakage across evaluations while keeping textbook fact-based inference.

### C. Prolog Rules & Logical Inference (Exact Predicates)
| Concept | Predicate | Location |
| --- | --- | --- |
| Entry point & JSON I/O | `main/0` | [prolog/engine.pl#L4-L11](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L4-L11) |
| Goal-based evaluation | `evaluate/3` | [prolog/engine.pl#L13-L34](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L13-L34) |
| Multi-condition criterion rules | `criterion_result/5` | [prolog/engine.pl#L36-L64](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L36-L64) |
| Category filtering & weighted ratio | `category_is/2`, `category_score/8`, `requirement_weight/2`, `item_satisfied/3` | [prolog/engine.pl#L66-L99](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L66-L99) |
| Degree hierarchy & field compatibility | `education_eval/5`, `education_record_status/6`, `legacy_education_status/5`, `experience_eval/5`, `field_compatible/2`, `education_rank/2`, `status_points/2` | [prolog/engine.pl#L101-L185](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L101-L185) |
| Recursive weight, normalization & rule trace | `normalized_score/5`, `sum_weights/2`, `build_trace/6` | [prolog/engine.pl#L187-L228](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L187-L228) |
| Per-requirement 3-state details + rule | `requirement_details/4`, `requirement_detail/4`, `requirement_detail_entry/3`, `applicant_evidence/4`, `evidence_lookup/3` | [prolog/engine.pl#L230-L276](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L230-L276) |
| Mandatory status derivation | `mandatory_status/2` | [prolog/engine.pl#L278-L283](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L278-L283) |
| Explanation generation | `explanation/5`, `detail_label/2`, `join_or_none/2`, `trace_summary/2` | [prolog/engine.pl#L285-L316](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L285-L316) |

### D. Knowledge-Based Agent Alignment
- **Percept:** Applicant profile + Vacancy criteria JSON.
- **Knowledge Base & Inference Engine:** `prolog/engine.pl` executed via SWI-Prolog.
- **Conclusion & Explanation:** `overall_score`, `criterion_scores`, `configured_weights`, `requirement_details`, `rule_trace`, `mandatory_requirements_status`, `explanation`.
- **Action & Knowledge Update:** Presented to HR (including [RequirementMatrix.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/RequirementMatrix.tsx) and [EvaluationExplanation.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/EvaluationExplanation.tsx)); HR toggles `verified` flags and records `RecruitmentDecision` + `AuditLog`.
- **Verdict:** Qualifies as a **rule-based knowledge-based decision-support system**.

### E. Separation of Knowledge and Inference
- **Verified:** Zero hardcoded job titles, required skills, or thresholds exist in `prolog/engine.pl`.
- **Consistency Verified at Runtime:** `test_education_field_empty_string_matches_null_behavior` confirms `education_field: ""` / `"   "` and `null` normalize identically in API schemas, DB persistence, and Prolog evaluation.

### F. Five-State Evidence Distinction Check
1. **Satisfied & verified:** `status = matched` (`matched_verified_evidence`, `matched_unverified_allowed`, `education_matched_*`, `experience_meets_minimum`).
2. **Claimed but unverified:** `status = unverified` (`unverified_evidence_requires_verification`, `education_unverified_*`, `experience_unverified_records`).
3. **Explicitly not satisfied:** `status = missing` (`confirmed_missing_evidence`, `education_missing_*`, `experience_below_minimum`) when `profile_verified == true`.
4. **Information not provided:** `status = unverified` (`profile_unverified_absent_evidence`, `education_unverified_profile`, `experience_unverified_profile`) when `profile_verified == false`.
5. **Requirement not applicable:** `applicable = false` (`education_not_required`, `experience_not_required`, `no_category_requirements`); excluded from `normalized_score/5`.
- **Mandatory vs. Score separation:** Confirmed — an unmet mandatory requirement sets `mandatory_requirements_status = unmet` independently of `overall_score`.

---

## 4. Explanation Facility Audit

- **Implemented & Verified:** `explanation/5` ([prolog/engine.pl#L285-L316](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L285-L316)) produces a complete summary containing overall score, mandatory status, `Matched: [...]`, `Missing: [...]`, `Unverified: [...]`, per-criterion raw scores, normalized weights, weighted contributions (`+X.XX`), and `"Human review required."`.
- **Structured Rule Trace:** `rule_trace` and `requirement_details` expose exact Prolog rule names (`weighted_requirement_ratio`, `education_matched_verified_record`, `confirmed_missing_evidence`, etc.) which [RequirementMatrix.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/RequirementMatrix.tsx) and [EvaluationExplanation.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/EvaluationExplanation.tsx) render directly in the UI.

---

## 5. Dataset & Knowledge Acquisition Audit

1. **O\*NET 31.1 Catalog ([data/onet_31_1_it_skill_suggestions.csv](file:///home/kbdebain/Desktop/HR/data/onet_31_1_it_skill_suggestions.csv)):**
   - **Verified:** 1,375 lines (1 header + **1,374 data rows**: 1,324 `software` + 50 `essential` skills across 5 IT occupations). Attributed under CC BY 4.0 in [docs/datasets.md](file:///home/kbdebain/Desktop/HR/docs/datasets.md). Never used as applicant evidence or hiring ground truth.
2. **Fictional Demo Data ([backend/scripts/seed_demo.py](file:///home/kbdebain/Desktop/HR/backend/scripts/seed_demo.py)):**
   - **Verified by static inspection:** Seeds **20 fictional applicants**, **5 active vacancies**, **1 admin**, and **2 recruiters** (not re-executed against the live DB during this audit to avoid modifying existing DB state).
3. **Synthetic Benchmark ([docs/synthetic_benchmark.json](file:///home/kbdebain/Desktop/HR/docs/synthetic_benchmark.json)):**
   - **Verified by runtime tests:** All **7 cases** (`matched_profile`, `confirmed_missing_skill`, `unverified_skill`, `unrelated_higher_degree`, `preferred_evidence_only`, `verified_only_evidence`, `equal_score_tie`) now execute automatically via `@pytest.mark.parametrize` in `test_synthetic_benchmark_cases` and all **7/7 passed**.

---

## 6. Human-in-the-Loop & Fairness Audit

- **Human Oversight:** `human_review_required: true` is always returned; final hiring decisions require `POST /api/applications/{id}/decision` with a written `reason` (min 5 chars).
- **Job-Related Criteria Only:** `applicant_payload()` ([services.py#L51-L66](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L51-L66)) excludes name, email, phone, and location from Prolog evaluation.
- **Anonymized Review:** UI includes an **Anonymize** toggle for directory, ranking, and comparison views.
- **Fairness Test:** `test_fairness_identical_qualifications_produce_identical_scores` executed and passed.

---

## 7. Functional Testing & Coverage Matrix (Actual Results)

### Pytest Suite (`pytest -v` → **26 passed**)
| Test | Status | Coverage |
| --- | --- | --- |
| `test_create_applicant_and_vacancy_rejects_invalid_weights` | **PASSED** | Applicant/vacancy creation, invalid weight sum 422 |
| `test_evaluation_calls_real_prolog_and_persists_result` | **PASSED** | Real `swipl` evaluation + persistence |
| `test_prolog_plunit_suite` | **PASSED** | Executes all 18 SWI-Prolog PlUnit tests |
| `test_applicant_can_register_apply_and_see_application` | **PASSED** | Self-service registration, profile, education/projects/evidence, apply, verify |
| `test_hr_records_decision_and_access_is_role_protected` | **PASSED** | Decision reasons, recruiter notes, audit logs, RBAC |
| `test_vacancy_ranking_uses_stable_applicant_id_tie_break` | **PASSED** | Deterministic ascending `applicant_id` tie-breaking |
| `test_administrator_can_change_vacancy_lifecycle` | **PASSED** | Draft → active → closed + invalid status 422 |
| `test_fairness_identical_qualifications_produce_identical_scores` | **PASSED** | Identical qualifications yield identical Prolog output |
| `test_hr_update_applicant_rejects_duplicate_email_and_benchmark_exists` | **PASSED** | Duplicate email 409 + benchmark file presence |
| `test_unverified_experience_record_requires_review` | **PASSED** | Unverified experience record sets `review_required` |
| `test_synthetic_benchmark_cases` (×7 parametrized) | **PASSED (7/7)** | All 7 cases in `docs/synthetic_benchmark.json` |
| `test_education_field_empty_string_matches_null_behavior` | **PASSED** | `education_field: ""` / `"   "` vs `null` on create, update, and evaluation |
| `test_profile_verify_toggle_and_offer_made_preservation` | **PASSED** | `PATCH /api/applicants/{id}/verify` + `offer_made` preserved across re-eval |
| `test_mandatory_certifications_vacancy_edit_and_evidence_verification_reeval` | **PASSED** | Mandatory certs, evidence verification + re-eval, vacancy edit + re-eval, `rule_trace`, `explanation` |
| `test_pdf_and_csv_report_exports_and_role_guards` | **PASSED** | Vacancy & applicant CSV/PDF downloads, CSV injection escaping, `/api/profile*` 403 for staff, recruiter access to `/api/admin/vacancies` |
| `test_prolog_subprocess_failure_returns_502_or_503` | **PASSED** | Mocked `swipl` missing/timeout (`503`), non-zero exit & invalid JSON (`502`) |
| `test_applicant_payload_passes_raw_qualifications_experiences_and_projects` | **PASSED** | Raw `qualification`, `experiences`, and `projects` serialized to Prolog |
| `test_resolve_jwt_secret_requires_secure_secret_in_production` | **PASSED** | Rejects missing/default/short `JWT_SECRET` when `ENVIRONMENT=production` |
| `test_guest_application_cv_upload_duplicates_and_hr_access` | **PASSED** | Guest application, PDF validation, duplicate `409`, `401` guards, HR CV download & verification |
| `test_guest_submission_cannot_overwrite_registered_applicant` | **PASSED** | Rejects guest application colliding with registered user email (`409`) |

### SWI-Prolog PlUnit Suite (`swipl ... -g run_tests` → **18 / 18 PASSED**)
All 18 PlUnit tests in [prolog/tests/recruitment_tests.pl](file:///home/kbdebain/Desktop/HR/prolog/tests/recruitment_tests.pl) passed (`full_match`, `absent_evidence_is_unverified`, `unmet_mandatory_is_separate_from_score`, `no_cert_requirements_normalizes_applicable_weights`, `higher_degree_in_matching_field_satisfies_lower_threshold`, `higher_degree_in_unrelated_field_does_not_match`, `preferred_unverified_requirement_does_not_fail_mandatory_status`, `verified_only_requires_verified_evidence`, `unverified_experience_records_need_review`, `unverified_legacy_education_needs_review`, `empty_education_field_treated_as_unrestricted`, `mandatory_certification_missing_sets_unmet`, `rule_trace_and_explanation_include_weights_and_contributions`, `zero_weight_missing_skill_does_not_report_matched`, `degree_name_mapping_in_prolog`, `asserted_facts_cleaned_up_after_evaluation_and_error`, `rank_candidates_orders_by_score_and_cleans_up`, `rank_candidates_equal_score_ties_break_ascending_id_and_queries_records`).

### Scenario Coverage Gaps Remaining
- **Automated headless-browser UI E2E tests**: Not present in the repo (`frontend/package.json` has no browser/DOM test framework).

---

## 8. LangGraph and LLM Assessment

- **Recommendation: Do NOT add LangGraph or an LLM.**
- The workflow is a deterministic, auditable state machine backed by PostgreSQL (`Application.status`, `InterviewRecord`, `RecruitmentDecision`, `AuditLog`) and deterministic Prolog inference.

---

## 9. Instructor Requirement Compliance Matrix

| Requirement | Status | Evidence | Verification | Gap / Action |
| --- | --- | --- | --- | --- |
| 1. Register applicants | Implemented | `register` ([workflow.py#L81](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L81)), `add_applicant` ([main.py#L53](file:///home/kbdebain/Desktop/HR/backend/app/main.py#L53)) | Runtime (`pytest`) | None |
| 2. Record education | Implemented | `ApplicantEducation`, `add_education` ([workflow.py#L158](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L158)) | Runtime (`pytest`) | None |
| 3. Record experience | Implemented | `ApplicantExperience`, `add_experience` ([workflow.py#L193](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L193)) | Runtime (`pytest`) | None |
| 4. Record skills | Implemented | `ApplicantSkill`, `set_my_evidence` ([workflow.py#L168](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L168)) | Runtime (`pytest`) | None |
| 5. Record certifications | Implemented | `ApplicantCertification`, `set_my_evidence` ([workflow.py#L168](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L168)) | Runtime (`pytest`) | None |
| 6. Define vacancy requirements | Implemented | `add_vacancy` ([main.py#L104](file:///home/kbdebain/Desktop/HR/backend/app/main.py#L104)), `update_vacancy` ([workflow.py#L676](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L676)) | Runtime (`pytest`) | None |
| 7. Evaluate candidates | Implemented | `evaluate` ([main.py#L127](file:///home/kbdebain/Desktop/HR/backend/app/main.py#L127)), `evaluate/3` ([engine.pl#L13](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L13)) | Runtime (`pytest` + `swipl`) | None |
| 8. Rank candidates | Implemented | `ranking` ([workflow.py#L352](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L352)) | Runtime (`pytest`) | Optional subprocess batching at scale |
| 9. Identify missing qualifications | Implemented | `requirement_details/4` ([engine.pl#L230](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L230)), `mandatory_status/2` ([engine.pl#L278](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L278)) | Runtime (`pytest` + `swipl`) | None |
| 10. Explain evaluation results | Implemented | `explanation/5` ([engine.pl#L285](file:///home/kbdebain/Desktop/HR/prolog/engine.pl#L285)), [RequirementMatrix.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/RequirementMatrix.tsx), [EvaluationExplanation.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/EvaluationExplanation.tsx) | Runtime (`pytest` + `swipl` + `next build`) | Browser click-through not automated |
| 11. Generate reports | Implemented | `applicant_report`, `vacancy_report`, `_report_response` ([workflow.py#L409-L491](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L409-L491)) | Runtime (`pytest`) | None |
| 12. Admin manage vacancies | Implemented | `update_vacancy` ([workflow.py#L676](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L676)), `set_vacancy_status` ([workflow.py#L700](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L700)) | Runtime (`pytest`) | None |
| Problem definition and analysis | Implemented | [09.md](file:///home/kbdebain/Desktop/HR/09.md), [academic_documentation.md](file:///home/kbdebain/Desktop/HR/docs/academic_documentation.md) | Static inspection | None |
| Knowledge acquisition | Implemented | [onet_31_1_it_skill_suggestions.csv](file:///home/kbdebain/Desktop/HR/data/onet_31_1_it_skill_suggestions.csv), [datasets.md](file:///home/kbdebain/Desktop/HR/docs/datasets.md) | Static inspection | None |
| Knowledge representation | Implemented | Asserted dynamic KB facts (`kb_applicant/5`, `kb_education/4`, `kb_experience/5`, `kb_skill/3`, `kb_certification/3`, `kb_project/4`, `kb_vacancy/4`, `kb_weight/3`, `kb_requirement/6`) in `engine.pl`, normalized SQL tables | Runtime (`swipl`) | None |
| Inference mechanism | Implemented | [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl) | Runtime (`swipl`) | None |
| Explanation facility | Implemented | `explanation/5`, `rule_trace`, `requirement_details`, [RequirementMatrix.tsx](file:///home/kbdebain/Desktop/HR/frontend/components/recruitment/RequirementMatrix.tsx) | Runtime (`pytest` + `swipl`) | Browser click-through not automated |
| Graphical user interface | Implemented | Modular Next.js app ([frontend/components/](file:///home/kbdebain/Desktop/HR/frontend/components)) | `tsc --noEmit` + `next build` | No headless browser E2E suite |
| Prolog integration | Implemented | `evaluate_with_prolog` ([services.py#L124](file:///home/kbdebain/Desktop/HR/backend/app/services.py#L124)) | Runtime (`pytest`) | None |
| Testing and evaluation | Implemented | [test_api.py](file:///home/kbdebain/Desktop/HR/backend/tests/test_api.py) (26/26), [recruitment_tests.pl](file:///home/kbdebain/Desktop/HR/prolog/tests/recruitment_tests.pl) (18/18) | Runtime (`pytest` + `swipl`) | Add browser E2E tests if desired |
| Documentation | Implemented | [README.md](file:///home/kbdebain/Desktop/HR/README.md), [architecture.md](file:///home/kbdebain/Desktop/HR/docs/architecture.md), [academic_documentation.md](file:///home/kbdebain/Desktop/HR/docs/academic_documentation.md), [UI/UX.md](file:///home/kbdebain/Desktop/HR/UI/UX.md) | Static inspection | None |
| Demonstration readiness | Implemented | Docker Compose builds & tests passing (`api`, `db`, `frontend`) | Runtime (`compose` + `pytest` + `swipl`) | Start Compose & seed DB (`seed_demo.py`) for live demo |

---

## 10. Academic Demonstration Readiness

All **12 demonstration steps** are implemented and backed by passing runtime backend/Prolog tests and a clean Next.js production build. Run `docker compose up --build -d` and `docker compose exec api python scripts/seed_demo.py` when ready to demonstrate at `http://localhost:3002`.

---

## 11. Prioritized Findings & Improvement Plan

- **Critical / High:** None remaining.
- **Medium:**
  - Add an optional Playwright E2E test suite if automated browser DOM regression coverage is desired.
- **Low:**
  - Batch candidate evaluation into a single `swipl` call inside HTTP `ranking` ([workflow.py#L440](file:///home/kbdebain/Desktop/HR/backend/app/workflow.py#L440)) using `rank_candidates/3` if applicant pools grow large.

---

## 12. Direct Answers (Section 14)

1. **Does the current implementation satisfy Project 6?**  
   **Yes.** All 12 functional requirements, public guest applications + CV uploads, expected outputs, human-in-the-loop safeguards, and reporting features are implemented and verified.
2. **Does it satisfy the instructor's Knowledge-Based Agents concepts?**  
   **Yes.** Applicant and vacancy payloads are asserted as dynamic Prolog facts and queried via Prolog rules (`setup_call_cleanup/3` + `clear_kb/0`), while `services.py` only preprocesses overlapping experience intervals.
3. **Is Prolog genuinely the primary reasoning engine?**  
   **Yes.** All criterion scoring, degree mapping, weight normalization, mandatory status checks, ranking, rule traces, and explanations execute in [prolog/engine.pl](file:///home/kbdebain/Desktop/HR/prolog/engine.pl).
4. **Is the system a real knowledge-based expert system?**  
   **Yes.** Declarative domain criteria in PostgreSQL are separated from the Prolog inference rules and provide explainable decision support.
5. **What are the five most important improvements?**  
   Completed: (1) dynamic asserted Prolog facts + `qualification_level/2` + `rank_candidates/3` + `setup_call_cleanup/3` isolation; (2) public guest application + private PDF/DOCX CV upload flow (`POST /api/public/applications` + `GuestApplicationModal.tsx`); (3) production `JWT_SECRET` guard in `security.py`; (4) HR UI project verification in `CandidateDrawer.tsx` & `CandidateEvaluationView.tsx`; (5) verified `26/26` `pytest`, `18/18` PlUnit, and `hr-frontend` production build. Remaining optional improvement: Playwright UI E2E tests.
6. **What must be fixed before submission?**  
   Nothing blocking — all builds and tests pass; run `docker compose up -d` (and `seed_demo.py` if needed) before live demo at `http://localhost:3002`.
7. **What features should we avoid adding?**  
   Avoid LangGraph, LLMs, machine learning models, or automated hiring without human HR approval.
8. **Is the project ready for presentation and demonstration?**  
   **Yes.** All `26/26` pytest tests and `18/18` PlUnit tests pass, and Next.js builds cleanly with zero TypeScript errors.
