"""Render subtitle segments as SRT / WebVTT / plain text."""

import re
from collections.abc import Callable, Sequence
from typing import Protocol

from src.modules.subtitles.schemas import ExportFormat


class Cue(Protocol):
    start_time_ms: int
    end_time_ms: int
    text: str


MEDIA_TYPES: dict[ExportFormat, str] = {
    ExportFormat.SRT: "application/x-subrip; charset=utf-8",
    ExportFormat.VTT: "text/vtt; charset=utf-8",
    ExportFormat.TXT: "text/plain; charset=utf-8",
}


def format_timestamp(ms: int, separator: str) -> str:
    hours, rem = divmod(ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}{separator}{millis:03d}"


def _clean_text(text: str) -> str:
    # A blank line terminates a cue in both SRT and VTT.
    return re.sub(r"\n\s*\n+", "\n", text.replace("\r\n", "\n")).strip()


def to_srt(cues: Sequence[Cue]) -> str:
    blocks = [
        f"{i}\n"
        f"{format_timestamp(c.start_time_ms, ',')} --> "
        f"{format_timestamp(c.end_time_ms, ',')}\n"
        f"{_clean_text(c.text)}\n"
        for i, c in enumerate(cues, start=1)
    ]
    return "\n".join(blocks)


def to_vtt(cues: Sequence[Cue]) -> str:
    blocks = [
        f"{format_timestamp(c.start_time_ms, '.')} --> "
        f"{format_timestamp(c.end_time_ms, '.')}\n"
        f"{_clean_text(c.text).replace('-->', '->')}\n"
        for c in cues
    ]
    return "\n".join(["WEBVTT\n", *blocks])


def to_txt(cues: Sequence[Cue]) -> str:
    return "".join(f"{_clean_text(c.text)}\n" for c in cues)


_RENDERERS: dict[ExportFormat, Callable[[Sequence[Cue]], str]] = {
    ExportFormat.SRT: to_srt,
    ExportFormat.VTT: to_vtt,
    ExportFormat.TXT: to_txt,
}


def render(cues: Sequence[Cue], export_format: ExportFormat) -> bytes:
    return _RENDERERS[export_format](cues).encode("utf-8")
