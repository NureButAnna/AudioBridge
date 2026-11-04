from typing import Annotated

import jwt
from fastapi import Depends, Query
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.db_helper import SessionDep
from src.core.security import TokenType, decode_jwt
from src.modules.auth.exceptions import EmailNotVerifiedError, InvalidTokenError
from src.modules.users import crud as users_crud
from src.modules.users.models import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="/auth/token", auto_error=False)


async def _user_from_token(token: str, session: AsyncSession) -> User:
    try:
        payload = decode_jwt(token)
    except jwt.ExpiredSignatureError as exc:
        raise InvalidTokenError("Access token has expired") from exc
    except jwt.InvalidTokenError as exc:
        raise InvalidTokenError from exc

    if payload.get("type") != TokenType.ACCESS:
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
    return user


async def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    session: SessionDep,
) -> User:
    return await _user_from_token(token, session)


async def get_current_user_for_media(
    session: SessionDep,
    header_token: Annotated[str | None, Depends(oauth2_scheme_optional)],
    access_token: Annotated[
        str | None,
        Query(description="Access token for <video>/<audio> tags (no headers)"),
    ] = None,
) -> User:
    token = header_token or access_token
    if not token:
        raise InvalidTokenError("Not authenticated")
    return await _user_from_token(token, session)


CurrentUser = Annotated[User, Depends(get_current_user)]
MediaUser = Annotated[User, Depends(get_current_user_for_media)]
