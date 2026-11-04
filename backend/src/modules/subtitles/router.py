from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Body, Query, Response, status

from src.core.db_helper import SessionDep
from src.modules.auth.dependencies import CurrentUser
from src.modules.projects.schemas import ProjectResponse
from src.modules.subtitles import service
from src.modules.subtitles.ai.dependencies import AIServiceDep
from src.modules.subtitles.schemas import (
    ExportFormat,
    GenerateSubtitlesRequest,
    SegmentsBulkUpdate,
    SubtitleVersionDetailResponse,
    SubtitleVersionResponse,
    TranslateRequest,
)
from src.modules.subtitles.tasks import generate_subtitles_task

router = APIRouter(prefix="/projects/{project_id}/subtitles", tags=["Subtitles"])


@router.post(
    "/generate",
    response_model=ProjectResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start subtitle generation in the background",
)
async def generate_subtitles(
    project_id: int,
    user: CurrentUser,
    session: SessionDep,
    ai: AIServiceDep,
    background_tasks: BackgroundTasks,
    data: Annotated[GenerateSubtitlesRequest | None, Body()] = None,
) -> ProjectResponse:
    project = await service.start_generation(
        session,
        user=user,
        project_id=project_id,
        data=data or GenerateSubtitlesRequest(),
    )
    background_tasks.add_task(generate_subtitles_task, project.id, ai)
    return ProjectResponse.model_validate(project)


@router.post("/cancel", response_model=ProjectResponse)
async def cancel_generation(
    project_id: int, user: CurrentUser, session: SessionDep
) -> ProjectResponse:
    project = await service.cancel_generation(session, user=user, project_id=project_id)
    return ProjectResponse.model_validate(project)


@router.get("/versions", response_model=list[SubtitleVersionResponse])
async def list_versions(
    project_id: int, user: CurrentUser, session: SessionDep
) -> list[SubtitleVersionResponse]:
    versions = await service.list_versions(session, user=user, project_id=project_id)
    return [SubtitleVersionResponse.model_validate(v) for v in versions]


@router.get("/versions/{version_id}", response_model=SubtitleVersionDetailResponse)
async def get_version(
    project_id: int, version_id: int, user: CurrentUser, session: SessionDep
) -> SubtitleVersionDetailResponse:
    version = await service.get_version(
        session, user=user, project_id=project_id, version_id=version_id
    )
    return SubtitleVersionDetailResponse.model_validate(version)


@router.post(
    "/versions/{version_id}/improve", response_model=SubtitleVersionDetailResponse
)
async def improve_version(
    project_id: int,
    version_id: int,
    user: CurrentUser,
    session: SessionDep,
    ai: AIServiceDep,
) -> SubtitleVersionDetailResponse:
    version = await service.improve_version(
        session, user=user, project_id=project_id, version_id=version_id, ai=ai
    )
    return SubtitleVersionDetailResponse.model_validate(version)


@router.post(
    "/translate",
    response_model=SubtitleVersionDetailResponse,
    status_code=status.HTTP_201_CREATED,
)
async def translate(
    project_id: int,
    data: TranslateRequest,
    user: CurrentUser,
    session: SessionDep,
    ai: AIServiceDep,
) -> SubtitleVersionDetailResponse:
    version = await service.translate_project(
        session, user=user, project_id=project_id, target_lang=data.target_lang, ai=ai
    )
    return SubtitleVersionDetailResponse.model_validate(version)


@router.put(
    "/versions/{version_id}/segments", response_model=SubtitleVersionDetailResponse
)
async def replace_segments(
    project_id: int,
    version_id: int,
    data: SegmentsBulkUpdate,
    user: CurrentUser,
    session: SessionDep,
) -> SubtitleVersionDetailResponse:
    version = await service.replace_segments(
        session, user=user, project_id=project_id, version_id=version_id, data=data
    )
    return SubtitleVersionDetailResponse.model_validate(version)


@router.get(
    "/versions/{version_id}/export",
    response_class=Response,
    responses={200: {"content": {"application/x-subrip": {}, "text/vtt": {}}}},
)
async def export_version(
    project_id: int,
    version_id: int,
    user: CurrentUser,
    session: SessionDep,
    export_format: Annotated[ExportFormat, Query(alias="format")] = ExportFormat.SRT,
) -> Response:
    content, media_type, disposition = await service.export_version(
        session,
        user=user,
        project_id=project_id,
        version_id=version_id,
        export_format=export_format,
    )
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": disposition},
    )
