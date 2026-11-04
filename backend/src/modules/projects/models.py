from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.base import Base, TimestampMixin
from src.core.enums import Language, str_enum_column

if TYPE_CHECKING:
    from src.modules.subtitles.models import SubtitleVersion
    from src.modules.users.models import User


class FileFormat(StrEnum):
    MP4 = "mp4"
    MP3 = "mp3"
    WAV = "wav"


class MediaType(StrEnum):
    VIDEO = "video"
    AUDIO = "audio"


class ProjectStatus(StrEnum):
    UPLOADED = "uploaded"
    PROCESSING = "processing"
    READY = "ready"
    ERROR = "error"
    CANCELLED = "cancelled"


class ProcessingStep(StrEnum):
    QUEUED = "queued"
    TRANSCRIBING = "transcribing"
    SAVING = "saving"


class Project(TimestampMixin, Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(255))

    file_path: Mapped[str] = mapped_column(String(1024))
    file_format: Mapped[FileFormat] = mapped_column(
        str_enum_column(FileFormat, "file_format")
    )
    media_type: Mapped[MediaType] = mapped_column(
        str_enum_column(MediaType, "media_type")
    )
    file_size_bytes: Mapped[int] = mapped_column(BigInteger)
    duration_seconds: Mapped[float] = mapped_column(Float)
    sample_rate: Mapped[int | None] = mapped_column(Integer)
    has_audio_track: Mapped[bool]

    source_language: Mapped[Language] = mapped_column(
        str_enum_column(Language, "source_language")
    )
    status: Mapped[ProjectStatus] = mapped_column(
        str_enum_column(ProjectStatus, "project_status"),
        default=ProjectStatus.UPLOADED,
        server_default=ProjectStatus.UPLOADED.value,
        index=True,
    )
    processing_step: Mapped[str | None] = mapped_column(String(100))
    ai_summary: Mapped[str | None] = mapped_column(Text)

    user: Mapped["User"] = relationship(
        "User",
        back_populates="projects",
    )
    subtitle_versions: Mapped[list["SubtitleVersion"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
