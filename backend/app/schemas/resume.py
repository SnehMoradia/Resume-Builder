import re
from datetime import datetime
from typing import List, Literal, Optional
import uuid

from pydantic import BaseModel, Field, field_validator


def _uid() -> str:
    return str(uuid.uuid4())[:8]


VALID_SECTION_KEYS = [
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


class PersonalInfo(BaseModel):
    full_name: str = ""
    target_title: str = ""
    profile_photo: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    github: str = ""
    portfolio: str = ""
    website: str = ""


class WorkExperienceItem(BaseModel):
    id: str = Field(default_factory=_uid)
    job_title: str = ""
    company: str = ""
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    is_current: bool = False
    bullets: List[str] = Field(default_factory=list)
    technologies: List[str] = Field(default_factory=list)


class EducationItem(BaseModel):
    id: str = Field(default_factory=_uid)
    degree: str = ""
    institution: str = ""
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    gpa: str = ""
    honors: str = ""
    coursework: str = ""


class SkillCategory(BaseModel):
    id: str = Field(default_factory=_uid)
    category_name: str = "Core Skills"
    skills: List[str] = Field(default_factory=list)


class ProjectItem(BaseModel):
    id: str = Field(default_factory=_uid)
    name: str = ""
    role: str = ""
    url: str = ""
    start_date: str = ""
    end_date: str = ""
    description: str = ""
    highlights: List[str] = Field(default_factory=list)
    technologies: List[str] = Field(default_factory=list)


class CertificationItem(BaseModel):
    id: str = Field(default_factory=_uid)
    name: str = ""
    issuer: str = ""
    issue_date: str = ""
    expiry_date: str = ""
    credential_id: str = ""
    credential_url: str = ""


class AchievementItem(BaseModel):
    id: str = Field(default_factory=_uid)
    title: str = ""
    issuer: str = ""
    date: str = ""
    description: str = ""


class LanguageItem(BaseModel):
    id: str = Field(default_factory=_uid)
    language: str = ""
    proficiency: str = "Professional Working"


class AdditionalInfo(BaseModel):
    volunteer: str = ""
    publications: str = ""
    interests: str = ""
    awards_note: str = ""
    availability: str = ""
    custom_notes: str = ""


class ResumeDesignConfig(BaseModel):
    accent_color: str = ""
    font_family: Literal["default", "sans", "serif"] = "default"
    density: Literal["compact", "standard", "relaxed"] = "standard"
    show_photo: bool = True
    photo_shape: Literal["circle", "rounded"] = "circle"
    hidden_sections: List[str] = Field(default_factory=list)

    @field_validator("accent_color", mode="before")
    @classmethod
    def _validate_accent_hex(cls, v: object) -> str:
        s = str(v or "").strip()
        if not s:
            return ""
        return s if re.match(r"^#[0-9A-Fa-f]{6}$", s) else ""


class ResumeContent(BaseModel):
    personal_info: PersonalInfo = Field(default_factory=PersonalInfo)
    professional_summary: str = ""
    work_experience: List[WorkExperienceItem] = Field(default_factory=list)
    education: List[EducationItem] = Field(default_factory=list)
    technical_skills: List[SkillCategory] = Field(default_factory=list)
    projects: List[ProjectItem] = Field(default_factory=list)
    certifications: List[CertificationItem] = Field(default_factory=list)
    achievements: List[AchievementItem] = Field(default_factory=list)
    languages: List[LanguageItem] = Field(default_factory=list)
    additional_info: AdditionalInfo = Field(default_factory=AdditionalInfo)
    design: ResumeDesignConfig = Field(default_factory=ResumeDesignConfig)


class ResumeCreate(BaseModel):
    title: str = Field(default="Untitled Resume", min_length=1, max_length=200)
    target_role: str = Field(default="", max_length=160)
    template_id: str = Field(default="modern-professional", max_length=64)
    paper_size: Literal["A4", "Letter"] = "A4"
    ats_safe_mode: bool = False
    section_order: List[str] = Field(default_factory=lambda: list(VALID_SECTION_KEYS))
    content: ResumeContent = Field(default_factory=ResumeContent)

    @field_validator("title", mode="before")
    @classmethod
    def _cap_title(cls, v: object) -> str:
        text = str(v or "Untitled Resume").strip() or "Untitled Resume"
        return text[:200]

    @field_validator("target_role", mode="before")
    @classmethod
    def _cap_target_role(cls, v: object) -> str:
        return str(v or "").strip()[:160]


class ResumeUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    target_role: Optional[str] = Field(None, max_length=160)
    template_id: Optional[str] = Field(None, max_length=64)
    paper_size: Optional[Literal["A4", "Letter"]] = None
    ats_safe_mode: Optional[bool] = None
    section_order: Optional[List[str]] = None
    content: Optional[ResumeContent] = None

    @field_validator("title", mode="before")
    @classmethod
    def _cap_opt_title(cls, v: object) -> Optional[str]:
        if v is None:
            return None
        text = str(v).strip()
        return (text or "Untitled Resume")[:200]

    @field_validator("target_role", mode="before")
    @classmethod
    def _cap_opt_target_role(cls, v: object) -> Optional[str]:
        if v is None:
            return None
        return str(v).strip()[:160]


class ResumeResponse(BaseModel):
    id: str
    user_id: str
    title: str
    target_role: str
    template_id: str
    paper_size: str
    ats_safe_mode: bool
    section_order: List[str]
    content: ResumeContent
    current_version: int
    last_ats_score: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ResumeListItem(BaseModel):
    id: str
    title: str
    target_role: str
    template_id: str
    paper_size: str
    ats_safe_mode: bool
    current_version: int
    last_ats_score: Optional[float] = None
    updated_at: datetime
    created_at: datetime
    full_name: str = ""

    model_config = {"from_attributes": True}


class ResumeExportRequest(BaseModel):
    title: str = Field(default="My Resume", max_length=200)
    template_id: str = Field(default="modern-professional", max_length=64)
    paper_size: Literal["A4", "Letter"] = "A4"
    ats_safe_mode: bool = False
    section_order: List[str] = Field(default_factory=lambda: list(VALID_SECTION_KEYS))
    content: ResumeContent = Field(default_factory=ResumeContent)


class CreateVersionRequest(BaseModel):
    label: str = Field(default="Manual Snapshot", min_length=1, max_length=160)


class ResumeVersionResponse(BaseModel):
    id: str
    resume_id: str
    version_number: int
    label: str
    template_id: str
    paper_size: str
    section_order: List[str]
    content: ResumeContent
    created_at: datetime

    model_config = {"from_attributes": True}
