import logging
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.core.security import (
    TokenType,
    create_access_token,
    create_refresh_token,
    decode_jwt,
    hash_password,
    verify_password,
)
from src.modules.auth import crud as auth_crud
from src.modules.auth.exceptions import (
    EmailAlreadyRegisteredError,
    EmailNotVerifiedError,
    InvalidCredentialsError,
    InvalidTokenError,
    InvalidVerificationCodeError,
)
from src.modules.auth.models import VerificationPurpose
from src.modules.auth.notifications import send_verification_code
from src.modules.auth.schemas import (
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailRequest,
)
from src.modules.users import crud as users_crud
from src.modules.users.models import User

logger = logging.getLogger(__name__)

# Used to keep login timing constant when the email does not exist.
_DUMMY_PASSWORD_HASH = hash_password("timing-attack-protection")


def _code_ttl() -> timedelta:
    return timedelta(minutes=settings.verification_code_ttl_minutes)


def _issue_tokens(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id),
    )


async def _issue_and_send_code(
    session: AsyncSession, user: User, purpose: VerificationPurpose
) -> None:
    verification = await auth_crud.create_verification_code(
        session, user_id=user.id, purpose=purpose, ttl=_code_ttl()
    )
    await session.commit()
    await send_verification_code(user.email, verification.code, purpose)


async def _consume_code(
    session: AsyncSession, user: User, purpose: VerificationPurpose, code: str
) -> None:
    """Validate the code and delete it. Raises on mismatch/expiry."""
    verification = await auth_crud.get_latest_verification_code(
        session, user_id=user.id, purpose=purpose
    )
    if verification is None or not secrets.compare_digest(verification.code, code):
        raise InvalidVerificationCodeError
    if verification.expires_at <= datetime.now(UTC):
        await auth_crud.delete_verification_codes(
            session, user_id=user.id, purpose=purpose
        )
        await session.commit()
        raise InvalidVerificationCodeError
    await auth_crud.delete_verification_codes(session, user_id=user.id, purpose=purpose)


async def register(session: AsyncSession, data: RegisterRequest) -> User:
    if await users_crud.get_user_by_email(session, data.email):
        raise EmailAlreadyRegisteredError
    try:
        user = await users_crud.create_user(
            session,
            name=data.name,
            email=data.email,
            password_hash=hash_password(data.password),
        )
    except IntegrityError as exc:
        await session.rollback()
        raise EmailAlreadyRegisteredError from exc

    await _issue_and_send_code(session, user, VerificationPurpose.REGISTRATION)
    await session.refresh(user)
    return user


async def verify_email(session: AsyncSession, data: VerifyEmailRequest) -> User:
    user = await users_crud.get_user_by_email(session, data.email)
    if user is None:
        raise InvalidVerificationCodeError
    if user.is_verified:
        return user

    await _consume_code(session, user, VerificationPurpose.REGISTRATION, data.code)
    user.is_verified = True
    await session.commit()
    await session.refresh(user)
    return user


async def resend_code(
    session: AsyncSession, email: str, purpose: VerificationPurpose
) -> None:
    """Silently no-op for unknown emails to avoid account enumeration."""
    user = await users_crud.get_user_by_email(session, email)
    if user is None:
        return
    if purpose is VerificationPurpose.REGISTRATION and user.is_verified:
        return
    await _issue_and_send_code(session, user, purpose)


async def authenticate(session: AsyncSession, data: LoginRequest) -> TokenResponse:
    user = await users_crud.get_user_by_email(session, data.email)
    if user is None:
        verify_password(data.password, _DUMMY_PASSWORD_HASH)
        raise InvalidCredentialsError
    if not verify_password(data.password, user.password_hash):
        raise InvalidCredentialsError
    if not user.is_verified:
        raise EmailNotVerifiedError
    return _issue_tokens(user)


async def refresh_tokens(session: AsyncSession, refresh_token: str) -> TokenResponse:
    try:
        payload = decode_jwt(refresh_token)
    except jwt.ExpiredSignatureError as exc:
        raise InvalidTokenError("Refresh token has expired") from exc
    except jwt.InvalidTokenError as exc:
        raise InvalidTokenError from exc

    if payload.get("type") != TokenType.REFRESH:
        raise InvalidTokenError("Invalid token type")

    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise InvalidTokenError from exc

    user = await users_crud.get_user_by_id(session, user_id)
    if user is None:
        raise InvalidTokenError
    if not user.is_verified:
        raise EmailNotVerifiedError
    return _issue_tokens(user)


async def request_password_reset(session: AsyncSession, email: str) -> None:
    user = await users_crud.get_user_by_email(session, email)
    if user is None:
        logger.info("Password reset requested for unknown email")
        return
    await _issue_and_send_code(session, user, VerificationPurpose.PASSWORD_RESET)


async def reset_password(session: AsyncSession, data: ResetPasswordRequest) -> None:
    user = await users_crud.get_user_by_email(session, data.email)
    if user is None:
        raise InvalidVerificationCodeError

    await _consume_code(session, user, VerificationPurpose.PASSWORD_RESET, data.code)
    user.password_hash = hash_password(data.new_password)
    # Receiving the reset code proves ownership of the mailbox.
    user.is_verified = True
    await session.commit()
