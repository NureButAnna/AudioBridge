import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, EmailStr, Field

from src.modules.auth.models import VerificationPurpose


def _normalize_email(value: object) -> object:
    return value.strip().lower() if isinstance(value, str) else value


def _check_password_complexity(value: str) -> str:
    if not re.search(r"[A-Z]", value):
        raise ValueError("Password must contain at least one uppercase letter")
    if not re.search(r"[a-z]", value):
        raise ValueError("Password must contain at least one lowercase letter")
    if not re.search(r"\d", value):
        raise ValueError("Password must contain at least one digit")
    return value


Email = Annotated[EmailStr, BeforeValidator(_normalize_email)]
NewPassword = Annotated[
    str,
    Field(min_length=8, max_length=72),
    AfterValidator(_check_password_complexity),
]
OTPCode = Annotated[
    str,
    Field(pattern=r"^\d{6}$", description="6-digit verification code"),
]


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    email: Email
    password: NewPassword


class LoginRequest(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=72)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"  # noqa: S105 - not a secret


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class VerifyEmailRequest(BaseModel):
    email: Email
    code: OTPCode


class ResendCodeRequest(BaseModel):
    email: Email
    purpose: VerificationPurpose = VerificationPurpose.REGISTRATION


class ForgotPasswordRequest(BaseModel):
    email: Email


class ResetPasswordRequest(BaseModel):
    email: Email
    code: OTPCode
    new_password: NewPassword
