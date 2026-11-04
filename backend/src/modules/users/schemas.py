from datetime import datetime
from typing import Self

from pydantic import BaseModel, EmailStr, Field, model_validator

from src.core.schemas import ORMModel
from src.modules.auth.schemas import Email, NewPassword


class UserResponse(ORMModel):
    id: int
    name: str
    email: EmailStr
    is_verified: bool
    storage_used_bytes: int
    created_at: datetime


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    email: Email | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: NewPassword

    @model_validator(mode="after")
    def check_passwords_differ(self) -> Self:
        if self.current_password == self.new_password:
            raise ValueError("New password must differ from the current one")
        return self


class StorageQuotaResponse(BaseModel):
    used_bytes: int
    quota_bytes: int
    available_bytes: int
