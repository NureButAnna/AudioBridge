"""Single import point for all ORM models.

Models live inside their domain modules; importing them here registers every
table on ``Base.metadata`` (used by Alembic and by SQLAlchemy's mapper
configuration, which needs all related classes to be loaded).
"""

from src.core.base import Base
from src.modules.auth.models import VerificationCode
from src.modules.projects.models import Project
from src.modules.subtitles.models import SubtitleSegment, SubtitleVersion
from src.modules.users.models import User

__all__ = [
    "Base",
    "Project",
    "SubtitleSegment",
    "SubtitleVersion",
    "User",
    "VerificationCode",
]
