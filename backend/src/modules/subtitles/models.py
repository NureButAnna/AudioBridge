from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.base import Base, TimestampMixin
from src.core.enums import Language, str_enum_column

if TYPE_CHECKING:
    from src.modules.projects.models import Project


class SubtitleVersion(TimestampMixin, Base):
    __tablename__ = "subtitle_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    language: Mapped[Language] = mapped_column(
        str_enum_column(Language, "subtitle_language")
    )
    is_original: Mapped[bool] = mapped_column(default=False, server_default="false")
    is_ai_improved: Mapped[bool] = mapped_column(default=False, server_default="false")

    project: Mapped["Project"] = relationship(back_populates="subtitle_versions")
    segments: Mapped[list["SubtitleSegment"]] = relationship(
        back_populates="version",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="SubtitleSegment.position",
    )


class SubtitleSegment(Base):
    __tablename__ = "subtitle_segments"
    __table_args__ = (
        UniqueConstraint(
            "version_id", "position", name="uq_subtitle_segments_version_position"
        ),
        CheckConstraint("start_time_ms >= 0", name="start_non_negative"),
        CheckConstraint("end_time_ms > start_time_ms", name="end_after_start"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    version_id: Mapped[int] = mapped_column(
        ForeignKey("subtitle_versions.id", ondelete="CASCADE")
    )
    position: Mapped[int]
    start_time_ms: Mapped[int]
    end_time_ms: Mapped[int]
    text: Mapped[str] = mapped_column(Text)

    version: Mapped["SubtitleVersion"] = relationship(back_populates="segments")
