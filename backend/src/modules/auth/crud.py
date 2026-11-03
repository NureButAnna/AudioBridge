from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.security import generate_otp_code
from src.modules.auth.models import VerificationCode, VerificationPurpose


async def create_verification_code(
    session: AsyncSession,
    *,
    user_id: int,
    purpose: VerificationPurpose,
    ttl: timedelta,
) -> VerificationCode:
    """Issue a fresh code, invalidating previous ones for the same purpose."""
    await delete_verification_codes(session, user_id=user_id, purpose=purpose)
    verification = VerificationCode(
        user_id=user_id,
        code=generate_otp_code(),
        purpose=purpose,
        expires_at=datetime.now(UTC) + ttl,
    )
    session.add(verification)
    await session.flush()
    return verification


async def get_latest_verification_code(
    session: AsyncSession, *, user_id: int, purpose: VerificationPurpose
) -> VerificationCode | None:
    return await session.scalar(
        select(VerificationCode)
        .where(
            VerificationCode.user_id == user_id,
            VerificationCode.purpose == purpose,
        )
        .order_by(VerificationCode.created_at.desc())
        .limit(1)
    )


async def delete_verification_codes(
    session: AsyncSession, *, user_id: int, purpose: VerificationPurpose
) -> None:
    await session.execute(
        delete(VerificationCode).where(
            VerificationCode.user_id == user_id,
            VerificationCode.purpose == purpose,
        )
    )
