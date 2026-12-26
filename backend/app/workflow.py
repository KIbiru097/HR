from __future__ import annotations

import csv
import io
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import ValidationError
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (Applicant, ApplicantCertification, ApplicantEducation, ApplicantExperience, ApplicantProject,
                        ApplicantSkill, Application, AuditLog, Certification, Evaluation, InterviewRecord,
                        RecruiterNote, RecruitmentDecision, Skill, SupportingDocument, User, Vacancy)
from app.schemas import (ApplicationCreate, ApplicationStatusUpdate, DecisionInput, EducationInput,
                         ExperienceInput, GuestApplicationInput, LoginInput, ProfileUpdate, RegisterInput,
                         StaffCreate, EvidenceSetInput, VacancyUpdate, PasswordChange, ProfileEvidenceInput,
                         ProjectInput)
from app.schemas import RecruiterNoteInput
from app.security import audit, create_token, current_user, hash_password, roles, verify_password
from app.services import _get_or_create, applicant_payload, evaluate_with_prolog

router = APIRouter()
HR = Depends(roles("administrator", "recruiter"))
ADMIN = Depends(roles("administrator"))
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", "/workspace/storage/uploads"))
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
APPLICATION_STATUSES = {
    "submitted", "under_review", "evaluation_completed", "interview_scheduled", "interview_completed",
    "shortlisted", "offer_made", "hired", "not_selected", "withdrawn",
}


def _user_dict(user: User):
    return {"id": user.id, "full_name": user.full_name, "email": user.email, "role": user.role}


def _applicant_for_user(db: Session, user: User) -> Applicant:
    applicant = db.scalar(select(Applicant).where(Applicant.user_id == user.id))
    if applicant is None:
        raise HTTPException(status_code=404, detail="Applicant profile not found")
    return applicant


def _application_dict(db: Session, application: Application):
    applicant = db.get(Applicant, application.applicant_id)
    vacancy = db.get(Vacancy, application.vacancy_id)
    return {
        "id": application.id, "applicant_id": application.applicant_id,
        "applicant_name": applicant.full_name if applicant else "Unknown applicant",
        "vacancy_id": application.vacancy_id, "vacancy_title": vacancy.title if vacancy else "Archived vacancy",
        "status": application.status, "cover_note": application.cover_note,
        "submitted_at": application.submitted_at.isoformat(), "updated_at": application.updated_at.isoformat(),
    }


def profile_for_hr(applicant_id: int, db: Session):
    applicant = db.get(Applicant, applicant_id)
    if applicant is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    return {
        "id": applicant.id, "full_name": applicant.full_name, "email": applicant.email,
        "phone": applicant.phone, "location": applicant.location, "summary": applicant.summary,
        "education_level": applicant.education_level, "field_of_study": applicant.field_of_study,
        "experience_years": applicant.experience_years, "profile_verified": applicant.profile_verified,
        "skills": [{"name": x.skill.name, "verified": x.verified} for x in applicant.skill_links],
        "certifications": [{"name": x.certification.name, "verified": x.verified} for x in applicant.certification_links],
        "education": [{"id": x.id, "institution": x.institution, "qualification": x.qualification, "field_of_study": x.field_of_study, "start_year": x.start_year, "end_year": x.end_year, "verified": x.verified} for x in applicant.educations],
        "experience": [{"id": x.id, "employer": x.employer, "job_title": x.job_title, "description": x.description, "start_date": x.start_date.isoformat() if x.start_date else None, "end_date": x.end_date.isoformat() if x.end_date else None, "relevant": x.relevant, "verified": x.verified} for x in applicant.experiences],
        "projects": [{"id": x.id, "title": x.title, "description": x.description, "url": x.url, "technologies": x.technologies, "verified": x.verified} for x in applicant.projects],
    }


@router.post("/api/auth/register", status_code=201)
def register(data: RegisterInput, db: Session = Depends(get_db)):
    email = str(data.email).lower()
    if db.scalar(select(User.id).where(User.email == email)) or db.scalar(select(Applicant.id).where(Applicant.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(email=email, password_hash=hash_password(data.password), full_name=data.full_name.strip(), role="applicant")
    db.add(user)
    db.flush()
    applicant = Applicant(full_name=user.full_name, email=email, user_id=user.id)
    db.add(applicant)
    db.flush()
    audit(db, user.id, "account.registered", "user", user.id)
    db.commit()
    return {"access_token": create_token(user), "token_type": "bearer", "user": _user_dict(user)}


@router.post("/api/auth/login")
def login(data: LoginInput, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    if user is None or not user.is_active or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    return {"access_token": create_token(user), "token_type": "bearer", "user": _user_dict(user)}


@router.get("/api/auth/me")
def me(user: User = Depends(current_user)):
    return _user_dict(user)


@router.post("/api/auth/change-password")
def change_password(data: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    audit(db, user.id, "account.password_changed", "user", user.id)
    db.commit()
    return {"status": "password_changed"}


@router.post("/api/admin/users", status_code=201)
def create_staff(data: StaffCreate, user: User = ADMIN, db: Session = Depends(get_db)):
    email = str(data.email).lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="A user with this email already exists")
    staff = User(email=email, password_hash=hash_password(data.password), full_name=data.full_name.strip(), role=data.role)
    db.add(staff)
    db.flush()
    audit(db, user.id, "user.created", "user", staff.id, {"role": staff.role})
    db.commit()
    return _user_dict(staff)


@router.get("/api/profile")
def profile(user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    return profile_for_hr(applicant.id, db)


@router.put("/api/profile")
def update_profile(data: ProfileUpdate, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    email = str(data.email).lower()
    other = db.scalar(select(Applicant.id).where(Applicant.email == email, Applicant.id != applicant.id))
    other_user = db.scalar(select(User.id).where(User.email == email, User.id != user.id))
    if other or other_user:
        raise HTTPException(status_code=409, detail="This email is already in use")
    for key, value in data.model_dump().items():
        if key == "email":
            value = email
            user.email = email
        setattr(applicant, key, value)
    user.full_name = data.full_name
    audit(db, user.id, "applicant.profile.updated", "applicant", applicant.id)
    db.commit()
    return profile(user, db)


@router.post("/api/profile/education", status_code=201)
def add_education(data: EducationInput, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    item = ApplicantEducation(applicant_id=applicant.id, **data.model_dump())
    db.add(item); db.flush()
    audit(db, user.id, "education.added", "education", item.id)
    db.commit(); db.refresh(item)
    return {"id": item.id, **data.model_dump(), "verified": item.verified}


@router.patch("/api/profile/evidence")
def set_my_evidence(data: ProfileEvidenceInput, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    from app.models import ApplicantCertification, ApplicantSkill, Certification, Skill
    from app.services import _get_or_create
    person = _applicant_for_user(db, user)
    person.skill_links.clear(); person.certification_links.clear()
    db.flush()
    for item in {x.strip().casefold(): x.strip() for x in data.skills if x.strip()}.values():
        person.skill_links.append(ApplicantSkill(skill=_get_or_create(db, Skill, item), verified=False))
    for item in {x.strip().casefold(): x.strip() for x in data.certifications if x.strip()}.values():
        person.certification_links.append(ApplicantCertification(certification=_get_or_create(db, Certification, item), verified=False))
    audit(db, user.id, "applicant.evidence.updated", "applicant", person.id)
    db.commit()
    return {"applicant_id": person.id, "skill_count": len(person.skill_links), "certification_count": len(person.certification_links), "verified": False}


@router.delete("/api/profile/education/{education_id}", status_code=204)
def delete_education(education_id: int, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    item = db.get(ApplicantEducation, education_id)
    if item is None or item.applicant_id != applicant.id:
        raise HTTPException(status_code=404, detail="Education record not found")
    db.delete(item); db.commit()


@router.post("/api/profile/experience", status_code=201)
def add_experience(data: ExperienceInput, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    item = ApplicantExperience(applicant_id=applicant.id, **data.model_dump())
    db.add(item); db.flush()
    audit(db, user.id, "experience.added", "experience", item.id)
    db.commit(); db.refresh(item)
    return {"id": item.id, **data.model_dump(), "verified": item.verified}


@router.delete("/api/profile/experience/{experience_id}", status_code=204)
def delete_experience(experience_id: int, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    item = db.get(ApplicantExperience, experience_id)
    if item is None or item.applicant_id != applicant.id:
        raise HTTPException(status_code=404, detail="Experience record not found")
    db.delete(item); db.commit()


@router.post("/api/profile/projects", status_code=201)
def add_project(data: ProjectInput, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    item = ApplicantProject(applicant_id=applicant.id, **data.model_dump())
    db.add(item); db.flush()
    audit(db, user.id, "project.added", "project", item.id)
    db.commit(); db.refresh(item)
    return {"id": item.id, **data.model_dump(), "verified": item.verified}


@router.delete("/api/profile/projects/{project_id}", status_code=204)
def delete_project(project_id: int, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    item = db.get(ApplicantProject, project_id)
    if item is None or item.applicant_id != applicant.id:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(item); db.commit()


@router.delete("/api/profile", status_code=204)
def delete_account(user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    for document in db.scalars(select(SupportingDocument).where(SupportingDocument.applicant_id == applicant.id)):
        try:
            (UPLOAD_DIR / document.stored_name).unlink(missing_ok=True)
        except OSError:
            pass
    db.delete(user)
    db.delete(applicant)
    db.commit()


@router.post("/api/public/applications", status_code=201)
async def submit_guest_application(
    payload: str = Form(...),
    cv: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    try:
        data = GuestApplicationInput.model_validate_json(payload)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors()) from exc

    vacancy = db.get(Vacancy, data.vacancy_id)
    if vacancy is None or vacancy.status != "active":
        raise HTTPException(status_code=404, detail="Active vacancy not found")
    if vacancy.application_deadline and vacancy.application_deadline < datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="The application deadline has passed")

    normalized_email = str(data.email).lower()
    applicant = db.scalar(select(Applicant).where(Applicant.email == normalized_email))
    if applicant is not None:
        if applicant.user_id is not None:
            raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in to apply.")
        if db.scalar(select(Application.id).where(Application.applicant_id == applicant.id, Application.vacancy_id == vacancy.id)):
            raise HTTPException(status_code=409, detail="You have already applied for this vacancy")
        applicant.full_name = data.full_name
        applicant.phone = data.phone
        applicant.location = data.location
        applicant.summary = data.summary
        applicant.education_level = data.education_level
        applicant.field_of_study = data.field_of_study
        applicant.experience_years = data.experience_years
        applicant.profile_verified = False
        applicant.archived = False
    else:
        applicant = Applicant(
            full_name=data.full_name,
            email=normalized_email,
            phone=data.phone,
            location=data.location,
            summary=data.summary,
            education_level=data.education_level,
            field_of_study=data.field_of_study,
            experience_years=data.experience_years,
            profile_verified=False,
            user_id=None,
        )
        db.add(applicant)
        db.flush()

    existing_skills = {link.skill.name.casefold() for link in applicant.skill_links}
    for raw_skill in data.skills:
        clean = raw_skill.strip()
        if clean and clean.casefold() not in existing_skills:
            existing_skills.add(clean.casefold())
            applicant.skill_links.append(ApplicantSkill(skill=_get_or_create(db, Skill, clean), verified=False))

    existing_certs = {link.certification.name.casefold() for link in applicant.certification_links}
    for raw_cert in data.certifications:
        clean = raw_cert.strip()
        if clean and clean.casefold() not in existing_certs:
            existing_certs.add(clean.casefold())
            applicant.certification_links.append(ApplicantCertification(certification=_get_or_create(db, Certification, clean), verified=False))

    for edu in data.educations:
        db.add(ApplicantEducation(applicant_id=applicant.id, **edu.model_dump(), verified=False))
    for exp in data.experiences:
        db.add(ApplicantExperience(applicant_id=applicant.id, **exp.model_dump(), verified=False))
    for proj in data.projects:
        db.add(ApplicantProject(applicant_id=applicant.id, **proj.model_dump(), verified=False))

    application = Application(applicant_id=applicant.id, vacancy_id=vacancy.id, cover_note=data.cover_note, status="submitted")
    db.add(application)
    db.flush()

    document = await _store_uploaded_document(applicant.id, cv, db, {".pdf", ".docx"})
    audit(db, None, "public_application.submitted", "application", application.id, {
        "applicant_id": applicant.id, "vacancy_id": vacancy.id, "document_id": document.id, "guest": True,
    })
    db.commit()
    db.refresh(application)
    return {
        "reference_code": f"PW-{vacancy.id}-{application.id:05d}",
        "application_id": application.id,
        "applicant_id": applicant.id,
        "vacancy_id": vacancy.id,
        "vacancy_title": vacancy.title,
        "status": application.status,
        "submitted_at": application.submitted_at.isoformat(),
        "document": {"id": document.id, "filename": document.original_name, "size_bytes": document.size_bytes},
    }


@router.post("/api/applications", status_code=201)
def apply(data: ApplicationCreate, user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    vacancy = db.get(Vacancy, data.vacancy_id)
    if vacancy is None or vacancy.status != "active":
        raise HTTPException(status_code=404, detail="Active vacancy not found")
    if vacancy.application_deadline and vacancy.application_deadline < datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="The application deadline has passed")
    if db.scalar(select(Application.id).where(Application.applicant_id == applicant.id, Application.vacancy_id == vacancy.id)):
        raise HTTPException(status_code=409, detail="You have already applied for this vacancy")
    application = Application(applicant_id=applicant.id, vacancy_id=vacancy.id, cover_note=data.cover_note, status="submitted")
    db.add(application); db.flush()
    audit(db, user.id, "application.submitted", "application", application.id)
    db.commit(); db.refresh(application)
    return _application_dict(db, application)


@router.get("/api/applications/mine")
def my_applications(user: User = Depends(roles("applicant")), db: Session = Depends(get_db)):
    applicant = _applicant_for_user(db, user)
    rows = db.scalars(select(Application).where(Application.applicant_id == applicant.id).order_by(Application.submitted_at.desc())).all()
    return [_application_dict(db, item) for item in rows]


@router.get("/api/applications")
def list_applications(vacancy_id: int | None = None, status: str | None = None, user: User = HR, db: Session = Depends(get_db)):
    query = select(Application)
    if vacancy_id is not None:
        query = query.where(Application.vacancy_id == vacancy_id)
    if status is not None:
        if status not in APPLICATION_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown application status")
        query = query.where(Application.status == status)
    rows = db.scalars(query.order_by(Application.submitted_at.desc())).all()
    return [_application_dict(db, row) for row in rows]


@router.patch("/api/applications/{application_id}/status")
def update_application_status(application_id: int, data: ApplicationStatusUpdate, user: User = HR, db: Session = Depends(get_db)):
    item = db.get(Application, application_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Application not found")
    item.status = data.status
    audit(db, user.id, "application.status_changed", "application", item.id, {"status": data.status})
    db.commit(); db.refresh(item)
    return _application_dict(db, item)


@router.post("/api/applications/{application_id}/decision", status_code=201)
def decide(application_id: int, data: DecisionInput, user: User = HR, db: Session = Depends(get_db)):
    item = db.get(Application, application_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Application not found")
    decision = RecruitmentDecision(application_id=item.id, actor_id=user.id, decision=data.decision, reason=data.reason)
    item.status = data.decision
    db.add(decision)
    audit(db, user.id, "recruitment.decision_recorded", "application", item.id, {"decision": data.decision, "reason": data.reason})
    db.commit(); db.refresh(decision)
    return {"id": decision.id, "application_id": item.id, "decision": decision.decision, "reason": decision.reason, "actor": user.full_name, "created_at": decision.created_at.isoformat()}


@router.get("/api/applications/{application_id}/decisions")
def decision_history(application_id: int, user: User = HR, db: Session = Depends(get_db)):
    if db.get(Application, application_id) is None:
        raise HTTPException(status_code=404, detail="Application not found")
    rows = db.scalars(select(RecruitmentDecision).where(RecruitmentDecision.application_id == application_id).order_by(RecruitmentDecision.created_at.desc())).all()
    return [{"id": x.id, "decision": x.decision, "reason": x.reason, "actor": db.get(User, x.actor_id).full_name if db.get(User, x.actor_id) else "Former user", "created_at": x.created_at.isoformat()} for x in rows]


@router.get("/api/applications/{application_id}/notes")
def recruiter_notes(application_id: int, user: User = HR, db: Session = Depends(get_db)):
    if db.get(Application, application_id) is None:
        raise HTTPException(status_code=404, detail="Application not found")
    rows = db.scalars(select(RecruiterNote).where(RecruiterNote.application_id == application_id).order_by(RecruiterNote.created_at.desc())).all()
    return [{"id": x.id, "body": x.body, "author": db.get(User, x.actor_id).full_name if db.get(User, x.actor_id) else "Former user", "created_at": x.created_at.isoformat()} for x in rows]


@router.post("/api/applications/{application_id}/notes", status_code=201)
def add_recruiter_note(application_id: int, data: RecruiterNoteInput, user: User = HR, db: Session = Depends(get_db)):
    if db.get(Application, application_id) is None:
        raise HTTPException(status_code=404, detail="Application not found")
    note = RecruiterNote(application_id=application_id, actor_id=user.id, body=data.body.strip())
    db.add(note); db.flush()
    audit(db, user.id, "recruiter.note_added", "application", application_id, {"note_id": note.id})
    db.commit(); db.refresh(note)
    return {"id": note.id, "body": note.body, "author": user.full_name, "created_at": note.created_at.isoformat()}


@router.post("/api/applications/{application_id}/interviews", status_code=201)
def schedule_interview(application_id: int, data: InterviewInput, user: User = HR, db: Session = Depends(get_db)):
    item = db.get(Application, application_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Application not found")
    interview = InterviewRecord(application_id=item.id, interviewer_id=user.id, scheduled_at=data.scheduled_at, notes=data.notes)
    item.status = "interview_scheduled"
    db.add(interview); audit(db, user.id, "interview.scheduled", "application", item.id)
    db.commit(); db.refresh(interview)
    return {"id": interview.id, "application_id": item.id, "scheduled_at": interview.scheduled_at.isoformat(), "interviewer": user.full_name, "notes": interview.notes}


@router.get("/api/applications/{application_id}/interviews")
def interviews(application_id: int, user: User = HR, db: Session = Depends(get_db)):
    if db.get(Application, application_id) is None:
        raise HTTPException(status_code=404, detail="Application not found")
    rows = db.scalars(select(InterviewRecord).where(InterviewRecord.application_id == application_id).order_by(InterviewRecord.scheduled_at)).all()
    return [{"id": x.id, "application_id": x.application_id, "scheduled_at": x.scheduled_at.isoformat(), "interviewer_id": x.interviewer_id, "notes": x.notes, "outcome": x.outcome} for x in rows]


@router.get("/api/vacancies/{vacancy_id}/ranking")
def ranking(vacancy_id: int, user: User = HR, db: Session = Depends(get_db)):
    vacancy = db.get(Vacancy, vacancy_id)
    if vacancy is None:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    applications = db.scalars(select(Application).where(Application.vacancy_id == vacancy_id)).all()
    applicant_ids = {a.applicant_id for a in applications}
    people = db.scalars(select(Applicant).where(Applicant.id.in_(applicant_ids), Applicant.archived.is_(False))).all() if applicant_ids else []
    results = []
    for person in people:
        result = evaluate_with_prolog(person, vacancy)
        results.append({
            "applicant_id": person.id,
            "applicant_name": person.full_name,
            "score": result["overall_score"],
            "criterion_scores": result.get("criterion_scores", {}),
            "configured_weights": result.get("configured_weights", {}),
            "requirement_details": result.get("requirement_details", []),
            "rule_trace": result.get("rule_trace", []),
            "mandatory_requirements_status": result["mandatory_requirements_status"],
            "explanation": result["explanation"],
            "application_status": next(a.status for a in applications if a.applicant_id == person.id),
        })
    results.sort(key=lambda r: (-r["score"], r["applicant_id"]))
    for rank, item in enumerate(results, 1):
        item["rank"] = rank
    return {"vacancy_id": vacancy_id, "vacancy_title": vacancy.title, "ranking": results, "tie_break": "equal scores are ordered by ascending applicant ID"}


@router.post("/api/vacancies/{vacancy_id}/compare")
def compare(vacancy_id: int, applicant_ids: list[int], user: User = HR, db: Session = Depends(get_db)):
    if len(applicant_ids) < 2 or len(applicant_ids) > 10:
        raise HTTPException(status_code=422, detail="Provide between 2 and 10 applicant IDs")
    vacancy = db.get(Vacancy, vacancy_id)
    if vacancy is None:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    output = []
    for applicant_id in dict.fromkeys(applicant_ids):
        person = db.get(Applicant, applicant_id)
        if person is None:
            raise HTTPException(status_code=404, detail=f"Applicant {applicant_id} not found")
        output.append({"applicant_id": person.id, "applicant_name": person.full_name, **evaluate_with_prolog(person, vacancy)})
    return {"vacancy_id": vacancy_id, "vacancy_title": vacancy.title, "candidates": output}


@router.get("/api/dashboard/statistics")
def statistics(user: User = HR, db: Session = Depends(get_db)):
    return {
        "total_applicants": db.scalar(select(func.count(Applicant.id)).where(Applicant.archived.is_(False))) or 0,
        "active_vacancies": db.scalar(select(func.count(Vacancy.id)).where(Vacancy.status == "active")) or 0,
        "total_applications": db.scalar(select(func.count(Application.id))) or 0,
        "evaluated_applicants": db.scalar(select(func.count(func.distinct(Evaluation.applicant_id)))) or 0,
        "pending_applications": db.scalar(select(func.count(Application.id)).where(Application.status.in_(["submitted", "under_review"]))) or 0,
        "status_distribution": {status: db.scalar(select(func.count(Application.id)).where(Application.status == status)) or 0 for status in sorted(APPLICATION_STATUSES)},
    }


@router.get("/api/reports/applicants/{applicant_id}")
def applicant_report(applicant_id: int, format: str = "pdf", user: User = HR, db: Session = Depends(get_db)):
    if format not in {"pdf", "csv"}:
        raise HTTPException(status_code=422, detail="Format must be pdf or csv")
    person = db.get(Applicant, applicant_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    evaluations = db.scalars(select(Evaluation).where(Evaluation.applicant_id == applicant_id).order_by(Evaluation.created_at.desc())).all()
    rows = [{"applicant_id": person.id, "applicant": person.full_name, "vacancy_id": item.vacancy_id, "vacancy": (db.get(Vacancy, item.vacancy_id).title if db.get(Vacancy, item.vacancy_id) else "Archived"), "score": item.result.get("overall_score"), "mandatory_status": item.result.get("mandatory_requirements_status"), "explanation": item.result.get("explanation"), "evaluated_at": item.created_at.isoformat()} for item in evaluations]
    return _report_response(rows, f"applicant_{applicant_id}", format)


@router.get("/api/reports/vacancies/{vacancy_id}")
def vacancy_report(vacancy_id: int, format: str = "pdf", user: User = HR, db: Session = Depends(get_db)):
    if format not in {"pdf", "csv"}:
        raise HTTPException(status_code=422, detail="Format must be pdf or csv")
    vacancy = db.get(Vacancy, vacancy_id)
    if vacancy is None:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    ranking_result = ranking(vacancy_id, user, db)["ranking"]
    rows = []
    for item in ranking_result:
        application = db.scalar(select(Application).where(Application.vacancy_id == vacancy_id, Application.applicant_id == item["applicant_id"]))
        decision = db.scalar(select(RecruitmentDecision).where(RecruitmentDecision.application_id == application.id).order_by(RecruitmentDecision.created_at.desc()).limit(1)) if application else None
        details = item.get("requirement_details", [])
        criterion_scores = item.get("criterion_scores", {})
        rows.append({
            "rank": item["rank"],
            "applicant_id": item["applicant_id"],
            "applicant": item["applicant_name"],
            "vacancy_id": vacancy_id,
            "vacancy": vacancy.title,
            "score": item["score"],
            "criterion_scores": ", ".join(f"{k}: {v}" for k, v in criterion_scores.items()),
            "matched_requirements": ", ".join(f'{x.get("category")}: {x.get("value")}' for x in details if x.get("status") == "matched"),
            "missing_requirements": ", ".join(f'{x.get("category")}: {x.get("value")}' for x in details if x.get("status") == "missing"),
            "unverified_requirements": ", ".join(f'{x.get("category")}: {x.get("value")}' for x in details if x.get("status") == "unverified"),
            "mandatory_status": item["mandatory_requirements_status"],
            "application_status": item["application_status"],
            "final_decision": decision.decision if decision else "pending human review",
            "decision_reason": decision.reason if decision else "",
            "explanation": item["explanation"],
        })
    return _report_response(rows, f"vacancy_{vacancy_id}", format)


def _csv_safe(value):
    text = str(value) if value is not None else ""
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return value


def _report_response(rows: list[dict], name: str, format: str):
    headers = list(rows[0].keys()) if rows else ["message"]
    if format == "csv":
        stream = io.StringIO()
        writer = csv.DictWriter(stream, fieldnames=headers)
        writer.writeheader()
        if rows:
            writer.writerows({k: _csv_safe(v) for k, v in row.items()} for row in rows)
        return StreamingResponse(iter([stream.getvalue()]), media_type="text/csv", headers={"Content-Disposition": f"attachment; filename={name}.csv"})
    output = io.BytesIO()
    pdf = canvas.Canvas(output, pagesize=letter)
    width, height = letter
    y = height - 55
    pdf.setTitle("Human-reviewed recruitment evaluation")
    pdf.setFont("Helvetica-Bold", 15); pdf.drawString(45, y, "Recruitment evaluation report"); y -= 25
    pdf.setFont("Helvetica", 8); pdf.drawString(45, y, f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} · Human review required"); y -= 28
    for row in rows or [{"message": "No evaluations are available."}]:
        for key in headers:
            value = re.sub(r"\s+", " ", str(row.get(key, "")))
            text = f"{key.replace('_', ' ').title()}: {value}".encode("latin-1", "replace").decode("latin-1")
            while text:
                part, text = text[:105], text[105:]
                pdf.drawString(45, y, part); y -= 12
                if y < 50:
                    pdf.showPage(); y = height - 50; pdf.setFont("Helvetica", 8)
        y -= 8
        if y < 50:
            pdf.showPage(); y = height - 50; pdf.setFont("Helvetica", 8)
    pdf.save(); output.seek(0)
    return StreamingResponse(output, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={name}.pdf"})


async def _store_uploaded_document(applicant_id: int, file: UploadFile, db: Session, allowed_suffixes: set[str]) -> SupportingDocument:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in allowed_suffixes:
        accepted = ", ".join(s.lstrip(".").upper() for s in sorted(allowed_suffixes))
        raise HTTPException(status_code=415, detail=f"Only {accepted} files are accepted")
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 5 MB limit")
    if suffix == ".pdf" and not data.startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="File content does not match the PDF extension")
    if suffix == ".docx" and not data.startswith(b"PK\x03\x04"):
        raise HTTPException(status_code=415, detail="File content does not match the DOCX extension")
    if suffix == ".txt" and b"\x00" in data:
        raise HTTPException(status_code=415, detail="Text file contains binary data")
    stored_name = f"{uuid.uuid4().hex}{suffix}"
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOAD_DIR / stored_name).write_bytes(data)
    safe_name = "".join(ch for ch in Path(file.filename or "document").name if ch.isprintable())[:255]
    document = SupportingDocument(
        applicant_id=applicant_id,
        original_name=safe_name or "document",
        stored_name=stored_name,
        content_type=file.content_type or "application/octet-stream",
        size_bytes=len(data),
    )
    db.add(document)
    db.flush()
    return document


@router.post("/api/applicants/{applicant_id}/documents", status_code=201)
async def upload_document(applicant_id: int, file: UploadFile = File(...), user: User = Depends(current_user), db: Session = Depends(get_db)):
    own = db.scalar(select(Applicant).where(Applicant.user_id == user.id))
    if user.role == "applicant" and (own is None or own.id != applicant_id):
        raise HTTPException(status_code=403, detail="You can only upload to your own profile")
    if user.role not in {"applicant", "administrator", "recruiter"}:
        raise HTTPException(status_code=403, detail="Role cannot upload documents")
    person = db.get(Applicant, applicant_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    document = await _store_uploaded_document(person.id, file, db, {".pdf", ".docx", ".txt"})
    audit(db, user.id, "document.uploaded", "document", document.id, {"applicant_id": person.id, "size_bytes": document.size_bytes})
    db.commit(); db.refresh(document)
    return {"id": document.id, "filename": document.original_name, "size_bytes": document.size_bytes, "uploaded_at": document.uploaded_at.isoformat()}


@router.get("/api/applicants/{applicant_id}/documents")
def list_documents(applicant_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    own = db.scalar(select(Applicant).where(Applicant.user_id == user.id))
    if user.role == "applicant" and (own is None or own.id != applicant_id):
        raise HTTPException(status_code=403, detail="You can only view your own documents")
    if user.role not in {"applicant", "administrator", "recruiter"}:
        raise HTTPException(status_code=403, detail="Role cannot view documents")
    rows = db.scalars(select(SupportingDocument).where(SupportingDocument.applicant_id == applicant_id)).all()
    return [{"id": x.id, "filename": x.original_name, "size_bytes": x.size_bytes, "uploaded_at": x.uploaded_at.isoformat()} for x in rows]


@router.get("/api/documents/{document_id}/download")
def download_document(document_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    document = db.get(SupportingDocument, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    own = db.scalar(select(Applicant).where(Applicant.user_id == user.id))
    if user.role == "applicant" and (own is None or own.id != document.applicant_id):
        raise HTTPException(status_code=403, detail="You can only download your own documents")
    if user.role not in {"applicant", "administrator", "recruiter"}:
        raise HTTPException(status_code=403, detail="Role cannot access documents")
    path = UPLOAD_DIR / document.stored_name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored document is unavailable")
    return FileResponse(path, media_type=document.content_type, filename=document.original_name)


@router.get("/api/admin/audit-logs")
def audit_logs(limit: int = 100, user: User = ADMIN, db: Session = Depends(get_db)):
    if limit < 1 or limit > 500:
        raise HTTPException(status_code=422, detail="Limit must be between 1 and 500")
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return [{"id": x.id, "actor_id": x.actor_id, "action": x.action, "entity_type": x.entity_type, "entity_id": x.entity_id, "details": x.details, "created_at": x.created_at.isoformat()} for x in rows]


@router.get("/api/admin/users")
def list_users(user: User = ADMIN, db: Session = Depends(get_db)):
    rows = db.scalars(select(User).order_by(User.created_at.desc())).all()
    return [{**_user_dict(item), "is_active": item.is_active, "created_at": item.created_at.isoformat()} for item in rows]


@router.patch("/api/admin/users/{user_id}/active")
def set_user_active(user_id: int, is_active: bool, user: User = ADMIN, db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == user.id and not is_active:
        raise HTTPException(status_code=409, detail="You cannot deactivate your own account")
    target.is_active = is_active
    audit(db, user.id, "user.activation_changed", "user", target.id, {"is_active": is_active})
    db.commit()
    return {**_user_dict(target), "is_active": target.is_active}


@router.put("/api/applicants/{applicant_id}")
def update_applicant(applicant_id: int, data: ProfileUpdate, user: User = HR, db: Session = Depends(get_db)):
    person = db.get(Applicant, applicant_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    email = str(data.email).lower()
    other_applicant = db.scalar(select(Applicant.id).where(Applicant.email == email, Applicant.id != person.id))
    other_user = db.scalar(select(User.id).where(User.email == email, User.id != person.user_id)) if person.user_id else db.scalar(select(User.id).where(User.email == email))
    if other_applicant or other_user:
        raise HTTPException(status_code=409, detail="This email is already in use")
    for key, value in data.model_dump().items():
        if key == "email":
            value = email
        setattr(person, key, value)
    linked_user = db.get(User, person.user_id) if person.user_id else None
    if linked_user:
        linked_user.email = person.email
        linked_user.full_name = person.full_name
    audit(db, user.id, "applicant.profile.updated_by_hr", "applicant", person.id)
    db.commit()
    return {"id": person.id, "full_name": person.full_name, "email": person.email, "profile_verified": person.profile_verified}


@router.patch("/api/applicants/{applicant_id}/evidence")
def update_evidence(applicant_id: int, data: EvidenceSetInput, user: User = HR, db: Session = Depends(get_db)):
    from app.models import ApplicantCertification, ApplicantSkill, Certification, Skill
    from app.services import _get_or_create
    person = db.get(Applicant, applicant_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    person.skill_links.clear()
    person.certification_links.clear()
    db.flush()
    for name, item in {x.name.strip().casefold(): x for x in data.skills}.items():
        person.skill_links.append(ApplicantSkill(skill=_get_or_create(db, Skill, item.name), verified=item.verified))
    for name, item in {x.name.strip().casefold(): x for x in data.certifications}.items():
        person.certification_links.append(ApplicantCertification(certification=_get_or_create(db, Certification, item.name), verified=item.verified))
    audit(db, user.id, "applicant.evidence.updated", "applicant", person.id)
    db.commit()
    return {"applicant_id": person.id, "skills": len(person.skill_links), "certifications": len(person.certification_links)}


@router.patch("/api/applicants/{applicant_id}/archive")
def archive_applicant(applicant_id: int, archived: bool = True, user: User = ADMIN, db: Session = Depends(get_db)):
    person = db.get(Applicant, applicant_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    person.archived = archived
    audit(db, user.id, "applicant.archive_changed", "applicant", person.id, {"archived": archived})
    db.commit()
    return {"applicant_id": person.id, "archived": person.archived}


@router.patch("/api/applicants/{applicant_id}/verify")
def verify_applicant(applicant_id: int, verified: bool, user: User = HR, db: Session = Depends(get_db)):
    person = db.get(Applicant, applicant_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Applicant not found")
    person.profile_verified = verified
    audit(db, user.id, "applicant.verification_changed", "applicant", applicant_id, {"verified": verified})
    db.commit()
    return {"applicant_id": applicant_id, "profile_verified": verified}


@router.patch("/api/applicants/{applicant_id}/education/{education_id}/verify")
def verify_education(applicant_id: int, education_id: int, verified: bool, user: User = HR, db: Session = Depends(get_db)):
    item = db.get(ApplicantEducation, education_id)
    if item is None or item.applicant_id != applicant_id:
        raise HTTPException(status_code=404, detail="Education record not found")
    item.verified = verified
    audit(db, user.id, "education.verification_changed", "education", item.id, {"verified": verified})
    db.commit()
    return {"id": item.id, "verified": item.verified}


@router.patch("/api/applicants/{applicant_id}/experience/{experience_id}/verify")
def verify_experience(applicant_id: int, experience_id: int, verified: bool, user: User = HR, db: Session = Depends(get_db)):
    item = db.get(ApplicantExperience, experience_id)
    if item is None or item.applicant_id != applicant_id:
        raise HTTPException(status_code=404, detail="Experience record not found")
    item.verified = verified
    audit(db, user.id, "experience.verification_changed", "experience", item.id, {"verified": verified})
    db.commit()
    return {"id": item.id, "verified": item.verified}


@router.patch("/api/applicants/{applicant_id}/projects/{project_id}/verify")
def verify_project(applicant_id: int, project_id: int, verified: bool, user: User = HR, db: Session = Depends(get_db)):
    item = db.get(ApplicantProject, project_id)
    if item is None or item.applicant_id != applicant_id:
        raise HTTPException(status_code=404, detail="Project not found")
    item.verified = verified
    audit(db, user.id, "project.verification_changed", "project", item.id, {"verified": verified})
    db.commit()
    return {"id": item.id, "verified": item.verified}


@router.put("/api/vacancies/{vacancy_id}")
def update_vacancy(vacancy_id: int, data: VacancyUpdate, user: User = ADMIN, db: Session = Depends(get_db)):
    vacancy = db.get(Vacancy, vacancy_id)
    if vacancy is None:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    for key, value in data.model_dump(exclude={"requirements"}).items():
        setattr(vacancy, key, value)
    vacancy.requirements.clear()
    db.flush()
    from app.models import RecruitmentRequirement
    vacancy.requirements.extend(RecruitmentRequirement(**x.model_dump()) for x in data.requirements)
    audit(db, user.id, "vacancy.updated", "vacancy", vacancy.id)
    db.commit(); db.refresh(vacancy)
    return {"id": vacancy.id, "title": vacancy.title, "status": vacancy.status}


@router.get("/api/admin/vacancies")
def list_all_vacancies(user: User = HR, db: Session = Depends(get_db)):
    rows = db.scalars(select(Vacancy).order_by(Vacancy.id)).all()
    return [{"id": v.id, "title": v.title, "status": v.status, "department": v.department,
             "employment_type": v.employment_type, "application_deadline": v.application_deadline.isoformat() if v.application_deadline else None,
             "requirements": [{"category": r.category, "value": r.value, "mandatory": r.mandatory, "verified_only": r.verified_only} for r in v.requirements]} for v in rows]


@router.patch("/api/admin/vacancies/{vacancy_id}/status")
def set_vacancy_status(vacancy_id: int, status: str, user: User = ADMIN, db: Session = Depends(get_db)):
    if status not in {"draft", "active", "closed", "archived"}:
        raise HTTPException(status_code=422, detail="Unknown vacancy status")
    vacancy = db.get(Vacancy, vacancy_id)
    if vacancy is None:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    vacancy.status = status
    audit(db, user.id, "vacancy.status_changed", "vacancy", vacancy.id, {"status": status})
    db.commit()
    return {"id": vacancy.id, "title": vacancy.title, "status": vacancy.status}


@router.patch("/api/applications/{application_id}/interviews/{interview_id}")
def update_interview(application_id: int, interview_id: int, outcome: str, notes: str | None = None, user: User = HR, db: Session = Depends(get_db)):
    interview = db.get(InterviewRecord, interview_id)
    if interview is None or interview.application_id != application_id:
        raise HTTPException(status_code=404, detail="Interview record not found")
    if outcome not in {"completed", "rescheduled", "cancelled"}:
        raise HTTPException(status_code=422, detail="Outcome must be completed, rescheduled, or cancelled")
    interview.outcome = outcome
    if notes is not None:
        interview.notes = notes[:4000]
    application = db.get(Application, application_id)
    if outcome == "completed" and application:
        application.status = "interview_completed"
    audit(db, user.id, "interview.updated", "application", application_id, {"outcome": outcome})
    db.commit()
    return {"id": interview.id, "outcome": interview.outcome, "notes": interview.notes}
