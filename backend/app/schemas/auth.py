from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    full_name: str
    headline: str = ""
    target_role: str = ""
    default_template: str = "modern-professional"
    default_paper_size: str = "A4"
    preferred_ollama_model: str = "gemma3:4b"
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=160)
    headline: Optional[str] = Field(None, max_length=200)
    target_role: Optional[str] = Field(None, max_length=160)
    default_template: Optional[str] = Field(None, max_length=64)
    default_paper_size: Optional[str] = Field(None, pattern="^(A4|Letter)$")
    preferred_ollama_model: Optional[str] = Field(None, max_length=100)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
