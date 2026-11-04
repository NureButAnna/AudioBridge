from abc import ABC, abstractmethod

from src.modules.subtitles.schemas import SegmentData


class AIServiceError(Exception):
    """The AI backend failed or returned unusable output."""


class BaseAIService(ABC):
    """Strategy interface for speech-to-text and text post-processing."""

    @abstractmethod
    async def transcribe_audio(
        self, file_path: str, language: str
    ) -> list[SegmentData]:
        """Transcribe a media file into timed segments."""

    @abstractmethod
    async def improve_text(self, segments: list[SegmentData]) -> list[SegmentData]:
        """Fix punctuation/grammar.

        Must return the same number of segments with unchanged timings.
        """

    @abstractmethod
    async def translate_text(
        self, segments: list[SegmentData], target_lang: str
    ) -> list[SegmentData]:
        """Translate segment texts, preserving count and timings."""
