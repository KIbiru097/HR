"""Store application review notes."""
from alembic import op
import sqlalchemy as sa

revision = "0004_notes"
down_revision = "0003_projects"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "recruiter_notes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("application_id", sa.Integer(), sa.ForeignKey("applications.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_recruiter_notes_application_id", "recruiter_notes", ["application_id"])


def downgrade() -> None:
    op.drop_index("ix_recruiter_notes_application_id", table_name="recruiter_notes")
    op.drop_table("recruiter_notes")
