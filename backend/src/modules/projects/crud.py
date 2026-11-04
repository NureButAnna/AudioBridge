from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.projects.models import Project, ProjectStatus


async def create_project(session: AsyncSession, **fields: Any) -> Project:
    project = Project(**fields)
    session.add(project)
    await session.flush()
    return project


async def get_user_project(
    session: AsyncSession, *, project_id: int, user_id: int
) -> Project | None:
    return await session.scalar(
        select(Project).where(Project.id == project_id, Project.user_id == user_id)
    )


async def list_user_projects(
    session: AsyncSession,
    *,
    user_id: int,
    limit: int,
    offset: int,
    status: ProjectStatus | None = None,
) -> tuple[list[Project], int]:
    conditions = [Project.user_id == user_id]
    if status is not None:
        conditions.append(Project.status == status)

    total = await session.scalar(
        select(func.count()).select_from(Project).where(*conditions)
    )
    result = await session.scalars(
        select(Project)
        .where(*conditions)
        .order_by(Project.created_at.desc(), Project.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result), total or 0


async def update_project(
    session: AsyncSession, project: Project, values: dict[str, Any]
) -> Project:
    for key, value in values.items():
        setattr(project, key, value)
    await session.flush()
    return project


async def delete_project(session: AsyncSession, project: Project) -> None:
    await session.delete(project)
    await session.flush()


async def list_user_file_paths(session: AsyncSession, user_id: int) -> list[str]:
    result = await session.scalars(
        select(Project.file_path).where(Project.user_id == user_id)
    )
    return list(result)


async def delete_all_user_projects(session: AsyncSession, user_id: int) -> int:
    """Bulk delete; subtitle versions/segments go via ON DELETE CASCADE."""
    deleted = await session.scalars(
        delete(Project).where(Project.user_id == user_id).returning(Project.id)
    )
    return len(deleted.all())
