from functools import cache
from typing import Annotated

from fastapi import Depends

from src.core.config import settings
from src.modules.subtitles.ai.base import BaseAIService
from src.modules.subtitles.ai.local import LocalAIService
from src.modules.subtitles.ai.mock import MockAIService


@cache
def _mock_service() -> MockAIService:
    return MockAIService()


@cache
def _local_service() -> LocalAIService:
    return LocalAIService()


def get_ai_service() -> BaseAIService:
    return _mock_service() if settings.use_mock_ai else _local_service()


AIServiceDep = Annotated[BaseAIService, Depends(get_ai_service)]
