from typing import List

from pydantic import BaseModel


class TemplateMeta(BaseModel):
    id: str
    name: str
    category: str
    description: str
    ats_friendly: bool
    layout_type: str  # "single-column" | "accent-single-column" | "two-column-optional"
    accent_color: str
    recommended_for: List[str]
    supports_ats_strict: bool = True
