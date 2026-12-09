from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.models.user import User
from app.schemas.ai import (
    AIGrammarRequest,
    AIOptimizeJDRequest,
    AIRecommendSkillsRequest,
    AIRewriteBulletRequest,
    AISuggestionResult,
    AISummaryRequest,
    OllamaStatusResponse,
)
from app.services import ai_resume_writer

router = APIRouter(prefix="/ai", tags=["AI Resume Assistant"])


@router.get("/status", response_model=OllamaStatusResponse)
async def ollama_status(current_user: User = Depends(get_current_user)) -> OllamaStatusResponse:
    return await ai_resume_writer.check_ollama_status(current_user.preferred_ollama_model)


@router.post("/summary", response_model=AISuggestionResult)
async def generate_summary(
    payload: AISummaryRequest,
    current_user: User = Depends(get_current_user),
) -> AISuggestionResult:
    if not payload.model:
        payload.model = current_user.preferred_ollama_model
    return await ai_resume_writer.generate_professional_summary(payload)


@router.post("/rewrite-bullet", response_model=AISuggestionResult)
async def rewrite_bullet(
    payload: AIRewriteBulletRequest,
    current_user: User = Depends(get_current_user),
) -> AISuggestionResult:
    if not payload.model:
        payload.model = current_user.preferred_ollama_model
    return await ai_resume_writer.rewrite_bullet_point(payload)


@router.post("/grammar", response_model=AISuggestionResult)
async def check_grammar(
    payload: AIGrammarRequest,
    current_user: User = Depends(get_current_user),
) -> AISuggestionResult:
    if not payload.model:
        payload.model = current_user.preferred_ollama_model
    return await ai_resume_writer.improve_grammar(payload)


@router.post("/recommend-skills", response_model=AISuggestionResult)
async def recommend_skills(
    payload: AIRecommendSkillsRequest,
    current_user: User = Depends(get_current_user),
) -> AISuggestionResult:
    if not payload.model:
        payload.model = current_user.preferred_ollama_model
    return await ai_resume_writer.recommend_skills(payload)


@router.post("/optimize-jd", response_model=AISuggestionResult)
async def optimize_for_jd(
    payload: AIOptimizeJDRequest,
    current_user: User = Depends(get_current_user),
) -> AISuggestionResult:
    if not payload.model:
        payload.model = current_user.preferred_ollama_model
    return await ai_resume_writer.optimize_for_job_description(payload)
