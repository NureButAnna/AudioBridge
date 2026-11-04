import logging
import math
import re
from collections.abc import Awaitable
from urllib.parse import quote

from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.enums import Language
from src.modules.projects import service as projects_service
from src.modules.projects.models import ProcessingStep, Project, ProjectStatus
from src.modules.subtitles import crud, exporters
from src.modules.subtitles.ai.base import AIServiceError, BaseAIService
from src.modules.subtitles.exceptions import (
    AIServiceNotImplementedError,
    AIServiceUnavailableError,
    GenerationInProgressError,
    NoAudioTrackError,
    NotProcessingError,
    OriginalVersionMissingError,
    SameLanguageTranslationError,
    SubtitleVersionNotFoundError,
)
from src.modules.subtitles.models import SubtitleVersion
from src.modules.subtitles.schemas import (
    ExportFormat,
    GenerateSubtitlesRequest,
    SegmentData,
    SegmentsBulkUpdate,
)
from src.modules.users.models import User

logger = logging.getLogger(__name__)


def media_duration_ms(project: Project) -> int:
    return math.ceil(project.duration_seconds * 1000)


def fit_segments_to_duration(
    segments: list[SegmentData], max_end_ms: int
) -> list[SegmentData]:
    """Sort, clamp to the media duration and drop overlaps/empty segments."""
    fitted: list[SegmentData] = []
    cursor = 0
    for seg in sorted(segments, key=lambda s: s.start_time_ms):
        start = max(seg.start_time_ms, cursor)
        end = min(seg.end_time_ms, max_end_ms)
        if end <= start:
            continue
        fitted.append(SegmentData(start_time_ms=start, end_time_ms=end, text=seg.text))
        cursor = end
    return fitted


async def _call_ai[T](call: Awaitable[T]) -> T:
    try:
        return await call
    except NotImplementedError as exc:
        raise AIServiceNotImplementedError from exc
    except AIServiceError as exc:
        logger.warning("AI service error: %s", exc)
        raise AIServiceUnavailableError(str(exc)) from exc


async def _get_version(
    session: AsyncSession, *, user: User, project_id: int, version_id: int
) -> tuple[Project, SubtitleVersion]:
    project = await projects_service.get_project(
        session, user=user, project_id=project_id
    )
    version = await crud.get_project_version(
        session, project_id=project.id, version_id=version_id
    )
    if version is None:
        raise SubtitleVersionNotFoundError
    return project, version


async def _reload(session: AsyncSession, version: SubtitleVersion) -> SubtitleVersion:
    reloaded = await crud.get_project_version(
        session, project_id=version.project_id, version_id=version.id
    )
    if reloaded is None:  # pragma: no cover - deleted concurrently
        raise SubtitleVersionNotFoundError
    return reloaded


async def start_generation(
    session: AsyncSession,
    *,
    user: User,
    project_id: int,
    data: GenerateSubtitlesRequest,
) -> Project:
    """Mark the project as queued; the transcription itself runs in background."""
    project = await projects_service.get_project(
        session, user=user, project_id=project_id
    )
    if not project.has_audio_track:
        raise NoAudioTrackError

    values: dict[str, object] = {
        "status": ProjectStatus.PROCESSING,
        "processing_step": ProcessingStep.QUEUED.value,
    }
    if data.language is not None:
        values["source_language"] = data.language

    # Conditional update guards against two concurrent /generate calls.
    claimed = await session.scalar(
        update(Project)
        .where(Project.id == project.id, Project.status != ProjectStatus.PROCESSING)
        .values(**values)
        .returning(Project.id)
    )
    if claimed is None:
        raise GenerationInProgressError
    await session.commit()
    await session.refresh(project)
    return project


async def cancel_generation(
    session: AsyncSession, *, user: User, project_id: int
) -> Project:
    project = await projects_service.get_project(
        session, user=user, project_id=project_id
    )
    cancelled = await session.scalar(
        update(Project)
        .where(Project.id == project.id, Project.status == ProjectStatus.PROCESSING)
        .values(status=ProjectStatus.CANCELLED, processing_step=None)
        .returning(Project.id)
    )
    if cancelled is None:
        raise NotProcessingError
    await session.commit()
    await session.refresh(project)
    return project


async def list_versions(
    session: AsyncSession, *, user: User, project_id: int
) -> list[SubtitleVersion]:
    project = await projects_service.get_project(
        session, user=user, project_id=project_id
    )
    return await crud.list_project_versions(session, project.id)


async def get_version(
    session: AsyncSession, *, user: User, project_id: int, version_id: int
) -> SubtitleVersion:
    _, version = await _get_version(
        session, user=user, project_id=project_id, version_id=version_id
    )
    return version


async def improve_version(
    session: AsyncSession,
    *,
    user: User,
    project_id: int,
    version_id: int,
    ai: BaseAIService,
) -> SubtitleVersion:
    _, version = await _get_version(
        session, user=user, project_id=project_id, version_id=version_id
    )
    if not version.segments:
        return version

    source = [
        SegmentData.model_validate(s, from_attributes=True) for s in version.segments
    ]
    improved = await _call_ai(ai.improve_text(source))
    if len(improved) != len(source):
        raise AIServiceUnavailableError("AI returned a different number of segments")

    await crud.update_segment_texts(session, version, [s.text for s in improved])
    version.is_ai_improved = True
    await session.commit()
    return await _reload(session, version)


async def translate_project(
    session: AsyncSession,
    *,
    user: User,
    project_id: int,
    target_lang: Language,
    ai: BaseAIService,
) -> SubtitleVersion:
    project = await projects_service.get_project(
        session, user=user, project_id=project_id
    )
    original = await crud.get_original_version(session, project.id)
    if original is None:
        raise OriginalVersionMissingError
    if original.language == target_lang:
        raise SameLanguageTranslationError

    source = [
        SegmentData.model_validate(s, from_attributes=True) for s in original.segments
    ]
    translated = (
        await _call_ai(ai.translate_text(source, target_lang.value)) if source else []
    )
    if len(translated) != len(source):
        raise AIServiceUnavailableError("AI returned a different number of segments")

    # Keep the original timings regardless of what the AI returned.
    segments = [
        SegmentData(
            start_time_ms=src.start_time_ms, end_time_ms=src.end_time_ms, text=t.text
        )
        for src, t in zip(source, translated, strict=True)
    ]

    # Re-translating into the same language replaces the previous translation.
    await crud.delete_versions(
        session, project_id=project.id, is_original=False, language=target_lang
    )
    version = await crud.create_version(
        session,
        project_id=project.id,
        language=target_lang,
        is_original=False,
        segments=segments,
    )
    await session.commit()
    return await _reload(session, version)


async def replace_segments(
    session: AsyncSession,
    *,
    user: User,
    project_id: int,
    version_id: int,
    data: SegmentsBulkUpdate,
) -> SubtitleVersion:
    project, version = await _get_version(
        session, user=user, project_id=project_id, version_id=version_id
    )
    try:
        validated = SegmentsBulkUpdate.model_validate(
            data.model_dump(), context={"max_end_ms": media_duration_ms(project)}
        )
    except ValidationError as exc:
        errors = [
            {**err, "loc": ("body", *err["loc"])}
            for err in exc.errors(include_url=False, include_context=False)
        ]
        raise RequestValidationError(errors) from exc

    await crud.replace_segments(session, version, validated.segments)
    await session.commit()
    return await _reload(session, version)


def _safe_filename(title: str) -> str:
    name = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', "_", title).strip(" ._")
    return name[:150] or "subtitles"


def content_disposition(stem: str, suffix: str) -> str:
    """RFC 6266 header: ASCII fallback plus the UTF-8 name for modern clients."""
    ascii_stem = re.sub(r"[^A-Za-z0-9_-]+", "_", stem).strip("_") or "subtitles"
    return (
        f'attachment; filename="{ascii_stem}{suffix}"; '
        f"filename*=UTF-8''{quote(stem + suffix)}"
    )


async def export_version(
    session: AsyncSession,
    *,
    user: User,
    project_id: int,
    version_id: int,
    export_format: ExportFormat,
) -> tuple[bytes, str, str]:
    """Returns (content, media_type, content_disposition)."""
    project, version = await _get_version(
        session, user=user, project_id=project_id, version_id=version_id
    )
    content = exporters.render(version.segments, export_format)
    disposition = content_disposition(
        _safe_filename(project.title), f".{version.language.value}.{export_format}"
    )
    return content, exporters.MEDIA_TYPES[export_format], disposition
