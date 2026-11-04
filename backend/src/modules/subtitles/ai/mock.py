import asyncio
import logging
import random
import re

from src.modules.subtitles.ai.base import BaseAIService
from src.modules.subtitles.schemas import SegmentData

logger = logging.getLogger(__name__)

# Deliberately "raw" (lowercase, no punctuation) so improve_text has a visible effect.
_TRANSCRIPTS: dict[str, list[tuple[int, int, str]]] = {
    "en": [
        (0, 3200, "hello and welcome to audiobridge"),
        (3400, 7100, "this is a mock transcription used for frontend development"),
        (7300, 10800, "no gpu is required to run this demo"),
        (11000, 14600, "each segment has a start and an end time in milliseconds"),
        (14800, 18200, "you can edit translate and export these subtitles"),
        (18400, 21500, "thank you for watching"),
    ],
    "uk": [
        (0, 3200, "привіт і ласкаво просимо до audiobridge"),
        (3400, 7100, "це тестова транскрипція для розробки фронтенду"),
        (7300, 10800, "для цієї демонстрації не потрібна відеокарта"),
        (11000, 14600, "кожен сегмент має час початку і кінця в мілісекундах"),
        (14800, 18200, "ви можете редагувати перекладати та експортувати субтитри"),
        (18400, 21500, "дякуємо за перегляд"),
    ],
}

_TRANSLATIONS: dict[str, dict[str, str]] = {
    "uk": {
        en.lower(): uk
        for (_, _, en), (_, _, uk) in zip(
            _TRANSCRIPTS["en"], _TRANSCRIPTS["uk"], strict=True
        )
    },
    "en": {
        uk.lower(): en
        for (_, _, en), (_, _, uk) in zip(
            _TRANSCRIPTS["en"], _TRANSCRIPTS["uk"], strict=True
        )
    },
}


def _normalize_key(text: str) -> str:
    return re.sub(r"[^\w\s]", "", text).strip().lower()


def _polish(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return text
    text = text[0].upper() + text[1:]
    if text[-1] not in ".!?…":
        text += "."
    return text


class MockAIService(BaseAIService):
    """Fake AI backend: sleeps, then returns canned results."""

    def __init__(self, min_delay: float = 3.0, max_delay: float = 5.0) -> None:
        self.min_delay = min_delay
        self.max_delay = max_delay

    async def _simulate_work(self, operation: str) -> None:
        delay = random.uniform(self.min_delay, self.max_delay)  # noqa: S311
        logger.info("[MOCK AI] %s: sleeping %.1fs", operation, delay)
        await asyncio.sleep(delay)

    async def transcribe_audio(
        self, file_path: str, language: str
    ) -> list[SegmentData]:
        await self._simulate_work(f"transcribe {file_path} ({language})")
        transcript = _TRANSCRIPTS.get(language, _TRANSCRIPTS["en"])
        return [
            SegmentData(start_time_ms=start, end_time_ms=end, text=text)
            for start, end, text in transcript
        ]

    async def improve_text(self, segments: list[SegmentData]) -> list[SegmentData]:
        await self._simulate_work(f"improve {len(segments)} segments")
        return [s.model_copy(update={"text": _polish(s.text)}) for s in segments]

    async def translate_text(
        self, segments: list[SegmentData], target_lang: str
    ) -> list[SegmentData]:
        await self._simulate_work(
            f"translate {len(segments)} segments -> {target_lang}"
        )
        dictionary = _TRANSLATIONS.get(target_lang, {})
        result = []
        for segment in segments:
            translated = dictionary.get(_normalize_key(segment.text))
            text = (
                _polish(translated)
                if translated
                else f"[{target_lang.upper()}] {segment.text}"
            )
            result.append(segment.model_copy(update={"text": text}))
        return result
