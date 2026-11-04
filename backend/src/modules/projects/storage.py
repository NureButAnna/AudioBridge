"""Local filesystem storage for uploaded media."""

import asyncio
import logging
import shutil
import uuid
from pathlib import Path

import anyio
from fastapi import UploadFile

from src.core.config import settings

logger = logging.getLogger(__name__)

CHUNK_SIZE = 1024 * 1024


class FileTooLargeError(Exception):
    pass


def user_media_dir(user_id: int) -> Path:
    return settings.media_dir / str(user_id)


async def save_upload(
    upload: UploadFile, *, user_id: int, extension: str, max_bytes: int
) -> tuple[Path, int]:
    """Stream the upload to disk, aborting once ``max_bytes`` is exceeded.

    Returns the absolute path and the number of bytes written.
    """
    directory = anyio.Path(user_media_dir(user_id))
    await directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{uuid.uuid4().hex}.{extension}"

    written = 0
    try:
        async with await anyio.open_file(path, "wb") as out:
            while chunk := await upload.read(CHUNK_SIZE):
                written += len(chunk)
                if written > max_bytes:
                    raise FileTooLargeError
                await out.write(chunk)
    except BaseException:
        await path.unlink(missing_ok=True)
        raise

    return Path(path), written


async def delete_file(path: str | Path) -> None:
    await anyio.Path(path).unlink(missing_ok=True)


async def safe_delete_file(path: str | Path) -> bool:
    """Best-effort removal: a missing or locked file is logged, never raised."""
    try:
        await delete_file(path)
    except OSError:
        logger.warning("Could not remove media file %s", path, exc_info=True)
        return False
    return True


async def safe_delete_files(paths: list[str]) -> None:
    for path in paths:
        await safe_delete_file(path)


async def remove_user_media_dir(user_id: int) -> None:
    await asyncio.to_thread(shutil.rmtree, user_media_dir(user_id), True)


async def resolve_existing_file(path: str | Path) -> Path | None:
    """Return the path if it points to a readable regular file."""
    try:
        if await anyio.Path(path).is_file():
            return Path(path)
    except OSError:
        logger.warning("Cannot access media file %s", path, exc_info=True)
    return None
