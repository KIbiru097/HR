"""Create normalized recruitment core tables."""
from alembic import op
import sqlalchemy as sa

revision = "0001_core"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table("applicants",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("education_level", sa.String(40), nullable=False),
        sa.Column("field_of_study", sa.String(160)),
        sa.Column("experience_years", sa.Float(), nullable=False, server_default="0"),
        sa.Column("profile_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table("skills", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("name", sa.String(100), nullable=False, unique=True))
    op.create_table("certifications", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("name", sa.String(120), nullable=False, unique=True))
    op.create_table("applicant_skills",
        sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("skill_id", sa.Integer(), sa.ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table("applicant_certifications",
        sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("certification_id", sa.Integer(), sa.ForeignKey("certifications.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table("vacancies",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("title", sa.String(160), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
        sa.Column("required_education", sa.String(40)), sa.Column("education_field", sa.String(160)),
        sa.Column("minimum_experience", sa.Float(), nullable=False, server_default="0"),
        sa.Column("education_weight", sa.Float(), nullable=False, server_default="25"),
        sa.Column("experience_weight", sa.Float(), nullable=False, server_default="25"),
        sa.Column("skills_weight", sa.Float(), nullable=False, server_default="40"),
        sa.Column("certifications_weight", sa.Float(), nullable=False, server_default="10"),
    )
    op.create_table("recruitment_requirements",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("vacancy_id", sa.Integer(), sa.ForeignKey("vacancies.id", ondelete="CASCADE"), nullable=False),
        sa.Column("category", sa.String(30), nullable=False), sa.Column("value", sa.String(120), nullable=False),
        sa.Column("mandatory", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("verified_only", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.UniqueConstraint("vacancy_id", "category", "value"),
    )
    op.create_table("evaluations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("vacancy_id", sa.Integer(), sa.ForeignKey("vacancies.id", ondelete="CASCADE"), nullable=False),
        sa.Column("result", sa.JSON(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_evaluations_vacancy_id", "evaluations", ["vacancy_id"])


def downgrade() -> None:
    op.drop_index("ix_evaluations_vacancy_id", table_name="evaluations")
    op.drop_table("evaluations")
    op.drop_table("recruitment_requirements")
    op.drop_table("vacancies")
    op.drop_table("applicant_certifications")
    op.drop_table("applicant_skills")
    op.drop_table("certifications")
    op.drop_table("skills")
    op.drop_table("applicants")
