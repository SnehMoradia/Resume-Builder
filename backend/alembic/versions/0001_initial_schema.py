"""Initial PostgreSQL schema for users, resumes, versions, ATS reports, and activity logs

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-08 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.database.base import JSONType

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("headline", sa.String(length=200), nullable=False),
        sa.Column("target_role", sa.String(length=160), nullable=False),
        sa.Column("default_template", sa.String(length=64), nullable=False),
        sa.Column("default_paper_size", sa.String(length=16), nullable=False),
        sa.Column("preferred_ollama_model", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
    )
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)

    op.create_table(
        "resumes",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("target_role", sa.String(length=160), nullable=False),
        sa.Column("template_id", sa.String(length=64), nullable=False),
        sa.Column("paper_size", sa.String(length=16), nullable=False),
        sa.Column("ats_safe_mode", sa.Boolean(), nullable=False),
        sa.Column("section_order", JSONType, nullable=False),
        sa.Column("content", JSONType, nullable=False),
        sa.Column("current_version", sa.Integer(), nullable=False),
        sa.Column("last_ats_score", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_resumes_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resumes")),
    )
    op.create_index(op.f("ix_resumes_user_id"), "resumes", ["user_id"], unique=False)

    op.create_table(
        "resume_versions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("resume_id", sa.String(length=36), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=160), nullable=False),
        sa.Column("template_id", sa.String(length=64), nullable=False),
        sa.Column("paper_size", sa.String(length=16), nullable=False),
        sa.Column("section_order", JSONType, nullable=False),
        sa.Column("content", JSONType, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["resume_id"], ["resumes.id"], name=op.f("fk_resume_versions_resume_id_resumes"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resume_versions")),
    )
    op.create_index(op.f("ix_resume_versions_resume_id"), "resume_versions", ["resume_id"], unique=False)

    op.create_table(
        "ats_reports",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("resume_id", sa.String(length=36), nullable=True),
        sa.Column("resume_title", sa.String(length=200), nullable=False),
        sa.Column("source_type", sa.String(length=32), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=True),
        sa.Column("target_job_title", sa.String(length=200), nullable=False),
        sa.Column("job_description", sa.Text(), nullable=False),
        sa.Column("overall_score", sa.Float(), nullable=False),
        sa.Column("category_scores", JSONType, nullable=False),
        sa.Column("matched_keywords", JSONType, nullable=False),
        sa.Column("missing_keywords", JSONType, nullable=False),
        sa.Column("matched_skills", JSONType, nullable=False),
        sa.Column("missing_skills", JSONType, nullable=False),
        sa.Column("relevant_skills", JSONType, nullable=False),
        sa.Column("missing_sections", JSONType, nullable=False),
        sa.Column("formatting_issues", JSONType, nullable=False),
        sa.Column("recommendations", JSONType, nullable=False),
        sa.Column("checklist", JSONType, nullable=False),
        sa.Column("ai_summary", sa.Text(), nullable=False),
        sa.Column("scoring_explanation", JSONType, nullable=False),
        sa.Column("parsed_resume_snapshot", JSONType, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["resume_id"], ["resumes.id"], name=op.f("fk_ats_reports_resume_id_resumes"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_ats_reports_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ats_reports")),
    )
    op.create_index(op.f("ix_ats_reports_resume_id"), "ats_reports", ["resume_id"], unique=False)
    op.create_index(op.f("ix_ats_reports_user_id"), "ats_reports", ["user_id"], unique=False)

    op.create_table(
        "activity_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("action_type", sa.String(length=64), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=36), nullable=True),
        sa.Column("description", sa.String(length=300), nullable=False),
        sa.Column("metadata_json", JSONType, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_activity_logs_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_activity_logs")),
    )
    op.create_index(op.f("ix_activity_logs_user_id"), "activity_logs", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_activity_logs_user_id"), table_name="activity_logs")
    op.drop_table("activity_logs")
    op.drop_index(op.f("ix_ats_reports_user_id"), table_name="ats_reports")
    op.drop_index(op.f("ix_ats_reports_resume_id"), table_name="ats_reports")
    op.drop_table("ats_reports")
    op.drop_index(op.f("ix_resume_versions_resume_id"), table_name="resume_versions")
    op.drop_table("resume_versions")
    op.drop_index(op.f("ix_resumes_user_id"), table_name="resumes")
    op.drop_table("resumes")
    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.drop_table("users")
