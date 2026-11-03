from typing import Annotated

from fastapi import APIRouter, Depends, Request, status
from fastapi.security import OAuth2PasswordRequestForm

from src.core.db_helper import SessionDep
from src.core.rate_limit import limiter
from src.core.schemas import MessageResponse
from src.modules.auth import service
from src.modules.auth.dependencies import CurrentUser
from src.modules.auth.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    ResendCodeRequest,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailRequest,
)
from src.modules.users.schemas import UserResponse

router = APIRouter(prefix="/auth", tags=["Auth"])

_CODE_SENT_MESSAGE = "If the account exists, a verification code has been sent."


@router.post(
    "/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED
)
@limiter.limit("5/minute")
async def register(
    request: Request, data: RegisterRequest, session: SessionDep
) -> UserResponse:
    user = await service.register(session, data)
    return UserResponse.model_validate(user)


@router.post("/verify-email", response_model=UserResponse)
@limiter.limit("10/minute")
async def verify_email(
    request: Request, data: VerifyEmailRequest, session: SessionDep
) -> UserResponse:
    user = await service.verify_email(session, data)
    return UserResponse.model_validate(user)


@router.post("/resend-code", response_model=MessageResponse)
@limiter.limit("3/minute")
async def resend_code(
    request: Request, data: ResendCodeRequest, session: SessionDep
) -> MessageResponse:
    await service.resend_code(session, data.email, data.purpose)
    return MessageResponse(message=_CODE_SENT_MESSAGE)


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(
    request: Request, data: LoginRequest, session: SessionDep
) -> TokenResponse:
    return await service.authenticate(session, data)


@router.post("/token", response_model=TokenResponse, include_in_schema=False)
@limiter.limit("10/minute")
async def login_oauth2_form(
    request: Request,
    form: Annotated[OAuth2PasswordRequestForm, Depends()],
    session: SessionDep,
) -> TokenResponse:
    """OAuth2 password flow used by the Swagger UI "Authorize" button."""
    data = LoginRequest(email=form.username, password=form.password)
    return await service.authenticate(session, data)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(data: RefreshTokenRequest, session: SessionDep) -> TokenResponse:
    return await service.refresh_tokens(session, data.refresh_token)


@router.post("/forgot-password", response_model=MessageResponse)
@limiter.limit("3/minute")
async def forgot_password(
    request: Request, data: ForgotPasswordRequest, session: SessionDep
) -> MessageResponse:
    await service.request_password_reset(session, data.email)
    return MessageResponse(message=_CODE_SENT_MESSAGE)


@router.post("/reset-password", response_model=MessageResponse)
@limiter.limit("5/minute")
async def reset_password(
    request: Request, data: ResetPasswordRequest, session: SessionDep
) -> MessageResponse:
    await service.reset_password(session, data)
    return MessageResponse(message="Password has been changed successfully.")


@router.get("/me", response_model=UserResponse)
async def me(user: CurrentUser) -> UserResponse:
    return UserResponse.model_validate(user)
