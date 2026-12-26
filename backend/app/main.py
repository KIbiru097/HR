import os

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Applicant, Evaluation, Vacancy
from app.schemas import ApplicantCreate, ApplicantView, EvaluationView, VacancyCreate, VacancyView
from app.services import create_applicant, create_vacancy, evaluate_and_store
from app.security import audit, roles
from app.workflow import router as workflow_router
from app.dataset_catalog import occupations as dataset_occupations, skills_for as dataset_skills

app = FastAPI(title="Intelligent HR Recruitment System", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.environ.get("CORS_ORIGINS", "http://localhost:3000,http://localhost:3002").split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)
app.include_router(workflow_router)

HR = Depends(roles("administrator", "recruiter"))


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/datasets/onet/occupations")
def onet_occupations():
    return {"dataset": "O*NET 31.1", "occupations": dataset_occupations()}


@app.get("/api/datasets/onet/occupations/{code}/skills")
def onet_occupation_skills(code: str, category: str | None = None, q: str | None = None):
    matches = dataset_skills(code)
    if not matches:
        raise HTTPException(status_code=404, detail="O*NET occupation not found in this catalog")
    if category in {"software", "essential"}:
        matches = [row for row in matches if row["category"] == category]
    if q:
        term = q.strip().casefold()
        matches = [row for row in matches if term in row["skill"].casefold()]
    return {"dataset": "O*NET 31.1", "occupation": matches[0]["onet_occupation"], "skills": matches}


@app.post("/api/applicants", response_model=ApplicantView, status_code=201)
def add_applicant(data: ApplicantCreate, user=HR, db: Session = Depends(get_db)):
    if db.scalar(select(Applicant.id).where(Applicant.email == str(data.email).lower())):
        raise HTTPException(status_code=409, detail="An applicant with this email already exists")
    applicant = create_applicant(db, data)
    audit(db, user.id, "applicant.created", "applicant", applicant.id)
    db.commit()
    return {
        "id": applicant.id, "full_name": applicant.full_name, "email": applicant.email,
        "education_level": applicant.education_level, "field_of_study": applicant.field_of_study,
        "experience_years": applicant.experience_years, "profile_verified": applicant.profile_verified,
        "skills": [link.skill.name for link in applicant.skill_links],
        "certifications": [link.certification.name for link in applicant.certification_links],
    }


@app.get("/api/applicants", response_model=list[ApplicantView])
def list_applicants(q: str | None = None, offset: int = 0, limit: int = 50, user=HR, db: Session = Depends(get_db)):
    if offset < 0 or limit < 1 or limit > 200:
        raise HTTPException(status_code=422, detail="offset must be nonnegative and limit must be between 1 and 200")
    query = select(Applicant).where(Applicant.archived.is_(False))
    if q:
        query = query.where(Applicant.full_name.ilike(f"%{q[:100]}%"))
    rows = db.scalars(query.order_by(Applicant.id).offset(offset).limit(limit)).all()
    return [{
        "id": a.id, "full_name": a.full_name, "email": a.email, "education_level": a.education_level,
        "field_of_study": a.field_of_study, "experience_years": a.experience_years,
        "profile_verified": a.profile_verified, "skills": [x.skill.name for x in a.skill_links],
        "certifications": [x.certification.name for x in a.certification_links],
    } for a in rows]


@app.get("/api/applicants/{applicant_id}", response_model=ApplicantView)
def get_applicant(applicant_id: int, user=HR, db: Session = Depends(get_db)):
    a = db.get(Applicant, applicant_id)
    if not a:
        raise HTTPException(status_code=404, detail="Applicant not found")
    return {
        "id": a.id, "full_name": a.full_name, "email": a.email, "education_level": a.education_level,
        "field_of_study": a.field_of_study, "experience_years": a.experience_years,
        "profile_verified": a.profile_verified, "skills": [x.skill.name for x in a.skill_links],
        "certifications": [x.certification.name for x in a.certification_links],
    }


@app.get("/api/applicants/{applicant_id}/details")
def get_applicant_details(applicant_id: int, user=HR, db: Session = Depends(get_db)):
    from app.workflow import profile_for_hr
    return profile_for_hr(applicant_id, db)


@app.post("/api/vacancies", response_model=VacancyView, status_code=201)
def add_vacancy(data: VacancyCreate, user=HR, db: Session = Depends(get_db)):
    vacancy = create_vacancy(db, data)
    audit(db, user.id, "vacancy.created", "vacancy", vacancy.id)
    db.commit()
    return vacancy


@app.get("/api/vacancies", response_model=list[VacancyView])
def list_vacancies(db: Session = Depends(get_db)):
    return db.scalars(select(Vacancy).where(Vacancy.status == "active").order_by(Vacancy.id)).all()


@app.get("/api/vacancies/{vacancy_id}", response_model=VacancyView)
def get_vacancy(vacancy_id: int, user=Depends(roles("administrator", "recruiter", "applicant")), db: Session = Depends(get_db)):
    vacancy = db.get(Vacancy, vacancy_id)
    if not vacancy:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    if vacancy.status != "active" and user.role == "applicant":
        raise HTTPException(status_code=404, detail="Vacancy not found")
    return vacancy


@app.post("/api/applicants/{applicant_id}/evaluate/{vacancy_id}", response_model=EvaluationView, status_code=201)
def evaluate(applicant_id: int, vacancy_id: int, user=HR, db: Session = Depends(get_db)):
    record = evaluate_and_store(db, applicant_id, vacancy_id)
    from app.models import Application
    from app.security import audit
    applications = db.scalars(select(Application).where(Application.applicant_id == applicant_id, Application.vacancy_id == vacancy_id)).all()
    for application in applications:
        if application.status in {"submitted", "under_review"}:
            application.status = "evaluation_completed"
    audit(db, user.id, "evaluation.completed", "evaluation", record.id, {"vacancy_id": vacancy_id})
    db.commit()
    return {"id": record.id, "applicant_id": record.applicant_id, "vacancy_id": record.vacancy_id,
            "result": record.result, "created_at": record.created_at.isoformat()}


@app.get("/api/evaluations/{evaluation_id}", response_model=EvaluationView)
def get_evaluation(evaluation_id: int, user=HR, db: Session = Depends(get_db)):
    record = db.get(Evaluation, evaluation_id)
    if not record:
        raise HTTPException(status_code=404, detail="Evaluation not found")
    return {"id": record.id, "applicant_id": record.applicant_id, "vacancy_id": record.vacancy_id,
            "result": record.result, "created_at": record.created_at.isoformat()}
