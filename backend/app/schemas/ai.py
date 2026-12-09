from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from app.schemas.resume import ResumeContent


class AISummaryRequest(BaseModel):
    content: ResumeContent
    target_role: str = ""
    job_description: str = ""
    tone: str = "professional"
    model: Optional[str] = None


class AIRewriteBulletRequest(BaseModel):
    bullet: str = Field(..., min_length=3, max_length=1500)
    role_title: str = ""
    company: str = ""
    technologies: List[str] = Field(default_factory=list)
    job_description: str = ""
    mode: str = "achievement"  # "achievement" | "grammar" | "metrics" | "ats"
    model: Optional[str] = None


class AIGrammarRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=5000)
    context: str = "resume"
    model: Optional[str] = None


class AIRecommendSkillsRequest(BaseModel):
    content: ResumeContent
    target_role: str = ""
    job_description: str = ""
    model: Optional[str] = None


class AIOptimizeJDRequest(BaseModel):
    content: ResumeContent
    target_role: str = ""
    job_description: str = Field(..., min_length=20, max_length=30000)
    model: Optional[str] = None


class AISuggestionResult(BaseModel):
    result_text: str = ""
    alternatives: List[str] = Field(default_factory=list)
    recommended_skills: List[str] = Field(default_factory=list)
    missing_keywords: List[str] = Field(default_factory=list)
    bullet_rewrites: List[Dict[str, Any]] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)
    provider: str = "ollama"  # "ollama" | "nlp_fallback"
    model_used: str = ""
    grounding_notice: str = (
        "All suggestions are grounded strictly in your provided resume data without fabricating experience."
    )


class OllamaStatusResponse(BaseModel):
    available: bool
    base_url: str
    configured_model: str
    installed_models: List[str] = Field(default_factory=list)
    message: str = ""
