from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.activity import ActivityLog
from app.models.ats_report import ATSReport
from app.models.resume import Resume
from app.models.user import User
from app.schemas.ats import ATSAnalyzeRequest, ATSReportListItem, ATSReportResponse
from app.schemas.resume import ResumeContent
from app.services.ai_resume_writer import generate_ats_report_summary
from app.services.ats_analyzer import analyze_resume_ats
from app.services.resume_parser import (
    ParsedResumeDiagnostics,
    extract_text_from_docx,
    extract_text_from_pdf,
    parse_text_to_resume_content,
)
from app.utils.file_validation import validate_resume_upload
from app.utils.text_utils import resume_content_to_text

router = APIRouter(prefix="/ats", tags=["ATS Analyzer & Reports"])

SAMPLE_JOB_DESCRIPTIONS = [
    {
        "title": "Senior Full-Stack Software Engineer",
        "description": (
            "We are looking for a Senior Full-Stack Software Engineer to architect and ship high-reliability web applications.\n"
            "Requirements:\n"
            "- 4+ years building modern frontends with React, Next.js, TypeScript, and Tailwind CSS.\n"
            "- Strong backend expertise in Python (FastAPI or Django), PostgreSQL, SQLAlchemy, and Redis.\n"
            "- Experience with Docker, Kubernetes, CI/CD pipelines (GitHub Actions), and AWS.\n"
            "- Proven understanding of REST APIs, Microservices, System Design, and automated testing (Pytest, Jest).\n"
            "- Bachelor's degree in Computer Science or equivalent practical experience."
        ),
    },
    {
        "title": "Applied AI & NLP Engineer",
        "description": (
            "Seeking an Applied AI & NLP Engineer to design document intelligence and retrieval pipelines.\n"
            "Requirements:\n"
            "- Proficiency in Python, NLP, spaCy, Scikit-learn, Sentence Transformers, and LLMs.\n"
            "- Experience building production APIs with FastAPI, Docker, and PostgreSQL.\n"
            "- Track record evaluating semantic search, RAG systems, and prompt engineering.\n"
            "- Strong communication skills and Agile engineering practices."
        ),
    },
    {
        "title": "Product Manager — SaaS Platform",
        "description": (
            "We need a Product Manager to lead roadmap execution for our B2B analytics workspace.\n"
            "Requirements:\n"
            "- 3+ years in SaaS Product Management, roadmapping, and stakeholder management.\n"
            "- Fluency in SQL, Data Analysis, A/B Testing, and KPI instrumentation.\n"
            "- Experience collaborating with UI/UX Design (Figma) and Agile/Scrum engineering squads."
        ),
    },
]


@router.get("/samples")
def list_sample_jds() -> List[dict]:
    """Return beginner-friendly sample job descriptions for quick testing."""
    return SAMPLE_JOB_DESCRIPTIONS


@router.post("/analyze", response_model=ATSReportResponse, status_code=status.HTTP_201_CREATED)
async def analyze_builder_or_text(
    payload: ATSAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ATSReportResponse:
    resume_obj: Resume | None = None
    content_obj: ResumeContent | None = None
    resume_title = "Pasted Resume"
    source_type = "text"

    if payload.resume_id:
        resume_obj = (
            db.query(Resume)
            .filter(Resume.id == payload.resume_id, Resume.user_id == current_user.id)
            .first()
        )
        if not resume_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected resume not found.")
        content_obj = ResumeContent.model_validate(resume_obj.content or {})
        resume_text = resume_content_to_text(content_obj, resume_obj.section_order)
        resume_title = resume_obj.title
        source_type = "builder"
        diag = ParsedResumeDiagnostics(
            raw_text=resume_text,
            page_count=1,
            word_count=len(resume_text.split()),
            has_selectable_text=True,
            is_multi_column=(resume_obj.template_id == "creative-professional" and not resume_obj.ats_safe_mode),
            has_tables=False,
            has_images=False,
            file_format="builder",
        )
    elif payload.resume_text and payload.resume_text.strip():
        resume_text = payload.resume_text.strip()
        content_obj = parse_text_to_resume_content(resume_text)
        diag = ParsedResumeDiagnostics(
            raw_text=resume_text,
            page_count=1,
            word_count=len(resume_text.split()),
            has_selectable_text=True,
            file_format="text",
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a saved resume_id or raw resume_text to analyze.",
        )

    target_title = (payload.target_job_title.strip() or (resume_obj.target_role if resume_obj else ""))[:200]
    analysis = await run_in_threadpool(
        analyze_resume_ats,
        resume_text=resume_text,
        diagnostics=diag,
        resume_content=content_obj,
        target_job_title=target_title,
        job_description=payload.job_description,
    )
    ai_summary = await generate_ats_report_summary(
        overall_score=analysis["overall_score"],
        target_job_title=target_title,
        matched_skills=analysis["matched_skills"],
        missing_skills=analysis["missing_skills"],
        missing_sections=analysis["missing_sections"],
        model_override=current_user.preferred_ollama_model,
    )

    if resume_obj:
        resume_obj.last_ats_score = analysis["overall_score"]

    report = ATSReport(
        user_id=current_user.id,
        resume_id=resume_obj.id if resume_obj else None,
        resume_title=resume_title,
        source_type=source_type,
        target_job_title=target_title,
        job_description=payload.job_description,
        overall_score=analysis["overall_score"],
        category_scores=analysis["category_scores"],
        matched_keywords=analysis["matched_keywords"],
        missing_keywords=analysis["missing_keywords"],
        matched_skills=analysis["matched_skills"],
        missing_skills=analysis["missing_skills"],
        relevant_skills=analysis["relevant_skills"],
        missing_sections=analysis["missing_sections"],
        formatting_issues=analysis["formatting_issues"],
        recommendations=analysis["recommendations"],
        checklist=analysis["checklist"],
        ai_summary=ai_summary,
        scoring_explanation=analysis["scoring_explanation"],
        parsed_resume_snapshot=content_obj.model_dump() if content_obj else None,
    )
    db.add(report)
    db.flush()
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="ats_analyzed",
            entity_type="ats_report",
            entity_id=report.id,
            description=f"Analyzed '{resume_title}' ({analysis['overall_score']}/100)",
            metadata_json={"score": analysis["overall_score"], "target_job_title": target_title},
        )
    )
    db.commit()
    db.refresh(report)
    return ATSReportResponse.model_validate(report)


@router.post("/analyze-upload", response_model=ATSReportResponse, status_code=status.HTTP_201_CREATED)
async def analyze_uploaded_resume(
    file: UploadFile = File(...),
    target_job_title: str = Form(""),
    job_description: str = Form(""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ATSReportResponse:
    filename, ext, content_bytes = await validate_resume_upload(file)
    diag = (
        extract_text_from_pdf(content_bytes)
        if ext == ".pdf"
        else extract_text_from_docx(content_bytes)
    )
    if not diag.raw_text.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No selectable text could be extracted from the uploaded file. It may be an image-only scan.",
        )

    parsed_content = parse_text_to_resume_content(diag.raw_text)
    clean_title = target_job_title.strip()[:200]
    analysis = await run_in_threadpool(
        analyze_resume_ats,
        resume_text=diag.raw_text,
        diagnostics=diag,
        resume_content=parsed_content,
        target_job_title=clean_title,
        job_description=job_description,
    )
    ai_summary = await generate_ats_report_summary(
        overall_score=analysis["overall_score"],
        target_job_title=clean_title,
        matched_skills=analysis["matched_skills"],
        missing_skills=analysis["missing_skills"],
        missing_sections=analysis["missing_sections"],
        model_override=current_user.preferred_ollama_model,
    )

    report = ATSReport(
        user_id=current_user.id,
        resume_id=None,
        resume_title=filename,
        source_type="upload",
        original_filename=filename,
        target_job_title=clean_title,
        job_description=job_description,
        overall_score=analysis["overall_score"],
        category_scores=analysis["category_scores"],
        matched_keywords=analysis["matched_keywords"],
        missing_keywords=analysis["missing_keywords"],
        matched_skills=analysis["matched_skills"],
        missing_skills=analysis["missing_skills"],
        relevant_skills=analysis["relevant_skills"],
        missing_sections=analysis["missing_sections"],
        formatting_issues=analysis["formatting_issues"],
        recommendations=analysis["recommendations"],
        checklist=analysis["checklist"],
        ai_summary=ai_summary,
        scoring_explanation=analysis["scoring_explanation"],
        parsed_resume_snapshot=parsed_content.model_dump(),
    )
    db.add(report)
    db.flush()
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="ats_analyzed",
            entity_type="ats_report",
            entity_id=report.id,
            description=f"Analyzed uploaded file '{filename}' ({analysis['overall_score']}/100)",
            metadata_json={"score": analysis["overall_score"], "filename": filename},
        )
    )
    db.commit()
    db.refresh(report)
    return ATSReportResponse.model_validate(report)


@router.get("/reports", response_model=List[ATSReportListItem])
def list_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ATSReportListItem]:
    reports = (
        db.query(ATSReport)
        .filter(ATSReport.user_id == current_user.id)
        .order_by(ATSReport.created_at.desc())
        .all()
    )
    return [ATSReportListItem.model_validate(r) for r in reports]


@router.get("/reports/{report_id}", response_model=ATSReportResponse)
def get_report(
    report_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ATSReportResponse:
    report = (
        db.query(ATSReport)
        .filter(ATSReport.id == report_id, ATSReport.user_id == current_user.id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ATS report not found.")
    return ATSReportResponse.model_validate(report)


@router.delete("/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(
    report_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    report = (
        db.query(ATSReport)
        .filter(ATSReport.id == report_id, ATSReport.user_id == current_user.id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ATS report not found.")
    db.delete(report)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
