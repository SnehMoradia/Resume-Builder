from urllib.parse import urlencode

from fastapi import APIRouter, File, HTTPException, UploadFile, status

from app.core.config import get_settings
from app.schemas.linkedin import (
    LinkedInImportResponse,
    LinkedInOAuthExchangeRequest,
    LinkedInOAuthStatusResponse,
    LinkedInPasteRequest,
    LinkedInPhotoResponse,
    LinkedInPhotoUrlRequest,
    LinkedInUrlRequest,
)
from app.schemas.resume import ResumeContent
from app.services.linkedin_importer import (
    exchange_linkedin_oauth_code,
    fetch_photo_from_url,
    fetch_public_linkedin_url,
    parse_linkedin_pasted_text,
    parse_linkedin_pdf,
    parse_linkedin_zip_or_csv,
)

router = APIRouter(prefix="/linkedin", tags=["LinkedIn Import"])


def _summarize_imported_fields(content: ResumeContent) -> list[str]:
    fields: list[str] = []
    p = content.personal_info
    if p.full_name:
        fields.append("full_name")
    if p.target_title:
        fields.append("target_title")
    if p.email:
        fields.append("email")
    if p.phone:
        fields.append("phone")
    if p.location:
        fields.append("location")
    if p.linkedin:
        fields.append("linkedin")
    if p.github:
        fields.append("github")
    if p.portfolio or p.website:
        fields.append("website")
    if p.profile_photo:
        fields.append("profile_photo")
    if content.professional_summary:
        fields.append("professional_summary")
    if content.work_experience:
        fields.append(f"experience ({len(content.work_experience)})")
    if content.education:
        fields.append(f"education ({len(content.education)})")
    total_skills = sum(len(c.skills) for c in content.technical_skills)
    if total_skills:
        fields.append(f"skills ({total_skills})")
    if content.projects:
        fields.append(f"projects ({len(content.projects)})")
    if content.certifications:
        fields.append(f"certifications ({len(content.certifications)})")
    return fields


@router.post("/import-url", response_model=LinkedInImportResponse)
async def import_from_linkedin_url(payload: LinkedInUrlRequest) -> LinkedInImportResponse:
    try:
        res = await fetch_public_linkedin_url(payload.profile_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    return LinkedInImportResponse(
        status=res["status"],
        source="linkedin_url",
        message=res["message"],
        imported_fields=res["imported_fields"],
        content=res["content"],
    )


@router.post("/import-file", response_model=LinkedInImportResponse)
async def import_from_linkedin_file(file: UploadFile = File(...)) -> LinkedInImportResponse:
    settings = get_settings()
    filename = (file.filename or "linkedin_export").strip()
    low = filename.lower()
    if not low.endswith((".pdf", ".zip", ".csv")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Upload a LinkedIn Profile PDF (.pdf), Data Export (.zip), or CSV (.csv).",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB size limit.",
        )

    try:
        if low.endswith(".pdf"):
            content, source = parse_linkedin_pdf(raw_bytes)
        else:
            content = parse_linkedin_zip_or_csv(raw_bytes, filename)
            source = "linkedin_zip" if low.endswith(".zip") else "linkedin_csv"
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not parse LinkedIn export: {exc}",
        ) from exc

    imported_fields = _summarize_imported_fields(content)
    if not imported_fields:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No structured profile data was found in this file.",
        )

    label = "LinkedIn Profile PDF" if source == "linkedin_pdf" else ("LinkedIn Data Export" if "zip" in source or "csv" in source else "Resume PDF")
    return LinkedInImportResponse(
        status="success",
        source=source,
        message=f"Imported {len(imported_fields)} field group(s) from {label}. Review and download anytime.",
        imported_fields=imported_fields,
        content=content,
    )


@router.post("/import-text", response_model=LinkedInImportResponse)
def import_from_linkedin_paste(payload: LinkedInPasteRequest) -> LinkedInImportResponse:
    content = parse_linkedin_pasted_text(payload.raw_text)
    imported_fields = _summarize_imported_fields(content)
    if not imported_fields:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not recognize LinkedIn profile sections from the pasted text.",
        )
    return LinkedInImportResponse(
        status="success",
        source="linkedin_paste",
        message=f"Extracted {len(imported_fields)} field group(s) from pasted LinkedIn profile text.",
        imported_fields=imported_fields,
        content=content,
    )


@router.get("/oauth/status", response_model=LinkedInOAuthStatusResponse)
def linkedin_oauth_status() -> LinkedInOAuthStatusResponse:
    settings = get_settings()
    if not settings.LINKEDIN_CLIENT_ID or not settings.LINKEDIN_CLIENT_SECRET:
        return LinkedInOAuthStatusResponse(
            configured=False,
            authorize_url=None,
            message=(
                "LinkedIn OAuth requires LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in backend .env. "
                "Even with OpenID Connect, LinkedIn only exposes basic name, email, and photo—use 'Save to PDF' or Data Export (.zip) for full experience & skills."
            ),
        )
    params = urlencode(
        {
            "response_type": "code",
            "client_id": settings.LINKEDIN_CLIENT_ID,
            "redirect_uri": settings.LINKEDIN_REDIRECT_URI,
            "scope": "openid profile email",
        }
    )
    return LinkedInOAuthStatusResponse(
        configured=True,
        authorize_url=f"https://www.linkedin.com/oauth/v2/authorization?{params}",
        message="Official LinkedIn Sign-In (OpenID Connect) is configured.",
    )


@router.post("/oauth/exchange", response_model=LinkedInImportResponse)
async def linkedin_oauth_exchange(payload: LinkedInOAuthExchangeRequest) -> LinkedInImportResponse:
    settings = get_settings()
    if not settings.LINKEDIN_CLIENT_ID or not settings.LINKEDIN_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="LinkedIn OAuth is not configured on this server.",
        )
    try:
        content = await exchange_linkedin_oauth_code(
            code=payload.code,
            client_id=settings.LINKEDIN_CLIENT_ID,
            client_secret=settings.LINKEDIN_CLIENT_SECRET,
            redirect_uri=payload.redirect_uri or settings.LINKEDIN_REDIRECT_URI,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"LinkedIn OAuth exchange failed: {exc}",
        ) from exc

    return LinkedInImportResponse(
        status="partial",
        source="linkedin_oauth",
        message="Imported verified Name, Email, and Profile Photo from LinkedIn OpenID Connect.",
        imported_fields=_summarize_imported_fields(content),
        content=content,
    )


@router.post("/import-photo-url", response_model=LinkedInPhotoResponse)
async def import_photo_from_url(payload: LinkedInPhotoUrlRequest) -> LinkedInPhotoResponse:
    try:
        data_url = await fetch_photo_from_url(payload.image_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return LinkedInPhotoResponse(
        profile_photo=data_url,
        message="Profile photo imported successfully.",
    )
