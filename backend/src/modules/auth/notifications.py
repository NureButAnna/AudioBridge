import logging

from src.modules.auth.models import VerificationPurpose

logger = logging.getLogger(__name__)


async def send_verification_code(
    email: str, code: str, purpose: VerificationPurpose
) -> None:
    """Deliver a verification code to the user.

    TODO: replace with a real SMTP/email-provider integration. Until then the
    code is only written to the application log.
    """
    logger.info(
        "[MOCK EMAIL] to=%s purpose=%s code=%s",
        email,
        purpose.value,
        code,
    )
