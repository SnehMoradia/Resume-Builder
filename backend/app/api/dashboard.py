from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.activity import ActivityLog
from app.models.ats_report import ATSReport
from app.models.resume import Resume
from app.models.resume_version import ResumeVersion
from app.models.user import User
from app.schemas.ats import ATSReportListItem
from app.schemas.dashboard import ActivityItem, DashboardResponse, DashboardStats
from app.schemas.resume import ResumeListItem

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardResponse)
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardResponse:
    total_resumes = db.query(func.count(Resume.id)).filter(Resume.user_id == current_user.id).scalar() or 0
    total_versions = (
        db.query(func.count(ResumeVersion.id))
        .join(Resume, ResumeVersion.resume_id == Resume.id)
        .filter(Resume.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_analyses = (
        db.query(func.count(ATSReport.id)).filter(ATSReport.user_id == current_user.id).scalar() or 0
    )
    avg_score_raw = (
        db.query(func.avg(ATSReport.overall_score)).filter(ATSReport.user_id == current_user.id).scalar()
    )
    best_score_raw = (
        db.query(func.max(ATSReport.overall_score)).filter(ATSReport.user_id == current_user.id).scalar()
    )

    resumes = (
        db.query(Resume)
        .filter(Resume.user_id == current_user.id)
        .order_by(Resume.updated_at.desc())
        .limit(8)
        .all()
    )
    recent_resumes = [
        ResumeListItem(
            id=r.id,
            title=r.title,
            target_role=r.target_role,
            template_id=r.template_id,
            paper_size=r.paper_size,
            ats_safe_mode=r.ats_safe_mode,
            current_version=r.current_version,
            last_ats_score=r.last_ats_score,
            updated_at=r.updated_at,
            created_at=r.created_at,
            full_name=(r.content or {}).get("personal_info", {}).get("full_name", ""),
        )
        for r in resumes
    ]

    reports = (
        db.query(ATSReport)
        .filter(ATSReport.user_id == current_user.id)
        .order_by(ATSReport.created_at.desc())
        .limit(8)
        .all()
    )
    recent_reports = [ATSReportListItem.model_validate(rep) for rep in reports]

    activities = (
        db.query(ActivityLog)
        .filter(ActivityLog.user_id == current_user.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(12)
        .all()
    )
    recent_activity = [ActivityItem.model_validate(act) for act in activities]

    return DashboardResponse(
        stats=DashboardStats(
            total_resumes=total_resumes,
            total_versions=total_versions,
            total_ats_analyses=total_analyses,
            average_ats_score=round(float(avg_score_raw), 1) if avg_score_raw is not None else None,
            best_ats_score=round(float(best_score_raw), 1) if best_score_raw is not None else None,
        ),
        recent_resumes=recent_resumes,
        recent_reports=recent_reports,
        recent_activity=recent_activity,
    )
