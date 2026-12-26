"""Create deterministic fictional demo records after running Alembic migrations."""
from app.database import SessionLocal
from app.models import Applicant, User
from app.schemas import ApplicantCreate, EvidenceInput, RequirementInput, VacancyCreate
from app.security import hash_password
from app.services import create_applicant, create_vacancy


SKILL_SETS = [
    ["Python", "SQL"], ["Python", "Docker"], ["SQL", "PostgreSQL"], ["Linux", "Networking"],
    ["Excel", "Data Analysis"], ["Python", "Machine Learning"], ["Java", "Git"], ["Networking", "Security"],
    ["Linux", "Bash"], ["SQL", "Excel"], ["JavaScript", "React"], ["Python", "FastAPI"],
    ["PostgreSQL", "Database Design"], ["Windows", "Help Desk"], ["Linux", "Docker"],
    ["Excel", "Statistics"], ["Python", "SQL"], ["Networking", "Cisco IOS"], ["Git", "Java"], ["Windows", "Security"],
]
NAMES = ["Alex Morgan", "Jamie Rivera", "Taylor Chen", "Jordan Patel", "Casey Brooks", "Riley Kim", "Avery Singh", "Morgan Diaz", "Quinn Reed", "Cameron Ali", "Drew Parker", "Skyler Nguyen", "Emerson James", "Rowan Clark", "Sage Williams", "Reese Ahmed", "Finley Moore", "Dakota Bell", "Kendall Ross", "Robin Young"]


def main():
    with SessionLocal() as db:
        if db.query(Applicant).count():
            demo_password = __import__("os").environ.get("DEMO_STAFF_PASSWORD", "LocalDemo-HR-ChangeMe2026!")
            for name, email, role in [
                ("Demo Administrator", "admin@example.com", "administrator"),
                ("Morgan Recruiter", "recruiter1@example.com", "recruiter"),
                ("Casey Recruiter", "recruiter2@example.com", "recruiter"),
            ]:
                if db.query(User).filter_by(email=email).first() is None:
                    db.add(User(full_name=name, email=email, role=role, password_hash=hash_password(demo_password)))
            db.commit()
            print("Demo data already exists; leaving the database unchanged.")
            return
        demo_password = __import__("os").environ.get("DEMO_STAFF_PASSWORD", "LocalDemo-HR-ChangeMe2026!")
        for name, email, role in [
            ("Demo Administrator", "admin@example.com", "administrator"),
            ("Morgan Recruiter", "recruiter1@example.com", "recruiter"),
            ("Casey Recruiter", "recruiter2@example.com", "recruiter"),
        ]:
            db.add(User(full_name=name, email=email, role=role, password_hash=hash_password(demo_password)))
        db.commit()
        for index, name in enumerate(NAMES):
            level = ["diploma", "bachelor", "master", "bachelor"][index % 4]
            field = ["Information Technology", "Computer Science", "Data Science", "Networking"][index % 4]
            create_applicant(db, ApplicantCreate(
                full_name=name, email=f"candidate{index + 1}@example.com", education_level=level,
                field_of_study=field, experience_years=float(index % 8), profile_verified=index % 3 != 0,
                skills=[EvidenceInput(name=skill, verified=(index + offset) % 2 == 0) for offset, skill in enumerate(SKILL_SETS[index])],
                certifications=[EvidenceInput(name="AWS Cloud Practitioner", verified=index % 2 == 0)] if index % 5 == 0 else [],
            ))

        jobs = [
            ("Software Engineer", "bachelor", "Computer Science", 2, ["Python", "Git"]),
            ("Database Administrator", "bachelor", "Information Technology", 2, ["SQL", "PostgreSQL"]),
            ("Network Administrator", "diploma", "Networking", 1, ["Networking", "Linux"]),
            ("Data Analyst", "bachelor", "Data Science", 1, ["SQL", "Excel"]),
            ("IT Support Specialist", "diploma", "Information Technology", 0, ["Windows", "Help Desk"]),
        ]
        for title, education, field, years, skills in jobs:
            create_vacancy(db, VacancyCreate(
                title=title, status="active", required_education=education, education_field=field,
                minimum_experience=years,
                requirements=[RequirementInput(category="skill", value=skill, mandatory=skill == skills[0]) for skill in skills],
            ))
    print("Created 20 fictional applicants, 5 vacancies, one admin, and two recruiters.")


if __name__ == "__main__":
    main()
