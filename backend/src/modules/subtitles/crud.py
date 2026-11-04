from collections.abc import Sequence

from sqlalchemy import Select, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.core.enums import Language
from src.modules.subtitles.models import SubtitleSegment, SubtitleVersion
from src.modules.subtitles.schemas import SegmentData


def _with_segments() -> Select[tuple[SubtitleVersion]]:
    return (
        select(SubtitleVersion)
        .options(selectinload(SubtitleVersion.segments))
        .execution_options(populate_existing=True)
    )


async def list_project_versions(
    session: AsyncSession, project_id: int
) -> list[SubtitleVersion]:
    result = await session.scalars(
        select(SubtitleVersion)
        .where(SubtitleVersion.project_id == project_id)
        .order_by(SubtitleVersion.is_original.desc(), SubtitleVersion.id)
    )
    return list(result)


async def get_project_version(
    session: AsyncSession, *, project_id: int, version_id: int
) -> SubtitleVersion | None:
    """Fetch a version (with segments) scoped to its project."""
    return await session.scalar(
        _with_segments().where(
            SubtitleVersion.id == version_id,
            SubtitleVersion.project_id == project_id,
        )
    )


async def get_original_version(
    session: AsyncSession, project_id: int
) -> SubtitleVersion | None:
    return await session.scalar(
        _with_segments()
        .where(
            SubtitleVersion.project_id == project_id,
            SubtitleVersion.is_original.is_(True),
        )
        .order_by(SubtitleVersion.id.desc())
        .limit(1)
    )


async def delete_versions(
    session: AsyncSession,
    *,
    project_id: int,
    is_original: bool,
    language: Language | None = None,
) -> None:
    conditions = [
        SubtitleVersion.project_id == project_id,
        SubtitleVersion.is_original.is_(is_original),
    ]
    if language is not None:
        conditions.append(SubtitleVersion.language == language)
    await session.execute(delete(SubtitleVersion).where(*conditions))


def _build_segments(
    version_id: int, segments: Sequence[SegmentData]
) -> list[SubtitleSegment]:
    return [
        SubtitleSegment(
            version_id=version_id,
            position=position,
            start_time_ms=s.start_time_ms,
            end_time_ms=s.end_time_ms,
            text=s.text,
        )
        for position, s in enumerate(segments)
    ]


async def create_version(
    session: AsyncSession,
    *,
    project_id: int,
    language: Language,
    is_original: bool,
    segments: Sequence[SegmentData],
    is_ai_improved: bool = False,
) -> SubtitleVersion:
    version = SubtitleVersion(
        project_id=project_id,
        language=language,
        is_original=is_original,
        is_ai_improved=is_ai_improved,
    )
    session.add(version)
    await session.flush()
    session.add_all(_build_segments(version.id, segments))
    await session.flush()
    return version


async def replace_segments(
    session: AsyncSession, version: SubtitleVersion, segments: Sequence[SegmentData]
) -> None:
    await session.execute(
        delete(SubtitleSegment).where(SubtitleSegment.version_id == version.id)
    )
    session.add_all(_build_segments(version.id, segments))
    version.updated_at = func.now()
    await session.flush()


async def update_segment_texts(
    session: AsyncSession, version: SubtitleVersion, texts: Sequence[str]
) -> None:
    for segment, text in zip(version.segments, texts, strict=True):
        segment.text = text
    version.updated_at = func.now()
    await session.flush()
