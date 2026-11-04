import logging
from pathlib import Path, PurePath

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.core.enums import Language
from src.modules.projects import crud, storage
from src.modules.projects.exceptions import (
    FileTooLargeHTTPError,
    InvalidMediaFileError,
    MediaFileMissingError,
    MediaTooLongError,
    ProjectBusyError,
    ProjectNotFoundError,
    StorageQuotaExceededError,
    UnsupportedFileFormatError,
)
from src.modules.projects.media import MediaProbeError, container_matches, probe_media
from src.modules.projects.models import (
    FileFormat,
    MediaType,
    Project,
    ProjectStatus,
)
from src.modules.projects.schemas import ProjectUpdate
from src.modules.users import crud as users_crud
from src.modules.users.models import User

logger = logging.getLogger(__name__)

ALLOWED_FORMATS = [f.value for f in FileFormat]

_STREAM_MEDIA_TYPES: dict[tuple[FileFormat, MediaType], str] = {
    (FileFormat.MP4, MediaType.VIDEO): "video/mp4",
    (FileFormat.MP4, MediaType.AUDIO): "audio/mp4",
    (FileFormat.MP3, MediaType.AUDIO): "audio/mpeg",
    (FileFormat.WAV, MediaType.AUDIO): "audio/wav",
}


def _detect_format(filename: str | None) -> FileFormat:
    suffix = PurePath(filename or "").suffix.lower().lstrip(".")
    try:
        return FileFormat(suffix)
    except ValueError:
        raise UnsupportedFileFormatError(ALLOWED_FORMATS) from None


def _default_title(filename: str | None) -> str:
    stem = PurePath(filename or "").stem.strip()
    return (stem or "Untitled project")[:255]


async def upload_project(
    session: AsyncSession,
    *,
    user: User,
    upload: UploadFile,
    source_language: Language,
    title: str | None,
) -> Project:
    file_format = _detect_format(upload.filename)

    remaining_quota = settings.user_storage_quota_bytes - user.storage_used_bytes
    if remaining_quota <= 0:
        raise StorageQuotaExceededError
    max_bytes = min(settings.max_upload_size_bytes, remaining_quota)

    try:
        path, size = await storage.save_upload(
            upload, user_id=user.id, extension=file_format.value, max_bytes=max_bytes
        )
    except storage.FileTooLargeError:
        if max_bytes < settings.max_upload_size_bytes:
            raise StorageQuotaExceededError from None
        raise FileTooLargeHTTPError(settings.max_upload_size_bytes) from None

    try:
        project = await _analyze_and_create(
            session,
            user=user,
            path=path,
            size=size,
            file_format=file_format,
            source_language=source_language,
            title=title or _default_title(upload.filename),
        )
    except BaseException:
        await session.rollback()
        await storage.delete_file(path)
        raise

    logger.info("User %s uploaded project %s (%s bytes)", user.id, project.id, size)
    return project


async def _analyze_and_create(
    session: AsyncSession,
    *,
    user: User,
    path: Path,
    size: int,
    file_format: FileFormat,
    source_language: Language,
    title: str,
) -> Project:
    if size == 0:
        raise InvalidMediaFileError("Uploaded file is empty")

    try:
        metadata = await probe_media(path)
    except MediaProbeError as exc:
        raise InvalidMediaFileError(str(exc)) from exc

    if not container_matches(metadata, file_format):
        raise InvalidMediaFileError(
            f"File content does not match the .{file_format.value} extension"
        )
    if metadata.duration_seconds > settings.max_media_duration_seconds:
        raise MediaTooLongError(settings.max_media_duration_seconds)

    project = await crud.create_project(
        session,
        user_id=user.id,
        title=title,
        file_path=str(path),
        file_format=file_format,
        media_type=metadata.media_type,
        file_size_bytes=size,
        duration_seconds=metadata.duration_seconds,
        sample_rate=metadata.sample_rate,
        has_audio_track=metadata.has_audio_track,
        source_language=source_language,
        status=ProjectStatus.UPLOADED,
    )
    await users_crud.change_storage_used(session, user.id, size)
    await session.commit()
    await session.refresh(project)
    return project


async def get_project(session: AsyncSession, *, user: User, project_id: int) -> Project:
    project = await crud.get_user_project(
        session, project_id=project_id, user_id=user.id
    )
    if project is None:
        raise ProjectNotFoundError
    return project


async def list_projects(
    session: AsyncSession,
    *,
    user: User,
    limit: int,
    offset: int,
    status: ProjectStatus | None,
) -> tuple[list[Project], int]:
    return await crud.list_user_projects(
        session, user_id=user.id, limit=limit, offset=offset, status=status
    )


async def update_project(
    session: AsyncSession, *, user: User, project_id: int, data: ProjectUpdate
) -> Project:
    project = await get_project(session, user=user, project_id=project_id)
    values = data.model_dump(exclude_unset=True, exclude_none=True)
    if not values:
        return project
    if "source_language" in values and project.status is ProjectStatus.PROCESSING:
        raise ProjectBusyError
    await crud.update_project(session, project, values)
    await session.commit()
    await session.refresh(project)
    return project


async def delete_project(session: AsyncSession, *, user: User, project_id: int) -> None:
    project = await get_project(session, user=user, project_id=project_id)
    if project.status is ProjectStatus.PROCESSING:
        raise ProjectBusyError

    file_path, size = project.file_path, project.file_size_bytes
    await crud.delete_project(session, project)
    await users_crud.change_storage_used(session, user.id, -size)
    await session.commit()

    await storage.safe_delete_file(file_path)


async def delete_all_projects(session: AsyncSession, *, user: User) -> int:
    file_paths = await crud.list_user_file_paths(session, user.id)
    deleted = await crud.delete_all_user_projects(session, user.id)
    await users_crud.reset_storage_used(session, user.id)
    await session.commit()

    await storage.safe_delete_files(file_paths)
    logger.info("User %s deleted all projects (%d)", user.id, deleted)
    return deleted


async def get_stream_target(
    session: AsyncSession, *, user: User, project_id: int
) -> tuple[Path, str]:
    """Returns (file path, media type) for an existing media file."""
    project = await get_project(session, user=user, project_id=project_id)
    path = await storage.resolve_existing_file(project.file_path)
    if path is None:
        logger.warning("Project %s: media file is missing on disk", project.id)
        raise MediaFileMissingError
    media_type = _STREAM_MEDIA_TYPES.get(
        (project.file_format, project.media_type), "application/octet-stream"
    )
    return path, media_type
