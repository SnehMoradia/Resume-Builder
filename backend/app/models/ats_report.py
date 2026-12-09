import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import DateTime, Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, JSONType


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ATSReport(Base):
    __tablename__ = "ats_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    resume_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("resumes.id", ondelete="SET NULL"), index=True, nullable=True
    )
    resume_title: Mapped[str] = mapped_column(String(200), nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False, default="builder")
    original_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    target_job_title: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    job_description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    overall_score: Mapped[float] = mapped_column(Float, nullable=False)
    category_scores: Mapped[List[Dict[str, Any]]] = mapped_column(JSONType, nullable=False, default=list)
    matched_keywords: Mapped[List[str]] = mapped_column(JSONType, nullable=False, default=list)
    missing_keywords: Mapped[List[str]] = mapped_column(JSONType, nullable=False, default=list)
    matched_skills: Mapped[List[str]] = mapped_column(JSONType, nullable=False, default=list)
    missing_skills: Mapped[List[str]] = mapped_column(JSONType, nullable=False, default=list)
    relevant_skills: Mapped[List[str]] = mapped_column(JSONType, nullable=False, default=list)
    missing_sections: Mapped[List[str]] = mapped_column(JSONType, nullable=False, default=list)
    formatting_issues: Mapped[List[Dict[str, Any]]] = mapped_column(JSONType, nullable=False, default=list)
    recommendations: Mapped[List[Dict[str, Any]]] = mapped_column(JSONType, nullable=False, default=list)
    checklist: Mapped[List[Dict[str, Any]]] = mapped_column(JSONType, nullable=False, default=list)
    ai_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    scoring_explanation: Mapped[Dict[str, Any]] = mapped_column(JSONType, nullable=False, default=dict)
    parsed_resume_snapshot: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSONType, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="ats_reports")
    resume = relationship("Resume", back_populates="ats_reports")
