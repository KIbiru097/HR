"""Add accounts, applicant history, applications, decisions, interviews, and audit logs."""
from alembic import op
import sqlalchemy as sa

revision = "0002_workflow"
down_revision = "0001_core"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table("users",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(300), nullable=False), sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("role", sa.String(20), nullable=False, server_default="applicant"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.add_column("applicants", sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True))
    op.create_index("ix_applicants_user_id", "applicants", ["user_id"], unique=True)
    op.add_column("applicants", sa.Column("phone", sa.String(40)))
    op.add_column("applicants", sa.Column("location", sa.String(160)))
    op.add_column("applicants", sa.Column("summary", sa.Text()))
    op.add_column("applicants", sa.Column("archived", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("vacancies", sa.Column("description", sa.Text()))
    op.add_column("vacancies", sa.Column("department", sa.String(120)))
    op.add_column("vacancies", sa.Column("employment_type", sa.String(30), nullable=False, server_default="full_time"))
    op.add_column("vacancies", sa.Column("application_deadline", sa.DateTime(timezone=True)))
    op.create_table("applicant_educations",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("institution", sa.String(180), nullable=False), sa.Column("qualification", sa.String(100), nullable=False),
        sa.Column("field_of_study", sa.String(160), nullable=False), sa.Column("start_year", sa.Integer()), sa.Column("end_year", sa.Integer()),
        sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_applicant_educations_applicant_id", "applicant_educations", ["applicant_id"])
    op.create_table("applicant_experiences",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("employer", sa.String(180), nullable=False), sa.Column("job_title", sa.String(160), nullable=False), sa.Column("description", sa.Text()),
        sa.Column("start_date", sa.DateTime(timezone=True)), sa.Column("end_date", sa.DateTime(timezone=True)),
        sa.Column("relevant", sa.Boolean(), nullable=False, server_default=sa.true()), sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_applicant_experiences_applicant_id", "applicant_experiences", ["applicant_id"])
    op.create_table("applications",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("vacancy_id", sa.Integer(), sa.ForeignKey("vacancies.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="submitted"), sa.Column("cover_note", sa.Text()),
        sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("applicant_id", "vacancy_id"),
    )
    op.create_index("ix_applications_applicant_id", "applications", ["applicant_id"])
    op.create_index("ix_applications_vacancy_id", "applications", ["vacancy_id"])
    op.create_table("interview_records",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("application_id", sa.Integer(), sa.ForeignKey("applications.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False), sa.Column("interviewer_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("notes", sa.Text()), sa.Column("outcome", sa.String(40)),
    )
    op.create_index("ix_interview_records_application_id", "interview_records", ["application_id"])
    op.create_table("recruitment_decisions",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("application_id", sa.Integer(), sa.ForeignKey("applications.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False), sa.Column("decision", sa.String(30), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_recruitment_decisions_application_id", "recruitment_decisions", ["application_id"])
    op.create_table("audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("action", sa.String(80), nullable=False), sa.Column("entity_type", sa.String(80), nullable=False), sa.Column("entity_id", sa.String(80), nullable=False),
        sa.Column("details", sa.JSON(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table("supporting_documents",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("original_name", sa.String(255), nullable=False), sa.Column("stored_name", sa.String(255), nullable=False, unique=True),
        sa.Column("content_type", sa.String(100), nullable=False), sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_supporting_documents_applicant_id", "supporting_documents", ["applicant_id"])
    op.add_column("recruitment_requirements", sa.Column("weight", sa.Float(), nullable=False, server_default="1"))


def downgrade() -> None:
    op.drop_column("recruitment_requirements", "weight")
    op.drop_index("ix_supporting_documents_applicant_id", table_name="supporting_documents")
    for table in ("supporting_documents", "audit_logs", "recruitment_decisions", "interview_records", "applications", "applicant_experiences", "applicant_educations"):
        op.drop_table(table)
    for col in ("application_deadline", "employment_type", "department", "description"):
        op.drop_column("vacancies", col)
    for col in ("archived", "summary", "location", "phone"):
        op.drop_column("applicants", col)
    op.drop_index("ix_applicants_user_id", table_name="applicants")
    op.drop_column("applicants", "user_id")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
