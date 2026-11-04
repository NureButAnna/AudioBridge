"""Media analysis via ``ffprobe`` (run as an async subprocess)."""

import asyncio
import json
import logging
from pathlib import Path
from typing import Any

from src.core.config import settings
from src.modules.projects.models import FileFormat, MediaType
from src.modules.projects.schemas import MediaMetadata

logger = logging.getLogger(__name__)

# ffprobe ``format_name`` values accepted for each declared extension.
_CONTAINER_NAMES: dict[FileFormat, set[str]] = {
    FileFormat.MP4: {"mov", "mp4", "m4a", "3gp", "3g2", "mj2"},
    FileFormat.MP3: {"mp3"},
    FileFormat.WAV: {"wav"},
}


class MediaProbeError(Exception):
    """The file could not be analysed or is not a valid media file."""


async def run_ffprobe(path: Path) -> dict[str, Any]:
    try:
        process = await asyncio.create_subprocess_exec(
            settings.ffprobe_binary,
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(path),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
    except FileNotFoundError as exc:
        raise RuntimeError(
            f"ffprobe binary not found: {settings.ffprobe_binary!r}"
        ) from exc

    try:
        async with asyncio.timeout(settings.ffprobe_timeout_seconds):
            stdout, stderr = await process.communicate()
    except TimeoutError as exc:
        process.kill()
        await process.wait()
        raise MediaProbeError("Media analysis timed out") from exc

    if process.returncode != 0:
        logger.warning(
            "ffprobe failed for %s: %s", path, stderr.decode(errors="ignore")
        )
        raise MediaProbeError("File is not a valid media file")

    try:
        return json.loads(stdout)
    except json.JSONDecodeError as exc:
        raise MediaProbeError("Unexpected ffprobe output") from exc


def parse_probe_output(data: dict[str, Any]) -> MediaMetadata:
    fmt = data.get("format") or {}
    streams: list[dict[str, Any]] = data.get("streams") or []

    audio_streams = [s for s in streams if s.get("codec_type") == "audio"]
    # Embedded cover art (e.g. in MP3) is reported as a video stream.
    video_streams = [
        s
        for s in streams
        if s.get("codec_type") == "video"
        and not (s.get("disposition") or {}).get("attached_pic")
    ]

    duration = _to_float(fmt.get("duration"))
    if duration is None:
        durations = [_to_float(s.get("duration")) for s in streams]
        duration = max((d for d in durations if d is not None), default=None)
    if duration is None or duration <= 0:
        raise MediaProbeError("Could not determine media duration")

    sample_rate = (
        _to_int(audio_streams[0].get("sample_rate")) if audio_streams else None
    )

    return MediaMetadata(
        format_name=str(fmt.get("format_name", "")),
        duration_seconds=duration,
        media_type=MediaType.VIDEO if video_streams else MediaType.AUDIO,
        has_audio_track=bool(audio_streams),
        sample_rate=sample_rate,
    )


def container_matches(metadata: MediaMetadata, file_format: FileFormat) -> bool:
    names = set(metadata.format_name.split(","))
    return bool(names & _CONTAINER_NAMES[file_format])


async def probe_media(path: Path) -> MediaMetadata:
    return parse_probe_output(await run_ffprobe(path))


def _to_float(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _to_int(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None
