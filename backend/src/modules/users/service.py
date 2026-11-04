import logging

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.security import hash_password, verify_password
from src.modules.projects import crud as projects_crud
from src.modules.projects import storage
from src.modules.users import crud
from src.modules.users.exceptions import (
    EmailAlreadyInUseError,
    WrongCurrentPasswordError,
)
from src.modules.users.models import User
from src.modules.users.schemas import ChangePasswordRequest, UserUpdate

logger = logging.getLogger(__name__)


async def update_profile(session: AsyncSession, user: User, data: UserUpdate) -> User:
    values = data.model_dump(exclude_unset=True, exclude_none=True)
    if "email" in values:
        if values["email"] == user.email:
            del values["email"]
        elif await crud.email_taken_by_other(session, values["email"], user.id):
            raise EmailAlreadyInUseError
    if not values:
        return user

    for key, value in values.items():
        setattr(user, key, value)
    try:
        await session.commit()
    except IntegrityError as exc:  # concurrent update grabbed the same email
        await session.rollback()
        raise EmailAlreadyInUseError from exc
    await session.refresh(user)
    return user


async def change_password(
    session: AsyncSession, user: User, data: ChangePasswordRequest
) -> None:
    if not verify_password(data.current_password, user.password_hash):
        raise WrongCurrentPasswordError
    user.password_hash = hash_password(data.new_password)
    await session.commit()


async def delete_account(session: AsyncSession, user: User) -> None:
    user_id = user.id
    file_paths = await projects_crud.list_user_file_paths(session, user_id)
    await crud.delete_user(session, user_id)
    await session.commit()

    # Files are removed only after the DB commit succeeded.
    await storage.safe_delete_files(file_paths)
    await storage.remove_user_media_dir(user_id)
    logger.info("User %s deleted their account", user_id)
