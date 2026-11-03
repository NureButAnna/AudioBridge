from typing import Annotated

from fastapi import APIRouter, File, Form, Query, UploadFile, status

from src.core.db_helper import SessionDep
from src.core.enums import Language
from src.modules.auth.dependencies import CurrentUser
from src.modules.projects import service
from src.modules.projects.models import ProjectStatus
from src.modules.projects.schemas import (
    ProjectListResponse,
    ProjectResponse,
    ProjectUpdate,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.post(
    "/upload",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a media file (mp4/mp3/wav, up to 200 MB / 60 min)",
)
async def upload_project(
    user: CurrentUser,
    session: SessionDep,
    file: Annotated[UploadFile, File(description="mp4, mp3 or wav")],
    source_language: Annotated[Language, Form()],
    title: Annotated[str | None, Form(min_length=1, max_length=255)] = None,
) -> ProjectResponse:
    project = await service.upload_project(
        session,
        user=user,
        upload=file,
        source_language=source_language,
        title=title,
    )
    return ProjectResponse.model_validate(project)


@router.get("", response_model=ProjectListResponse)
async def list_projects(
    user: CurrentUser,
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    project_status: Annotated[ProjectStatus | None, Query(alias="status")] = None,
) -> ProjectListResponse:
    projects, total = await service.list_projects(
        session, user=user, limit=limit, offset=offset, status=project_status
    )
    return ProjectListResponse(
        items=[ProjectResponse.model_validate(p) for p in projects],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: int, user: CurrentUser, session: SessionDep
) -> ProjectResponse:
    project = await service.get_project(session, user=user, project_id=project_id)
    return ProjectResponse.model_validate(project)


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: int, data: ProjectUpdate, user: CurrentUser, session: SessionDep
) -> ProjectResponse:
    project = await service.update_project(
        session, user=user, project_id=project_id, data=data
    )
    return ProjectResponse.model_validate(project)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: int, user: CurrentUser, session: SessionDep
) -> None:
    await service.delete_project(session, user=user, project_id=project_id)
