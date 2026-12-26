from typing import Literal

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


def _blank_to_none(value):
    if isinstance(value, str):
        stripped = value.strip()
        return stripped if stripped else None
    return value


def _strip_text(value):
    return value.strip() if isinstance(value, str) else value


Education = Literal["unknown", "diploma", "bachelor", "master", "phd"]
Category = Literal["skill", "certification"]


class EvidenceInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    verified: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, v):
        return _strip_text(v)


class ApplicantCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=160)
    email: EmailStr
    education_level: Education = "unknown"
    field_of_study: str | None = Field(default=None, max_length=160)
    experience_years: float = Field(default=0, ge=0, le=80)
    profile_verified: bool = False
    skills: list[EvidenceInput] = []
    certifications: list[EvidenceInput] = []

    @field_validator("field_of_study", mode="before")
    @classmethod
    def clean_optional_field(cls, v):
        return _blank_to_none(v)

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_full_name(cls, v):
        return _strip_text(v)


class ApplicantView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: str
    education_level: str
    field_of_study: str | None
    experience_years: float
    profile_verified: bool
    skills: list[str]
    certifications: list[str]


class RequirementInput(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    category: Category
    value: str = Field(min_length=1, max_length=120)
    mandatory: bool = True
    verified_only: bool = False
    weight: float = Field(default=1, ge=0, le=100)

    @field_validator("value", mode="before")
    @classmethod
    def clean_value(cls, v):
        return _strip_text(v)


class VacancyCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    status: Literal["draft", "active", "closed", "archived"] = "draft"
    description: str | None = Field(default=None, max_length=10000)
    department: str | None = Field(default=None, max_length=120)
    employment_type: Literal["full_time", "part_time", "contract", "internship", "temporary"] = "full_time"
    application_deadline: datetime | None = None
    required_education: Education | None = None
    education_field: str | None = Field(default=None, max_length=160)
    minimum_experience: float = Field(default=0, ge=0, le=80)
    education_weight: float = Field(default=25, ge=0, le=100)
    experience_weight: float = Field(default=25, ge=0, le=100)
    skills_weight: float = Field(default=40, ge=0, le=100)
    certifications_weight: float = Field(default=10, ge=0, le=100)
    requirements: list[RequirementInput] = []

    @field_validator("description", "department", "required_education", "education_field", mode="before")
    @classmethod
    def normalize_blank_strings(cls, v):
        return _blank_to_none(v)

    @field_validator("title", mode="before")
    @classmethod
    def clean_title(cls, v):
        return _strip_text(v)

    @model_validator(mode="after")
    def validate_weights(self):
        total = self.education_weight + self.experience_weight + self.skills_weight + self.certifications_weight
        if abs(total - 100) > 0.01:
            raise ValueError("Evaluation weights must total 100")
        unique = {}
        for requirement in self.requirements:
            key = (requirement.category, requirement.value.strip().casefold())
            unique.setdefault(key, requirement.model_copy(update={"value": requirement.value.strip()}))
        self.requirements = list(unique.values())
        return self


class VacancyUpdate(VacancyCreate):
    pass


class EvidenceSetInput(BaseModel):
    skills: list[EvidenceInput] = []
    certifications: list[EvidenceInput] = []


class ProfileEvidenceInput(BaseModel):
    skills: list[str] = []
    certifications: list[str] = []


class VacancyView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    status: str
    description: str | None = None
    department: str | None = None
    employment_type: str = "full_time"
    application_deadline: datetime | None = None
    required_education: str | None
    education_field: str | None
    minimum_experience: float
    education_weight: float
    experience_weight: float
    skills_weight: float
    certifications_weight: float
    requirements: list[RequirementInput]


class EvaluationView(BaseModel):
    id: int
    applicant_id: int
    vacancy_id: int
    result: dict
    created_at: str


class RegisterInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class StaffCreate(RegisterInput):
    role: Literal["administrator", "recruiter"]


class UserView(BaseModel):
    id: int
    full_name: str
    email: str
    role: str


class TokenView(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserView


class ApplicationCreate(BaseModel):
    vacancy_id: int
    cover_note: str | None = Field(default=None, max_length=5000)


class ApplicationStatusUpdate(BaseModel):
    status: Literal["under_review", "evaluation_completed", "interview_scheduled", "interview_completed", "shortlisted"]


class DecisionInput(BaseModel):
    decision: Literal["offer_made", "hired", "not_selected", "withdrawn"]
    reason: str = Field(min_length=5, max_length=4000)


class InterviewInput(BaseModel):
    scheduled_at: datetime
    notes: str | None = Field(default=None, max_length=4000)


class RecruiterNoteInput(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


class EducationInput(BaseModel):
    institution: str = Field(min_length=1, max_length=180)
    qualification: str = Field(min_length=1, max_length=100)
    field_of_study: str = Field(min_length=1, max_length=160)
    start_year: int | None = Field(default=None, ge=1950, le=2100)
    end_year: int | None = Field(default=None, ge=1950, le=2100)

    @field_validator("institution", "qualification", "field_of_study", mode="before")
    @classmethod
    def clean_fields(cls, v):
        return _strip_text(v)


class ExperienceInput(BaseModel):
    employer: str = Field(min_length=1, max_length=180)
    job_title: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=5000)
    start_date: datetime | None = None
    end_date: datetime | None = None
    relevant: bool = True


class ProjectInput(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    description: str | None = Field(default=None, max_length=5000)
    url: str | None = Field(default=None, max_length=1000)
    technologies: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_url(self):
        if self.url and not self.url.startswith(("https://", "http://")):
            raise ValueError("Project URL must start with http:// or https://")
        return self


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=160)
    summary: str | None = Field(default=None, max_length=5000)
    education_level: Education = "unknown"
    field_of_study: str | None = Field(default=None, max_length=160)
    experience_years: float = Field(default=0, ge=0, le=80)

    @field_validator("phone", "location", "summary", "field_of_study", mode="before")
    @classmethod
    def clean_optional_fields(cls, v):
        return _blank_to_none(v)

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_full_name(cls, v):
        return _strip_text(v)


class GuestApplicationInput(BaseModel):
    vacancy_id: int
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=160)
    summary: str | None = Field(default=None, max_length=5000)
    education_level: Education = "unknown"
    field_of_study: str | None = Field(default=None, max_length=160)
    experience_years: float = Field(default=0, ge=0, le=80)
    cover_note: str | None = Field(default=None, max_length=5000)
    skills: list[str] = Field(default_factory=list, max_length=50)
    certifications: list[str] = Field(default_factory=list, max_length=30)
    educations: list[EducationInput] = Field(default_factory=list, max_length=20)
    experiences: list[ExperienceInput] = Field(default_factory=list, max_length=30)
    projects: list[ProjectInput] = Field(default_factory=list, max_length=20)

    @field_validator("phone", "location", "summary", "field_of_study", "cover_note", mode="before")
    @classmethod
    def clean_guest_optional_fields(cls, v):
        return _blank_to_none(v)

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_guest_full_name(cls, v):
        return _strip_text(v)
