from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from src.core.schemas import ORMModel


class UserResponse(ORMModel):
    id: int
    name: str
    email: EmailStr
    is_verified: bool
    storage_used_bytes: int
    created_at: datetime


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)


class StorageQuotaResponse(BaseModel):
    used_bytes: int
    quota_bytes: int
    available_bytes: int
