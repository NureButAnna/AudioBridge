from datetime import datetime

from pydantic import BaseModel, Field

from src.core.enums import Language
from src.core.schemas import ORMModel
from src.modules.projects.models import FileFormat, MediaType, ProjectStatus


class MediaMetadata(BaseModel):
    """Result of ffprobe analysis of an uploaded file."""

    format_name: str
    duration_seconds: float
    media_type: MediaType
    has_audio_track: bool
    sample_rate: int | None = None


class ProjectResponse(ORMModel):
    id: int
    user_id: int
    title: str
    file_format: FileFormat
    media_type: MediaType
    file_size_bytes: int
    duration_seconds: float
    sample_rate: int | None
    has_audio_track: bool
    source_language: Language
    status: ProjectStatus
    processing_step: str | None
    ai_summary: str | None
    created_at: datetime
    updated_at: datetime


class ProjectListResponse(BaseModel):
    items: list[ProjectResponse]
    total: int
    limit: int
    offset: int


class ProjectUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    source_language: Language | None = None


class ProjectsBulkDeleteResponse(BaseModel):
    deleted_count: int
