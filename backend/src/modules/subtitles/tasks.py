"""Background jobs. They run after the HTTP response, so they open their own
DB session instead of reusing the request-scoped one."""

import logging

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.db_helper import db_helper
from src.modules.projects.models import ProcessingStep, Project, ProjectStatus
from src.modules.subtitles import crud
from src.modules.subtitles.ai.base import BaseAIService
from src.modules.subtitles.service import fit_segments_to_duration, media_duration_ms

logger = logging.getLogger(__name__)


async def _transition(session: AsyncSession, project_id: int, **values: object) -> bool:
    """Update the project only if it is still PROCESSING (i.e. not cancelled)."""
    updated = await session.scalar(
        update(Project)
        .where(Project.id == project_id, Project.status == ProjectStatus.PROCESSING)
        .values(**values)
        .returning(Project.id)
    )
    return updated is not None


async def generate_subtitles_task(project_id: int, ai: BaseAIService) -> None:
    async with db_helper.session_factory() as session:
        project = await session.get(Project, project_id)
        if project is None or project.status is not ProjectStatus.PROCESSING:
            return
        file_path = project.file_path
        language = project.source_language
        max_end_ms = media_duration_ms(project)

        if not await _transition(
            session, project_id, processing_step=ProcessingStep.TRANSCRIBING.value
        ):
            return
        await session.commit()

        try:
            raw_segments = await ai.transcribe_audio(file_path, language.value)
            segments = fit_segments_to_duration(raw_segments, max_end_ms)

            # Status flip and version insert share one transaction: if the
            # user cancelled meanwhile, the results are discarded atomically.
            if not await _transition(
                session,
                project_id,
                status=ProjectStatus.READY,
                processing_step=None,
            ):
                await session.rollback()
                logger.info("Project %s: generation cancelled", project_id)
                return

            await crud.delete_versions(session, project_id=project_id, is_original=True)
            await crud.create_version(
                session,
                project_id=project_id,
                language=language,
                is_original=True,
                segments=segments,
            )
            await session.commit()
            logger.info("Project %s: generated %d segments", project_id, len(segments))
        except Exception:
            logger.exception("Project %s: subtitle generation failed", project_id)
            await session.rollback()
            await _transition(
                session, project_id, status=ProjectStatus.ERROR, processing_step=None
            )
            await session.commit()
