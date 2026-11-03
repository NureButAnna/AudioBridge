from datetime import datetime
from enum import StrEnum
from typing import Self

from pydantic import BaseModel, Field, model_validator

from src.core.enums import Language
from src.core.schemas import ORMModel


class ExportFormat(StrEnum):
    SRT = "srt"
    VTT = "vtt"
    TXT = "txt"


class SubtitleSegmentBase(BaseModel):
    start_time_ms: int = Field(ge=0)
    end_time_ms: int = Field(gt=0)
    text: str = Field(min_length=1)

    @model_validator(mode="after")
    def check_time_range(self) -> Self:
        if self.end_time_ms <= self.start_time_ms:
            raise ValueError("end_time_ms must be greater than start_time_ms")
        return self


class SubtitleSegmentCreate(SubtitleSegmentBase):
    position: int = Field(ge=0)


class SubtitleSegmentUpdate(BaseModel):
    start_time_ms: int | None = Field(default=None, ge=0)
    end_time_ms: int | None = Field(default=None, gt=0)
    text: str | None = Field(default=None, min_length=1)


class SubtitleSegmentResponse(ORMModel):
    id: int
    version_id: int
    position: int
    start_time_ms: int
    end_time_ms: int
    text: str


class SubtitleVersionCreate(BaseModel):
    language: Language
    is_original: bool = False
    is_ai_improved: bool = False
    segments: list[SubtitleSegmentCreate] = Field(default_factory=list)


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


class TranslateRequest(BaseModel):
    target_language: Language
