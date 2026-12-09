import re
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.activity import ActivityLog
from app.models.resume import DEFAULT_SECTION_ORDER, Resume
from app.models.resume_version import ResumeVersion
from app.models.user import User
from app.schemas.resume import (
    CreateVersionRequest,
    ResumeContent,
    ResumeCreate,
    ResumeExportRequest,
    ResumeListItem,
    ResumeResponse,
    ResumeUpdate,
    ResumeVersionResponse,
)
from app.services.document_generator import generate_docx_bytes, generate_pdf_bytes
from app.services.resume_parser import (
    extract_text_from_docx,
    extract_text_from_pdf,
    parse_text_to_resume_content,
)
from app.utils.file_validation import validate_resume_upload

router = APIRouter(prefix="/resumes", tags=["Resumes & Versions"])


def _get_owned_resume(db: Session, resume_id: str, user_id: str) -> Resume:
    resume = db.query(Resume).filter(Resume.id == resume_id, Resume.user_id == user_id).first()
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    return resume


def _safe_filename(title: str, ext: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9_-]+", "_", title.strip() or "resume").strip("_")
    return f"{slug[:60]}.{ext}"


@router.get("", response_model=List[ResumeListItem])
def list_resumes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ResumeListItem]:
    resumes = (
        db.query(Resume)
        .filter(Resume.user_id == current_user.id)
        .order_by(Resume.updated_at.desc())
        .all()
    )
    return [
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


@router.post("", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
def create_resume(
    payload: ResumeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeResponse:
    content_dict = payload.content.model_dump()
    resume = Resume(
        user_id=current_user.id,
        title=payload.title.strip(),
        target_role=payload.target_role.strip(),
        template_id=payload.template_id,
        paper_size=payload.paper_size,
        ats_safe_mode=payload.ats_safe_mode,
        section_order=payload.section_order or list(DEFAULT_SECTION_ORDER),
        content=content_dict,
        current_version=1,
    )
    db.add(resume)
    db.flush()

    v1 = ResumeVersion(
        resume_id=resume.id,
        version_number=1,
        label="Initial Version",
        template_id=resume.template_id,
        paper_size=resume.paper_size,
        section_order=resume.section_order,
        content=content_dict,
    )
    db.add(v1)
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="resume_created",
            entity_type="resume",
            entity_id=resume.id,
            description=f"Created resume '{resume.title}'",
            metadata_json={"template_id": resume.template_id},
        )
    )
    db.commit()
    db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.post("/import", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
async def import_resume_file(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    template_id: str = Form("modern-professional"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeResponse:
    filename, ext, content_bytes = await validate_resume_upload(file)
    diag = (
        extract_text_from_pdf(content_bytes)
        if ext == ".pdf"
        else extract_text_from_docx(content_bytes)
    )
    if not diag.raw_text.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not extract readable text from this file. If it is a scanned image PDF, please upload a text-based PDF or DOCX.",
        )

    parsed_content = parse_text_to_resume_content(diag.raw_text)
    resume_title = (title or "").strip() or Path(filename).stem.replace("_", " ").replace("-", " ").title()
    content_dict = parsed_content.model_dump()

    resume = Resume(
        user_id=current_user.id,
        title=resume_title[:200],
        target_role=parsed_content.personal_info.target_title[:160],
        template_id=template_id,
        paper_size=current_user.default_paper_size or "A4",
        ats_safe_mode=False,
        section_order=list(DEFAULT_SECTION_ORDER),
        content=content_dict,
        current_version=1,
    )
    db.add(resume)
    db.flush()

    v1 = ResumeVersion(
        resume_id=resume.id,
        version_number=1,
        label=f"Imported from {filename}",
        template_id=resume.template_id,
        paper_size=resume.paper_size,
        section_order=resume.section_order,
        content=content_dict,
    )
    db.add(v1)
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="resume_imported",
            entity_type="resume",
            entity_id=resume.id,
            description=f"Imported '{filename}' into editable resume '{resume.title}'",
            metadata_json={"filename": filename},
        )
    )
    db.commit()
    db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.post("/export/pdf")
def export_stateless_pdf(payload: ResumeExportRequest) -> Response:
    """Stateless selectable-text PDF export for local-autosave & instant builder users."""
    pdf_bytes = generate_pdf_bytes(
        payload.content,
        template_id=payload.template_id,
        paper_size=payload.paper_size,
        ats_safe_mode=payload.ats_safe_mode,
        section_order=payload.section_order,
    )
    suffix = "_ATS" if payload.ats_safe_mode else ""
    base_name = payload.content.personal_info.full_name or payload.title or "resume"
    filename = _safe_filename(f"{base_name}{suffix}", "pdf")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/export/docx")
def export_stateless_docx(payload: ResumeExportRequest) -> Response:
    """Stateless DOCX export for local-autosave & instant builder users."""
    docx_bytes = generate_docx_bytes(
        payload.content,
        template_id=payload.template_id,
        paper_size=payload.paper_size,
        ats_safe_mode=payload.ats_safe_mode,
        section_order=payload.section_order,
    )
    base_name = payload.content.personal_info.full_name or payload.title or "resume"
    filename = _safe_filename(base_name, "docx")
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{resume_id}", response_model=ResumeResponse)
def get_resume(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeResponse:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    return ResumeResponse.model_validate(resume)


@router.put("/{resume_id}", response_model=ResumeResponse)
def update_resume(
    resume_id: str,
    payload: ResumeUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeResponse:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    data = payload.model_dump(exclude_unset=True)
    if "content" in data and payload.content is not None:
        data["content"] = payload.content.model_dump()
    for key, val in data.items():
        setattr(resume, key, val)
    db.commit()
    db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resume(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    title = resume.title
    db.delete(resume)
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="resume_deleted",
            entity_type="resume",
            entity_id=resume_id,
            description=f"Deleted resume '{title}'",
        )
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{resume_id}/duplicate", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
def duplicate_resume(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeResponse:
    source = _get_owned_resume(db, resume_id, current_user.id)
    copy_resume = Resume(
        user_id=current_user.id,
        title=f"{source.title} (Copy)"[:200],
        target_role=source.target_role,
        template_id=source.template_id,
        paper_size=source.paper_size,
        ats_safe_mode=source.ats_safe_mode,
        section_order=list(source.section_order or DEFAULT_SECTION_ORDER),
        content=dict(source.content or {}),
        current_version=1,
    )
    db.add(copy_resume)
    db.flush()
    db.add(
        ResumeVersion(
            resume_id=copy_resume.id,
            version_number=1,
            label=f"Cloned from '{source.title}'",
            template_id=copy_resume.template_id,
            paper_size=copy_resume.paper_size,
            section_order=copy_resume.section_order,
            content=copy_resume.content,
        )
    )
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="resume_duplicated",
            entity_type="resume",
            entity_id=copy_resume.id,
            description=f"Duplicated resume '{source.title}'",
        )
    )
    db.commit()
    db.refresh(copy_resume)
    return ResumeResponse.model_validate(copy_resume)


@router.post("/{resume_id}/versions", response_model=ResumeVersionResponse, status_code=status.HTTP_201_CREATED)
def create_version(
    resume_id: str,
    payload: CreateVersionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeVersionResponse:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    next_ver = (resume.current_version or 1) + 1
    resume.current_version = next_ver

    version = ResumeVersion(
        resume_id=resume.id,
        version_number=next_ver,
        label=payload.label.strip(),
        template_id=resume.template_id,
        paper_size=resume.paper_size,
        section_order=list(resume.section_order or DEFAULT_SECTION_ORDER),
        content=dict(resume.content or {}),
    )
    db.add(version)
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="version_saved",
            entity_type="resume",
            entity_id=resume.id,
            description=f"Saved Version {next_ver} ({version.label}) for '{resume.title}'",
            metadata_json={"version_number": next_ver},
        )
    )
    db.commit()
    db.refresh(version)
    return ResumeVersionResponse.model_validate(version)


@router.get("/{resume_id}/versions", response_model=List[ResumeVersionResponse])
def list_versions(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ResumeVersionResponse]:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    return [ResumeVersionResponse.model_validate(v) for v in resume.versions]


@router.post("/{resume_id}/versions/{version_id}/restore", response_model=ResumeResponse)
def restore_version(
    resume_id: str,
    version_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResumeResponse:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    version = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.id == version_id, ResumeVersion.resume_id == resume.id)
        .first()
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume version not found.")

    resume.template_id = version.template_id
    resume.paper_size = version.paper_size
    resume.section_order = list(version.section_order or DEFAULT_SECTION_ORDER)
    resume.content = dict(version.content or {})
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action_type="version_restored",
            entity_type="resume",
            entity_id=resume.id,
            description=f"Restored Version {version.version_number} for '{resume.title}'",
        )
    )
    db.commit()
    db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.get("/{resume_id}/export/pdf")
def export_pdf(
    resume_id: str,
    ats_safe: Optional[bool] = Query(None),
    paper_size: Optional[str] = Query(None, pattern="^(A4|Letter)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    use_ats = resume.ats_safe_mode if ats_safe is None else ats_safe
    use_paper = paper_size or resume.paper_size or "A4"

    pdf_bytes = generate_pdf_bytes(
        resume.content,
        template_id=resume.template_id,
        paper_size=use_paper,
        ats_safe_mode=use_ats,
        section_order=resume.section_order,
    )
    suffix = "_ATS" if use_ats else ""
    filename = _safe_filename(f"{resume.title}{suffix}", "pdf")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{resume_id}/export/docx")
def export_docx(
    resume_id: str,
    ats_safe: Optional[bool] = Query(None),
    paper_size: Optional[str] = Query(None, pattern="^(A4|Letter)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    resume = _get_owned_resume(db, resume_id, current_user.id)
    use_ats = resume.ats_safe_mode if ats_safe is None else ats_safe
    use_paper = paper_size or resume.paper_size or "A4"

    docx_bytes = generate_docx_bytes(
        resume.content,
        template_id=resume.template_id,
        paper_size=use_paper,
        ats_safe_mode=use_ats,
        section_order=resume.section_order,
    )
    filename = _safe_filename(resume.title, "docx")
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
