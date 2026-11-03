import secrets
import uuid
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Any

import bcrypt
import jwt

from src.core.config import settings


class TokenType(StrEnum):
    ACCESS = "access"
    REFRESH = "refresh"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def generate_otp_code(length: int = 6) -> str:
    return "".join(secrets.choice("0123456789") for _ in range(length))


def encode_jwt(payload: dict[str, Any], expires_delta: timedelta) -> str:
    now = datetime.now(UTC)
    to_encode = {
        **payload,
        "iat": now,
        "exp": now + expires_delta,
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(to_encode, settings.jwt_private_key, algorithm=settings.algorithm)


def decode_jwt(token: str) -> dict[str, Any]:
    """Raises ``jwt.InvalidTokenError`` (incl. ``ExpiredSignatureError``)."""
    return jwt.decode(token, settings.jwt_private_key, algorithms=[settings.algorithm])


def create_access_token(user_id: int) -> str:
    return encode_jwt(
        {"sub": str(user_id), "type": TokenType.ACCESS},
        timedelta(minutes=settings.access_token_expire_minutes),
    )


def create_refresh_token(user_id: int) -> str:
    return encode_jwt(
        {"sub": str(user_id), "type": TokenType.REFRESH},
        timedelta(days=settings.refresh_token_expire_days),
    )
