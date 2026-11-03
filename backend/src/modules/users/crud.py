from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.users.models import User


async def get_user_by_id(session: AsyncSession, user_id: int) -> User | None:
    return await session.get(User, user_id)


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    return await session.scalar(select(User).where(User.email == email))


async def create_user(
    session: AsyncSession, *, name: str, email: str, password_hash: str
) -> User:
    user = User(name=name, email=email, password_hash=password_hash)
    session.add(user)
    await session.flush()
    return user


async def change_storage_used(session: AsyncSession, user_id: int, delta: int) -> None:
    """Atomically adjust the user's storage counter (clamped at zero)."""
    await session.execute(
        update(User)
        .where(User.id == user_id)
        .values(storage_used_bytes=func.greatest(User.storage_used_bytes + delta, 0))
    )
