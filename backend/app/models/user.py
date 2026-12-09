import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    headline: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    target_role: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    default_template: Mapped[str] = mapped_column(String(64), default="modern-professional", nullable=False)
    default_paper_size: Mapped[str] = mapped_column(String(16), default="A4", nullable=False)
    preferred_ollama_model: Mapped[str] = mapped_column(String(100), default="gemma3:4b", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    resumes = relationship("Resume", back_populates="user", cascade="all, delete-orphan")
    ats_reports = relationship("ATSReport", back_populates="user", cascade="all, delete-orphan")
    activities = relationship("ActivityLog", back_populates="user", cascade="all, delete-orphan")
