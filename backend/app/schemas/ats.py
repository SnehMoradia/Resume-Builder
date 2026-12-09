from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class CategoryScore(BaseModel):
    key: str
    label: str
    weight: int
    score: float
    weighted_points: float
    status: str  # "strong" | "moderate" | "needs_work"
    details: str


class FormattingIssue(BaseModel):
    severity: str  # "high" | "medium" | "low" | "info"
    title: str
    description: str
    fix_hint: str


class RecommendationItem(BaseModel):
    id: str
    priority: str  # "high" | "medium" | "low"
    category: str
    title: str
    description: str
    action_type: str  # "add_keywords" | "fix_section" | "rewrite_bullets" | "format" | "skills"


class ChecklistItem(BaseModel):
    id: str
    label: str
    passed: bool
    category: str
    impact: str


class ATSAnalyzeRequest(BaseModel):
    resume_id: Optional[str] = None
    resume_text: Optional[str] = None
    target_job_title: str = Field(default="", max_length=200)
    job_description: str = Field(default="", max_length=30000)


class ATSReportResponse(BaseModel):
    id: str
    user_id: str
    resume_id: Optional[str] = None
    resume_title: str
    source_type: str
    original_filename: Optional[str] = None
    target_job_title: str
    job_description: str
    overall_score: float
    category_scores: List[CategoryScore]
    matched_keywords: List[str]
    missing_keywords: List[str]
    matched_skills: List[str]
    missing_skills: List[str]
    relevant_skills: List[str]
    missing_sections: List[str]
    formatting_issues: List[FormattingIssue]
    recommendations: List[RecommendationItem]
    checklist: List[ChecklistItem]
    ai_summary: str
    scoring_explanation: Dict[str, Any]
    parsed_resume_snapshot: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ATSReportListItem(BaseModel):
    id: str
    resume_id: Optional[str] = None
    resume_title: str
    source_type: str
    original_filename: Optional[str] = None
    target_job_title: str
    overall_score: float
    created_at: datetime

    model_config = {"from_attributes": True}
