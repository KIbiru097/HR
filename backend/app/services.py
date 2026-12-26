import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Applicant, ApplicantCertification, ApplicantSkill, Certification, Evaluation, RecruitmentRequirement, Skill, Vacancy

PROJECT_ROOT = Path(__file__).resolve().parents[2]
PROLOG_ENGINE = PROJECT_ROOT / "prolog" / "engine.pl"


def _get_or_create(db: Session, model, name: str):
    clean = name.strip()
    existing = db.scalar(select(model).where(model.name.ilike(clean)))
    if existing:
        return existing
    obj = model(name=clean)
    db.add(obj)
    db.flush()
    return obj


def _clean_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def create_applicant(db: Session, data):
    applicant = Applicant(
        full_name=data.full_name.strip(), email=str(data.email).lower(), education_level=data.education_level,
        field_of_study=_clean_optional_text(data.field_of_study), experience_years=data.experience_years, profile_verified=data.profile_verified,
    )
    db.add(applicant)
    db.flush()
    for item in {x.name.casefold(): x for x in data.skills}.values():
        applicant.skill_links.append(ApplicantSkill(skill=_get_or_create(db, Skill, item.name), verified=item.verified))
    for item in {x.name.casefold(): x for x in data.certifications}.values():
        applicant.certification_links.append(ApplicantCertification(certification=_get_or_create(db, Certification, item.name), verified=item.verified))
    db.commit()
    db.refresh(applicant)
    return applicant


def applicant_payload(applicant: Applicant) -> dict:
    qualifications = [
        {"level": qualification_level(item.qualification), "field": _clean_optional_text(item.field_of_study), "verified": item.verified}
        for item in applicant.educations
    ]
    return {
        "id": applicant.id,
        "education_level": applicant.education_level,
        "field_of_study": _clean_optional_text(applicant.field_of_study),
        "experience_years": relevant_experience_years(applicant, verified_only=True),
        "potential_experience_years": relevant_experience_years(applicant),
        "profile_verified": applicant.profile_verified,
        "skills": [{"name": link.skill.name, "verified": link.verified} for link in applicant.skill_links],
        "certifications": [{"name": link.certification.name, "verified": link.verified} for link in applicant.certification_links],
        "qualifications": qualifications,
    }


def qualification_level(value: str) -> str:
    normalized = value.casefold()
    if any(term in normalized for term in ("ph.d", "phd", "doctorate")):
        return "phd"
    if any(term in normalized for term in ("master", "msc", "mba", "m.sc")):
        return "master"
    if any(term in normalized for term in ("bachelor", "bsc", "b.sc", "undergraduate")):
        return "bachelor"
    if any(term in normalized for term in ("diploma", "associate", "certificate")):
        return "diploma"
    return "unknown"


def relevant_experience_years(applicant: Applicant, verified_only: bool = False) -> float:
    relevant_records = [item for item in applicant.experiences if item.relevant and item.start_date]
    if relevant_records:
        intervals = []
        for item in relevant_records:
            if item.verified or not verified_only:
                start = item.start_date.date()
                end = (item.end_date or datetime.now(timezone.utc)).date()
                if end > start:
                    intervals.append((start, end))
        if not intervals:
            return 0.0
        intervals.sort()
        merged = []
        for start, end in intervals:
            if merged and start <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], end))
            else:
                merged.append((start, end))
        days = sum((end - start).days for start, end in merged)
        return round(days / 365.2425, 2)
    if verified_only and not applicant.profile_verified:
        return 0.0
    return applicant.experience_years


def vacancy_payload(vacancy: Vacancy) -> dict:
    return {
        "id": vacancy.id,
        "required_education": _clean_optional_text(vacancy.required_education),
        "education_field": _clean_optional_text(vacancy.education_field),
        "minimum_experience": vacancy.minimum_experience,
        "weights": {
            "education": vacancy.education_weight,
            "experience": vacancy.experience_weight,
            "skills": vacancy.skills_weight,
            "certifications": vacancy.certifications_weight,
        },
        "requirements": [{"category": r.category, "value": r.value, "mandatory": r.mandatory, "verified_only": r.verified_only, "weight": r.weight} for r in vacancy.requirements],
    }


def evaluate_with_prolog(applicant: Applicant, vacancy: Vacancy) -> dict:
    payload = {"applicant": applicant_payload(applicant), "vacancy": vacancy_payload(vacancy)}
    executable = os.environ.get("PROLOG_EXECUTABLE", "swipl")
    try:
        proc = subprocess.run(
            [executable, "-q", "-s", str(PROLOG_ENGINE), "-g", "main", "-t", "halt"],
            input=json.dumps(payload), text=True, capture_output=True, timeout=8, check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
        raise HTTPException(status_code=503, detail="SWI-Prolog evaluation service is unavailable") from exc
    if proc.returncode != 0:
        raise HTTPException(status_code=502, detail="Prolog evaluation failed")
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="Prolog returned an invalid evaluation response") from exc


def create_vacancy(db: Session, data):
    vacancy = Vacancy(
        title=data.title.strip(), status=data.status, required_education=_clean_optional_text(data.required_education),
        description=_clean_optional_text(data.description), department=_clean_optional_text(data.department), employment_type=data.employment_type,
        application_deadline=data.application_deadline,
        education_field=_clean_optional_text(data.education_field), minimum_experience=data.minimum_experience,
        education_weight=data.education_weight, experience_weight=data.experience_weight,
        skills_weight=data.skills_weight, certifications_weight=data.certifications_weight,
    )
    vacancy.requirements = [RecruitmentRequirement(**item.model_dump()) for item in data.requirements]
    db.add(vacancy)
    db.commit()
    db.refresh(vacancy)
    return vacancy


def evaluate_and_store(db: Session, applicant_id: int, vacancy_id: int) -> Evaluation:
    applicant = db.get(Applicant, applicant_id)
    vacancy = db.get(Vacancy, vacancy_id)
    if applicant is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    if vacancy is None:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    result = evaluate_with_prolog(applicant, vacancy)
    record = Evaluation(applicant_id=applicant_id, vacancy_id=vacancy_id, result=result)
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
