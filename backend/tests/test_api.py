import json
import os
from pathlib import Path
import shutil
import subprocess

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import get_db
from app.main import app
from app.models import Base, User
from app.security import create_token, hash_password


@pytest.fixture()
def client(tmp_path: Path):
    engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, expire_on_commit=False)
    with TestSession() as db:
        staff = User(email="admin@test.local", full_name="Test Admin", role="administrator", password_hash=hash_password("Test-Password-123!"))
        db.add(staff); db.commit(); db.refresh(staff)
        token = create_token(staff)

    def override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as test_client:
        test_client.headers.update({"Authorization": f"Bearer {token}"})
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def test_create_applicant_and_vacancy_rejects_invalid_weights(client):
    response = client.post("/api/applicants", json={
        "full_name": "Demo Candidate", "email": "demo@example.com", "education_level": "bachelor",
        "field_of_study": "Computer Science", "experience_years": 3,
        "skills": [{"name": "Python", "verified": True}],
    })
    assert response.status_code == 201
    assert response.json()["skills"] == ["Python"]
    invalid = client.post("/api/vacancies", json={"title": "Engineer", "education_weight": 30})
    assert invalid.status_code == 422


def test_evaluation_calls_real_prolog_and_persists_result(client):
    executable = os.environ.get("PROLOG_EXECUTABLE", "swipl")
    if not __import__("shutil").which(executable):
        pytest.skip("SWI-Prolog is installed in the API container, not the host environment")
    applicant = client.post("/api/applicants", json={
        "full_name": "Fictional Candidate", "email": "candidate@example.com", "education_level": "bachelor",
        "field_of_study": "Computer Science", "experience_years": 4, "profile_verified": True,
        "skills": [{"name": "Python", "verified": True}],
    }).json()
    vacancy = client.post("/api/vacancies", json={
        "title": "Software Engineer", "status": "active", "required_education": "bachelor",
        "education_field": "Computer Science", "minimum_experience": 2,
        "requirements": [{"category": "skill", "value": "Python", "mandatory": True}],
    }).json()
    result = client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}")
    assert result.status_code == 201, result.text
    body = result.json()
    assert body["result"]["overall_score"] == 100
    assert body["result"]["mandatory_requirements_status"] == "matched"
    fetched = client.get(f"/api/evaluations/{body['id']}")
    assert fetched.json()["result"] == body["result"]


def test_prolog_plunit_suite():
    executable = os.environ.get("PROLOG_EXECUTABLE", "swipl")
    if not __import__("shutil").which(executable):
        pytest.skip("SWI-Prolog is installed in the API container, not the host environment")
    suite = Path(__file__).resolve().parents[2] / "prolog" / "tests" / "recruitment_tests.pl"
    completed = subprocess.run([executable, "-q", "-s", str(suite), "-g", "run_tests", "-t", "halt"], capture_output=True, text=True, timeout=10)
    assert completed.returncode == 0, completed.stderr + completed.stdout


def test_applicant_can_register_apply_and_see_application(client):
    vacancy = client.post("/api/vacancies", json={
        "title": "Fictional Analyst", "status": "active", "minimum_experience": 0,
        "education_weight": 25, "experience_weight": 25, "skills_weight": 40, "certifications_weight": 10,
    }).json()
    registered = client.post("/api/auth/register", json={
        "full_name": "Sam Example", "email": "sam@example.com", "password": "Applicant-Password-123!",
    })
    assert registered.status_code == 201, registered.text
    token = registered.json()["access_token"]
    applicant_client = TestClient(app)
    applicant_client.headers.update({"Authorization": f"Bearer {token}"})
    assert applicant_client.get("/api/applicants").status_code == 403
    education = applicant_client.post("/api/profile/education", json={"institution": "Fictional College", "qualification": "Bachelor of Science", "field_of_study": "Computer Science"})
    assert education.status_code == 201, education.text
    project = applicant_client.post("/api/profile/projects", json={"title": "Sample Portfolio", "url": "https://example.com/portfolio", "technologies": "Python"})
    assert project.status_code == 201, project.text
    for _ in range(2):
        evidence = applicant_client.patch("/api/profile/evidence", json={"skills": ["Python"], "certifications": ["Example Certificate"]})
        assert evidence.status_code == 200, evidence.text
    applied = applicant_client.post("/api/applications", json={"vacancy_id": vacancy["id"], "cover_note": "I am interested in the role."})
    assert applied.status_code == 201, applied.text
    assert applied.json()["status"] == "submitted"
    assert applicant_client.get("/api/applications/mine").json()[0]["vacancy_title"] == "Fictional Analyst"
    assert applicant_client.post("/api/applications", json={"vacancy_id": vacancy["id"]}).status_code == 409
    person_id = applicant_client.get("/api/profile").json()["id"]
    verification = client.patch(f"/api/applicants/{person_id}/education/{education.json()['id']}/verify", params={"verified": "true"})
    assert verification.status_code == 200 and verification.json()["verified"] is True


def test_hr_records_decision_and_access_is_role_protected(client):
    applicant = client.post("/api/applicants", json={"full_name": "Sam Example", "email": "sam2@example.com"}).json()
    vacancy = client.post("/api/vacancies", json={"title": "Support Specialist", "status": "active"}).json()
    application = client.post("/api/auth/register", json={"full_name": "Taylor Sample", "email": "taylor@example.com", "password": "Applicant-Password-123!"}).json()
    token = application["access_token"]
    with TestClient(app) as applicant_client:
        applicant_client.headers.update({"Authorization": f"Bearer {token}"})
        submitted = applicant_client.post("/api/applications", json={"vacancy_id": vacancy["id"]}).json()
    # A recruiter decision is explicit, reasoned, and saved as a separate record.
    decision = client.post(f"/api/applications/{submitted['id']}/decision", json={"decision": "not_selected", "reason": "Role requirements were not demonstrated."})
    assert decision.status_code == 201, decision.text
    assert decision.json()["decision"] == "not_selected"
    assert client.get(f"/api/applications/{submitted['id']}/decisions").json()[0]["reason"] == "Role requirements were not demonstrated."
    note = client.post(f"/api/applications/{submitted['id']}/notes", json={"body": "Review evidence against the role criteria."})
    assert note.status_code == 201, note.text
    assert client.get(f"/api/applications/{submitted['id']}/notes").json()[0]["body"] == "Review evidence against the role criteria."
    assert client.get("/api/admin/audit-logs").status_code == 200


def test_vacancy_ranking_uses_stable_applicant_id_tie_break(client):
    vacancy = client.post("/api/vacancies", json={"title": "No threshold role", "status": "active"}).json()
    applicant_ids = []
    for name, email in (("First Example", "first@example.com"), ("Second Example", "second@example.com")):
        token = client.post("/api/auth/register", json={"full_name": name, "email": email, "password": "Applicant-Password-123!"}).json()["access_token"]
        with TestClient(app) as applicant_client:
            applicant_client.headers.update({"Authorization": f"Bearer {token}"})
            applicant_client.post("/api/applications", json={"vacancy_id": vacancy["id"]})
        applicant_ids.append(client.get("/api/applicants", params={"q": name.split()[0]}).json()[0]["id"])
    ranking = client.get(f"/api/vacancies/{vacancy['id']}/ranking").json()["ranking"]
    assert [row["applicant_id"] for row in ranking] == sorted(applicant_ids)
    assert [row["rank"] for row in ranking] == [1, 2]


def test_administrator_can_change_vacancy_lifecycle(client):
    vacancy = client.post("/api/vacancies", json={"title": "Lifecycle role", "status": "draft"}).json()
    activated = client.patch(f"/api/admin/vacancies/{vacancy['id']}/status", params={"status": "active"})
    assert activated.status_code == 200, activated.text
    assert activated.json()["status"] == "active"
    closed = client.patch(f"/api/admin/vacancies/{vacancy['id']}/status", params={"status": "closed"})
    assert closed.status_code == 200, closed.text
    assert closed.json()["status"] == "closed"
    assert client.patch(f"/api/admin/vacancies/{vacancy['id']}/status", params={"status": "invalid"}).status_code == 422


def test_fairness_identical_qualifications_produce_identical_scores(client):
    executable = os.environ.get("PROLOG_EXECUTABLE", "swipl")
    if not __import__("shutil").which(executable):
        pytest.skip("SWI-Prolog is installed in the API container, not the host environment")
    vacancy = client.post("/api/vacancies", json={
        "title": "Fairness Check Role", "status": "active", "required_education": "bachelor",
        "education_field": "Computer Science", "minimum_experience": 2,
        "requirements": [{"category": "skill", "value": "Python", "mandatory": True}],
    }).json()
    a1 = client.post("/api/applicants", json={
        "full_name": "Person Alpha", "email": "alpha@example.com", "education_level": "bachelor",
        "field_of_study": "Computer Science", "experience_years": 3, "profile_verified": True,
        "skills": [{"name": "Python", "verified": True}],
    }).json()
    a2 = client.post("/api/applicants", json={
        "full_name": "Person Zeta", "email": "zeta@example.com", "education_level": "bachelor",
        "field_of_study": "Computer Science", "experience_years": 3, "profile_verified": True,
        "skills": [{"name": "Python", "verified": True}],
    }).json()
    r1 = client.post(f"/api/applicants/{a1['id']}/evaluate/{vacancy['id']}").json()["result"]
    r2 = client.post(f"/api/applicants/{a2['id']}/evaluate/{vacancy['id']}").json()["result"]
    assert r1 == r2


def test_hr_update_applicant_rejects_duplicate_email_and_benchmark_exists(client):
    import json
    benchmark_path = Path(__file__).resolve().parents[2] / "docs" / "synthetic_benchmark.json"
    benchmark = json.loads(benchmark_path.read_text(encoding="utf-8"))
    case_ids = {c["id"] for c in benchmark["cases"]}
    assert {"matched_profile", "confirmed_missing_skill", "unverified_skill", "unrelated_higher_degree", "equal_score_tie"}.issubset(case_ids)

    a1 = client.post("/api/applicants", json={"full_name": "First", "email": "one@example.com"}).json()
    a2 = client.post("/api/applicants", json={"full_name": "Second", "email": "two@example.com"}).json()
    conflict = client.put(f"/api/applicants/{a2['id']}", json={"full_name": "Second", "email": "one@example.com"})
    assert conflict.status_code == 409


def test_unverified_experience_record_requires_review(client):
    executable = os.environ.get("PROLOG_EXECUTABLE", "swipl")
    if not __import__("shutil").which(executable):
        pytest.skip("SWI-Prolog is installed in the API container, not the host environment")
    vacancy = client.post("/api/vacancies", json={
        "title": "Experience Check", "status": "active", "minimum_experience": 2,
    }).json()
    reg = client.post("/api/auth/register", json={
        "full_name": "Exp User", "email": "exp@example.com", "password": "Applicant-Password-123!",
    }).json()
    with TestClient(app) as app_client:
        app_client.headers.update({"Authorization": f"Bearer {reg['access_token']}"})
        app_client.post("/api/profile/experience", json={
            "employer": "Acme", "job_title": "Dev", "start_date": "2020-01-01T00:00:00Z", "end_date": "2024-01-01T00:00:00Z", "relevant": True,
        })
        applicant_id = app_client.get("/api/profile").json()["id"]
    result = client.post(f"/api/applicants/{applicant_id}/evaluate/{vacancy['id']}").json()["result"]
    assert result["overall_score"] == 0
    assert result["mandatory_requirements_status"] == "review_required"


def _require_swipl():
    executable = os.environ.get("PROLOG_EXECUTABLE", "swipl")
    if not shutil.which(executable):
        pytest.skip("SWI-Prolog is installed in the API container, not the host environment")


BENCHMARK_PATH = Path(__file__).resolve().parents[2] / "docs" / "synthetic_benchmark.json"
BENCHMARK_CASES = json.loads(BENCHMARK_PATH.read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("case", BENCHMARK_CASES, ids=lambda item: item["id"])
def test_synthetic_benchmark_cases(client, case):
    _require_swipl()
    case_id = case["id"]

    if case_id == "equal_score_tie":
        vacancy = client.post("/api/vacancies", json={"title": "Tie Role", "status": "active"}).json()
        ids = []
        for idx, name in enumerate(("Tie One", "Tie Two")):
            reg = client.post("/api/auth/register", json={
                "full_name": name, "email": f"tie{idx}@example.com", "password": "Applicant-Password-123!",
            }).json()
            with TestClient(app) as app_client:
                app_client.headers.update({"Authorization": f"Bearer {reg['access_token']}"})
                app_client.post("/api/applications", json={"vacancy_id": vacancy["id"]})
                ids.append(app_client.get("/api/profile").json()["id"])
        ranked = client.get(f"/api/vacancies/{vacancy['id']}/ranking").json()["ranking"]
        assert [row["applicant_id"] for row in ranked] == sorted(ids)
        return

    req_verified_only = case_id == "verified_only_evidence"
    req_mandatory = case_id != "preferred_evidence_only"
    vacancy = client.post("/api/vacancies", json={
        "title": f"Benchmark {case_id}",
        "status": "active",
        "required_education": "bachelor",
        "education_field": "Computer Science",
        "minimum_experience": 2,
        "requirements": [
            {"category": "skill", "value": "Python", "mandatory": req_mandatory, "verified_only": req_verified_only},
        ],
    }).json()

    applicant_payload = {
        "full_name": f"Candidate {case_id}",
        "email": f"{case_id}@example.com",
        "education_level": "bachelor",
        "field_of_study": "Computer Science",
        "experience_years": 3,
        "profile_verified": True,
        "skills": [{"name": "Python", "verified": True}],
    }
    if case_id == "confirmed_missing_skill":
        applicant_payload["skills"] = []
    elif case_id == "unverified_skill":
        applicant_payload["profile_verified"] = False
        applicant_payload["skills"] = []
    elif case_id == "unrelated_higher_degree":
        applicant_payload["education_level"] = "master"
        applicant_payload["field_of_study"] = "History"
    elif case_id in {"preferred_evidence_only", "verified_only_evidence"}:
        applicant_payload["skills"] = [{"name": "Python", "verified": False}]

    applicant = client.post("/api/applicants", json=applicant_payload).json()
    result = client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").json()["result"]
    assert result["mandatory_requirements_status"] == case["expected_mandatory_status"]


def test_education_field_empty_string_matches_null_behavior(client):
    _require_swipl()
    vac_empty = client.post("/api/vacancies", json={
        "title": "Empty Field Role", "status": "active",
        "required_education": "bachelor", "education_field": "   ", "minimum_experience": 1,
    })
    assert vac_empty.status_code == 201, vac_empty.text
    assert vac_empty.json()["education_field"] is None

    vac_null = client.post("/api/vacancies", json={
        "title": "Null Field Role", "status": "active",
        "required_education": "bachelor", "education_field": None, "minimum_experience": 1,
    }).json()

    applicant = client.post("/api/applicants", json={
        "full_name": "Math Major", "email": "math@example.com",
        "education_level": "bachelor", "field_of_study": "", "experience_years": 2, "profile_verified": True,
    })
    assert applicant.status_code == 201, applicant.text
    assert applicant.json()["field_of_study"] is None

    r_empty = client.post(f"/api/applicants/{applicant.json()['id']}/evaluate/{vac_empty.json()['id']}").json()["result"]
    r_null = client.post(f"/api/applicants/{applicant.json()['id']}/evaluate/{vac_null['id']}").json()["result"]
    assert r_empty == r_null
    assert r_empty["overall_score"] == 100
    assert r_empty["mandatory_requirements_status"] == "matched"

    updated = client.put(f"/api/vacancies/{vac_empty.json()['id']}", json={
        "title": "Updated Empty Field Role", "status": "active",
        "required_education": "bachelor", "education_field": "", "minimum_experience": 1,
    })
    assert updated.status_code == 200
    fetched = client.get(f"/api/vacancies/{vac_empty.json()['id']}").json()
    assert fetched["education_field"] is None


def test_profile_verify_toggle_and_offer_made_preservation(client):
    _require_swipl()
    vacancy = client.post("/api/vacancies", json={
        "title": "Backend Engineer", "status": "active",
        "required_education": "bachelor", "education_field": "Computer Science", "minimum_experience": 2,
        "requirements": [{"category": "skill", "value": "Python", "mandatory": True, "verified_only": False}],
    }).json()
    reg = client.post("/api/auth/register", json={
        "full_name": "Toggle User", "email": "toggle@example.com", "password": "Applicant-Password-123!",
    }).json()
    with TestClient(app) as app_client:
        app_client.headers.update({"Authorization": f"Bearer {reg['access_token']}"})
        app_client.put("/api/profile", json={
            "full_name": "Toggle User", "email": "toggle@example.com",
            "education_level": "bachelor", "field_of_study": "Computer Science", "experience_years": 3,
        })
        app_client.patch("/api/profile/evidence", json={"skills": ["Python"], "certifications": []})
        applicant_id = app_client.get("/api/profile").json()["id"]
        app_record = app_client.post("/api/applications", json={"vacancy_id": vacancy["id"]}).json()

    before = client.post(f"/api/applicants/{applicant_id}/evaluate/{vacancy['id']}").json()["result"]
    assert before["mandatory_requirements_status"] == "review_required"

    toggled_on = client.patch(f"/api/applicants/{applicant_id}/verify", params={"verified": "true"})
    assert toggled_on.status_code == 200 and toggled_on.json()["profile_verified"] is True

    after = client.post(f"/api/applicants/{applicant_id}/evaluate/{vacancy['id']}").json()["result"]
    assert after["overall_score"] == 100
    assert after["mandatory_requirements_status"] == "matched"

    decision = client.post(f"/api/applications/{app_record['id']}/decision", json={
        "decision": "offer_made", "reason": "Strong verified profile and skills.",
    })
    assert decision.status_code == 201

    client.post(f"/api/applicants/{applicant_id}/evaluate/{vacancy['id']}")
    apps = client.get("/api/applications", params={"vacancy_id": vacancy["id"]}).json()
    assert apps[0]["status"] == "offer_made"


def test_mandatory_certifications_vacancy_edit_and_evidence_verification_reeval(client):
    _require_swipl()
    vacancy = client.post("/api/vacancies", json={
        "title": "Cloud Engineer", "status": "active",
        "required_education": "bachelor", "education_field": "Computer Science", "minimum_experience": 2,
        "education_weight": 20, "experience_weight": 20, "skills_weight": 40, "certifications_weight": 20,
        "requirements": [
            {"category": "skill", "value": "Python", "mandatory": True, "verified_only": True},
            {"category": "certification", "value": "AWS Solutions Architect", "mandatory": True, "verified_only": True},
        ],
    }).json()
    applicant = client.post("/api/applicants", json={
        "full_name": "Cert Candidate", "email": "cert@example.com",
        "education_level": "bachelor", "field_of_study": "Computer Science",
        "experience_years": 3, "profile_verified": True,
        "skills": [{"name": "Python", "verified": False}],
        "certifications": [],
    }).json()

    eval1 = client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").json()["result"]
    assert eval1["mandatory_requirements_status"] == "unmet"
    assert "Matched:" in eval1["explanation"]
    assert "Missing:" in eval1["explanation"]
    assert "Unverified:" in eval1["explanation"]
    trace_by_crit = {entry["criterion"]: entry for entry in eval1["rule_trace"]}
    assert trace_by_crit["certifications"]["status"] == "missing"
    assert trace_by_crit["certifications"]["weighted_contribution"] == 0
    assert trace_by_crit["skills"]["status"] == "unverified"

    verify_ev = client.patch(f"/api/applicants/{applicant['id']}/evidence", json={
        "skills": [{"name": "Python", "verified": True}],
        "certifications": [{"name": "AWS Solutions Architect", "verified": True}],
    })
    assert verify_ev.status_code == 200
    eval2 = client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").json()["result"]
    assert eval2["overall_score"] == 100
    assert eval2["mandatory_requirements_status"] == "matched"

    edited = client.put(f"/api/vacancies/{vacancy['id']}", json={
        "title": "Cloud Engineer", "status": "active",
        "required_education": "bachelor", "education_field": "Computer Science", "minimum_experience": 2,
        "education_weight": 20, "experience_weight": 20, "skills_weight": 40, "certifications_weight": 20,
        "requirements": [
            {"category": "skill", "value": "Python", "mandatory": True, "verified_only": True},
            {"category": "skill", "value": "Terraform", "mandatory": True, "verified_only": False},
            {"category": "certification", "value": "AWS Solutions Architect", "mandatory": True, "verified_only": True},
        ],
    })
    assert edited.status_code == 200
    eval3 = client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").json()["result"]
    assert eval3["mandatory_requirements_status"] == "unmet"
    assert eval3["overall_score"] == 80


def test_pdf_and_csv_report_exports_and_role_guards(client):
    _require_swipl()
    assert client.get("/api/profile").status_code == 403
    assert client.put("/api/profile", json={"full_name": "Admin User", "email": "admin@test.local"}).status_code == 403
    assert client.post("/api/profile/education", json={"institution": "X", "qualification": "BSc", "field_of_study": "CS"}).status_code == 403
    assert client.post("/api/profile/experience", json={"employer": "X", "job_title": "Dev"}).status_code == 403
    assert client.delete("/api/profile").status_code == 403

    recruiter = client.post("/api/admin/users", json={
        "full_name": "Recruiter One", "email": "recruiter-test@example.com",
        "password": "Recruiter-Password-123!", "role": "recruiter",
    })
    assert recruiter.status_code == 201
    rec_token = client.post("/api/auth/login", json={
        "email": "recruiter-test@example.com", "password": "Recruiter-Password-123!",
    }).json()["access_token"]

    vacancy = client.post("/api/vacancies", json={
        "title": "Reporting Role", "status": "active", "minimum_experience": 1,
    }).json()
    with TestClient(app) as rec_client:
        rec_client.headers.update({"Authorization": f"Bearer {rec_token}"})
        assert rec_client.get("/api/admin/vacancies").status_code == 200
    reg = client.post("/api/auth/register", json={
        "full_name": "=CMD('calc')", "email": "csvsafe@example.com", "password": "Applicant-Password-123!",
    }).json()
    with TestClient(app) as app_client:
        app_client.headers.update({"Authorization": f"Bearer {reg['access_token']}"})
        app_client.post("/api/applications", json={"vacancy_id": vacancy["id"]})
        applicant_id = app_client.get("/api/profile").json()["id"]

    client.post(f"/api/applicants/{applicant_id}/evaluate/{vacancy['id']}")

    vac_csv = client.get(f"/api/reports/vacancies/{vacancy['id']}", params={"format": "csv"})
    assert vac_csv.status_code == 200
    assert "text/csv" in vac_csv.headers["content-type"]
    assert "'=CMD('calc')" in vac_csv.text

    vac_pdf = client.get(f"/api/reports/vacancies/{vacancy['id']}", params={"format": "pdf"})
    assert vac_pdf.status_code == 200
    assert vac_pdf.headers["content-type"] == "application/pdf"
    assert vac_pdf.content.startswith(b"%PDF-")

    app_csv = client.get(f"/api/reports/applicants/{applicant_id}", params={"format": "csv"})
    assert app_csv.status_code == 200
    assert "'=CMD('calc')" in app_csv.text

    app_pdf = client.get(f"/api/reports/applicants/{applicant_id}", params={"format": "pdf"})
    assert app_pdf.status_code == 200
    assert app_pdf.content.startswith(b"%PDF-")


def test_prolog_subprocess_failure_returns_502_or_503(client, monkeypatch):
    applicant = client.post("/api/applicants", json={
        "full_name": "Subprocess Check", "email": "subproc@example.com",
    }).json()
    vacancy = client.post("/api/vacancies", json={"title": "Subprocess Role", "status": "active"}).json()

    def raise_missing(*args, **kwargs):
        raise FileNotFoundError("swipl not found")

    monkeypatch.setattr("app.services.subprocess.run", raise_missing)
    assert client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").status_code == 503

    def raise_timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired(cmd="swipl", timeout=8)

    monkeypatch.setattr("app.services.subprocess.run", raise_timeout)
    assert client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").status_code == 503

    monkeypatch.setattr(
        "app.services.subprocess.run",
        lambda *args, **kwargs: subprocess.CompletedProcess(args=[], returncode=1, stdout="", stderr="error"),
    )
    assert client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").status_code == 502

    monkeypatch.setattr(
        "app.services.subprocess.run",
        lambda *args, **kwargs: subprocess.CompletedProcess(args=[], returncode=0, stdout="{invalid-json", stderr=""),
    )
    assert client.post(f"/api/applicants/{applicant['id']}/evaluate/{vacancy['id']}").status_code == 502


def test_applicant_payload_passes_raw_qualifications_experiences_and_projects():
    from app.models import Applicant, ApplicantEducation, ApplicantExperience, ApplicantProject
    from app.services import applicant_payload

    person = Applicant(
        id=42, full_name="Payload Check", email="payload@example.com",
        education_level="unknown", field_of_study="Computer Science", experience_years=2.0, profile_verified=True,
    )
    person.educations = [
        ApplicantEducation(institution="Uni", qualification="B.Sc. Computer Science", field_of_study="Computer Science", verified=True)
    ]
    person.experiences = [
        ApplicantExperience(employer="Acme", job_title="Backend Dev", relevant=True, verified=True)
    ]
    person.projects = [
        ApplicantProject(title="Prolog Matcher", technologies="SWI-Prolog, FastAPI", verified=True)
    ]
    payload = applicant_payload(person)
    assert payload["qualifications"] == [{"qualification": "B.Sc. Computer Science", "field": "Computer Science", "verified": True}]
    assert payload["experiences"] == [{"employer": "Acme", "job_title": "Backend Dev", "relevant": True, "verified": True}]
    assert payload["projects"] == [{"title": "Prolog Matcher", "technologies": "SWI-Prolog, FastAPI", "verified": True}]


def test_resolve_jwt_secret_requires_secure_secret_in_production(monkeypatch):
    from app.security import DEFAULT_DEV_JWT_SECRET, resolve_jwt_secret

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("JWT_SECRET", raising=False)
    with pytest.raises(RuntimeError):
        resolve_jwt_secret()

    monkeypatch.setenv("JWT_SECRET", DEFAULT_DEV_JWT_SECRET)
    with pytest.raises(RuntimeError):
        resolve_jwt_secret()

    monkeypatch.setenv("JWT_SECRET", "too-short-secret")
    with pytest.raises(RuntimeError):
        resolve_jwt_secret()

    valid = "a-secure-random-production-secret-32-chars-min"
    monkeypatch.setenv("JWT_SECRET", valid)
    assert resolve_jwt_secret() == valid.encode()


def test_guest_application_cv_upload_duplicates_and_hr_access(client, tmp_path, monkeypatch):
    monkeypatch.setattr("app.workflow.UPLOAD_DIR", tmp_path / "uploads")

    vacancy = client.post("/api/vacancies", json={
        "title": "Public Portal Engineer", "status": "active", "required_education": "bachelor",
        "education_field": "Computer Science", "minimum_experience": 2,
        "requirements": [{"category": "skill", "value": "Python", "mandatory": True}],
    }).json()

    guest_payload = json.dumps({
        "vacancy_id": vacancy["id"],
        "full_name": "Guest Candidate",
        "email": "guest@example.com",
        "phone": "+1 555 0199",
        "location": "Remote",
        "education_level": "bachelor",
        "field_of_study": "Computer Science",
        "experience_years": 3.0,
        "cover_note": "Applying without an account.",
        "skills": ["Python", "FastAPI"],
        "certifications": ["AWS Cloud Practitioner"],
        "educations": [{"institution": "State University", "qualification": "B.Sc. Computer Science", "field_of_study": "Computer Science"}],
        "experiences": [{"employer": "Acme", "job_title": "Software Developer", "relevant": True}],
        "projects": [{"title": "Open Source Tool", "technologies": "Python"}],
    })

    with TestClient(app) as anon:
        bad_file = anon.post(
            "/api/public/applications",
            data={"payload": guest_payload},
            files={"cv": ("resume.txt", b"plain text", "text/plain")},
        )
        assert bad_file.status_code == 415

        bad_pdf = anon.post(
            "/api/public/applications",
            data={"payload": guest_payload},
            files={"cv": ("resume.pdf", b"not-a-pdf", "application/pdf")},
        )
        assert bad_pdf.status_code == 415

        submitted = anon.post(
            "/api/public/applications",
            data={"payload": guest_payload},
            files={"cv": ("resume.pdf", b"%PDF-1.4\n%guest cv\n", "application/pdf")},
        )
        assert submitted.status_code == 201, submitted.text
        body = submitted.json()
        assert body["reference_code"].startswith(f"PW-{vacancy['id']}-")
        assert body["status"] == "submitted"
        assert body["document"]["filename"] == "resume.pdf"

        duplicate = anon.post(
            "/api/public/applications",
            data={"payload": guest_payload},
            files={"cv": ("resume.docx", b"PK\x03\x04docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        assert duplicate.status_code == 409

        assert anon.get(f"/api/applicants/{body['applicant_id']}/documents").status_code == 401
        assert anon.get(f"/api/documents/{body['document']['id']}/download").status_code == 401
        assert anon.patch(f"/api/applicants/{body['applicant_id']}/verify", params={"verified": True}).status_code == 401
        assert anon.get("/api/applications").status_code == 401

    details = client.get(f"/api/applicants/{body['applicant_id']}/details").json()
    assert details["profile_verified"] is False
    assert all(item["verified"] is False for item in details["skills"])
    assert all(item["verified"] is False for item in details["certifications"])
    assert all(item["verified"] is False for item in details["education"])
    assert all(item["verified"] is False for item in details["experience"])
    assert all(item["verified"] is False for item in details["projects"])

    docs = client.get(f"/api/applicants/{body['applicant_id']}/documents")
    assert docs.status_code == 200
    assert len(docs.json()) == 1
    dl = client.get(f"/api/documents/{body['document']['id']}/download")
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF-1.4")

    apps = client.get("/api/applications").json()
    assert any(a["id"] == body["application_id"] and a["applicant_name"] == "Guest Candidate" for a in apps)

    assert client.patch(f"/api/applicants/{body['applicant_id']}/verify", params={"verified": True}).status_code == 200
    assert client.patch(f"/api/applications/{body['application_id']}/status", json={"status": "under_review"}).status_code == 200


def test_guest_submission_cannot_overwrite_registered_applicant(client, tmp_path, monkeypatch):
    monkeypatch.setattr("app.workflow.UPLOAD_DIR", tmp_path / "uploads")
    client.post("/api/auth/register", json={
        "full_name": "Registered User", "email": "registered@example.com", "password": "Strong-Password-123!",
    })
    vacancy = client.post("/api/vacancies", json={"title": "Backend Role", "status": "active"}).json()
    payload = json.dumps({
        "vacancy_id": vacancy["id"], "full_name": "Imposter", "email": "registered@example.com",
    })
    with TestClient(app) as anon:
        res = anon.post(
            "/api/public/applications",
            data={"payload": payload},
            files={"cv": ("cv.docx", b"PK\x03\x04docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        assert res.status_code == 409
