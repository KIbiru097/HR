"""Add applicant portfolio projects."""
from alembic import op
import sqlalchemy as sa

revision = "0003_projects"
down_revision = "0002_workflow"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "applicant_projects",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("applicant_id", sa.Integer(), sa.ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("url", sa.String(1000)),
        sa.Column("technologies", sa.String(500)),
        sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_applicant_projects_applicant_id", "applicant_projects", ["applicant_id"])


def downgrade() -> None:
    op.drop_index("ix_applicant_projects_applicant_id", table_name="applicant_projects")
    op.drop_table("applicant_projects")
