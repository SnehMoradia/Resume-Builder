from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
PDF_MAGIC = b"%PDF"
DOCX_MAGIC = b"PK\x03\x04"


async def validate_resume_upload(file: UploadFile) -> Tuple[str, str, bytes]:
    """Validate uploaded resume file extension, size limit, and magic bytes."""
    settings = get_settings()
    filename = Path(file.filename or "resume").name
    ext = Path(filename).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload a PDF (.pdf) or Word (.docx) file.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    if ext == ".pdf" and not content[:8].lstrip().startswith(PDF_MAGIC):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file signature. Please upload a genuine PDF document.",
        )

    if ext == ".docx" and not content.startswith(DOCX_MAGIC):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid DOCX file signature. Please upload a valid .docx Word document.",
        )

    return filename, ext, content
