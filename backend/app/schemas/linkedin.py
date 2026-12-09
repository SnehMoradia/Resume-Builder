from typing import List, Optional

from pydantic import BaseModel, Field

from app.schemas.resume import ResumeContent


class LinkedInUrlRequest(BaseModel):
    profile_url: str = Field(..., min_length=8, max_length=300)


class LinkedInPasteRequest(BaseModel):
    raw_text: str = Field(..., min_length=20, max_length=100_000)


class LinkedInImportResponse(BaseModel):
    status: str  # "success" | "partial" | "authwall_blocked" | "network_error"
    source: str  # "linkedin_pdf" | "linkedin_zip" | "linkedin_csv" | "linkedin_paste" | "linkedin_url" | "linkedin_oauth" | "generic_pdf"
    message: str
    imported_fields: List[str] = Field(default_factory=list)
    content: ResumeContent


class LinkedInOAuthStatusResponse(BaseModel):
    configured: bool
    authorize_url: Optional[str] = None
    message: str


class LinkedInOAuthExchangeRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=2048)
    redirect_uri: Optional[str] = None


class LinkedInPhotoUrlRequest(BaseModel):
    image_url: str = Field(..., min_length=8, max_length=2048)


class LinkedInPhotoResponse(BaseModel):
    profile_photo: str
    message: str
