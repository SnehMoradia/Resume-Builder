import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, JSONType


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


DEFAULT_SECTION_ORDER = [
    "personal_info",
    "professional_summary",
    "work_experience",
    "education",
    "technical_skills",
    "projects",
    "certifications",
    "achievements",
    "languages",
    "additional_info",
]


class Resume(Base):
    __tablename__ = "resumes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False, default="Untitled Resume")
    target_role: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    template_id: Mapped[str] = mapped_column(String(64), nullable=False, default="modern-professional")
    paper_size: Mapped[str] = mapped_column(String(16), nullable=False, default="A4")
    ats_safe_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    section_order: Mapped[List[str]] = mapped_column(
        JSONType, nullable=False, default=lambda: list(DEFAULT_SECTION_ORDER)
    )
    content: Mapped[Dict[str, Any]] = mapped_column(JSONType, nullable=False, default=dict)
    current_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    last_ats_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    user = relationship("User", back_populates="resumes")
    versions = relationship(
        "ResumeVersion",
        back_populates="resume",
        cascade="all, delete-orphan",
        order_by="ResumeVersion.version_number.desc()",
    )
    ats_reports = relationship("ATSReport", back_populates="resume")
