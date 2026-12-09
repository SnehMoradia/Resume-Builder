from typing import List

from fastapi import APIRouter

from app.schemas.templates import TemplateMeta
from app.utils.templates_meta import TEMPLATES

router = APIRouter(prefix="/templates", tags=["Templates"])


@router.get("", response_model=List[TemplateMeta])
def list_templates() -> List[TemplateMeta]:
    """Return metadata for all 8 professional and ATS-friendly resume templates."""
    return TEMPLATES
