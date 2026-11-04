from datetime import datetime
from enum import StrEnum
from typing import Self

from pydantic import BaseModel, Field, ValidationInfo, model_validator

from src.core.enums import Language
from src.core.schemas import ORMModel

MAX_SEGMENTS_PER_VERSION = 5000
MAX_SEGMENT_TEXT_LENGTH = 2000


class ExportFormat(StrEnum):
    SRT = "srt"
    VTT = "vtt"
    TXT = "txt"


class SegmentData(BaseModel):
    """A subtitle cue without DB identity (AI output / bulk-save input)."""

    start_time_ms: int = Field(ge=0)
    end_time_ms: int = Field(gt=0)
    text: str = Field(min_length=1, max_length=MAX_SEGMENT_TEXT_LENGTH)

    @model_validator(mode="after")
    def check_time_range(self) -> Self:
        self.text = self.text.strip()
        if not self.text:
            raise ValueError("text must not be blank")
        if self.end_time_ms <= self.start_time_ms:
            raise ValueError("end_time_ms must be greater than start_time_ms")
        return self


class SegmentsBulkUpdate(BaseModel):
    """Full replacement of a version's segments.

    Segments are sorted by ``start_time_ms`` and must not overlap. When
    validated with ``context={"max_end_ms": ...}`` every segment must also end
    within the media duration.
    """

    segments: list[SegmentData] = Field(max_length=MAX_SEGMENTS_PER_VERSION)

    @model_validator(mode="after")
    def check_timeline(self, info: ValidationInfo) -> Self:
        self.segments.sort(key=lambda s: (s.start_time_ms, s.end_time_ms))

        for prev, cur in zip(self.segments, self.segments[1:], strict=False):
            if cur.start_time_ms < prev.end_time_ms:
                raise ValueError(
                    "Segments overlap: "
                    f"[{prev.start_time_ms}-{prev.end_time_ms}] and "
                    f"[{cur.start_time_ms}-{cur.end_time_ms}]"
                )

        max_end_ms = (info.context or {}).get("max_end_ms")
        if max_end_ms is not None and self.segments:
            last = self.segments[-1]
            if last.end_time_ms > max_end_ms:
                raise ValueError(
                    f"Segment ends at {last.end_time_ms} ms, "
                    f"beyond media duration ({max_end_ms} ms)"
                )
        return self


class SubtitleSegmentResponse(ORMModel):
    id: int
    version_id: int
    position: int
    start_time_ms: int
    end_time_ms: int
    text: str


class SubtitleVersionResponse(ORMModel):
    id: int
    project_id: int
    language: Language
    is_original: bool
    is_ai_improved: bool
    created_at: datetime
    updated_at: datetime


class SubtitleVersionDetailResponse(SubtitleVersionResponse):
    segments: list[SubtitleSegmentResponse]


class GenerateSubtitlesRequest(BaseModel):
    language: Language | None = Field(
        default=None,
        description="Spoken language; defaults to the project's source_language",
    )


class TranslateRequest(BaseModel):
    target_lang: Language
