from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel

from app.schemas.ats import ATSReportListItem
from app.schemas.resume import ResumeListItem


class DashboardStats(BaseModel):
    total_resumes: int
    total_versions: int
    total_ats_analyses: int
    average_ats_score: Optional[float] = None
    best_ats_score: Optional[float] = None


class ActivityItem(BaseModel):
    id: str
    action_type: str
    entity_type: str
    entity_id: str | None = None
    description: str
    metadata_json: Dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class DashboardResponse(BaseModel):
    stats: DashboardStats
    recent_resumes: List[ResumeListItem]
    recent_reports: List[ATSReportListItem]
    recent_activity: List[ActivityItem]
