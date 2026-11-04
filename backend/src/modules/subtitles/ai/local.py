import asyncio
import json
import logging
import threading

import httpx
from faster_whisper import WhisperModel

from src.core.config import settings
from src.modules.subtitles.ai.base import AIServiceError, BaseAIService
from src.modules.subtitles.schemas import SegmentData

logger = logging.getLogger(__name__)

LANGUAGE_NAMES = {"uk": "Ukrainian", "en": "English"}

IMPROVE_PROMPT = (
    "You are a subtitle editor. You receive a JSON object that maps ids to "
    "texts. Fix punctuation, capitalization and obvious grammar mistakes in "
    "every text. Do NOT translate, merge, split or skip items. Reply with a "
    "JSON object with exactly the same ids and the corrected texts as values."
)

TRANSLATE_PROMPT = (
    "You are a subtitle translator. You receive a JSON object that maps ids "
    "to texts. Translate every text into {lang} in a natural, concise "
    "subtitle style. Do NOT merge, split or skip items. Reply with a JSON "
    "object with exactly the same ids and the translations as values."
)


class LocalAIService(BaseAIService):
    """faster-whisper (speech-to-text) + Ollama (improve / translate)."""

    def __init__(self) -> None:
        self._model: WhisperModel | None = None
        self._model_lock = threading.Lock()

    # ---------- Whisper ----------

    def _get_model(self) -> WhisperModel:
        with self._model_lock:
            if self._model is None:
                logger.info("Loading Whisper model %s", settings.whisper_model)
                self._model = WhisperModel(
                    settings.whisper_model,
                    device=settings.whisper_device,
                    compute_type=settings.whisper_compute_type,
                )
            return self._model

    def _transcribe_sync(self, file_path: str, language: str) -> list[SegmentData]:
        model = self._get_model()
        segments, _info = model.transcribe(
            file_path, language=language, vad_filter=True
        )
        result: list[SegmentData] = []
        # `segments` is a lazy generator: the real work happens during this loop.
        for seg in segments:
            text = seg.text.strip()
            start, end = round(seg.start * 1000), round(seg.end * 1000)
            if text and end > start:
                result.append(
                    SegmentData(start_time_ms=start, end_time_ms=end, text=text)
                )
        return result

    async def transcribe_audio(
        self, file_path: str, language: str
    ) -> list[SegmentData]:
        try:
            # Blocking CPU work -> separate thread, so the event loop stays free.
            return await asyncio.to_thread(self._transcribe_sync, file_path, language)
        except Exception as exc:
            raise AIServiceError(f"Whisper failed: {exc}") from exc

    # ---------- Ollama ----------

    async def _llm_batch(self, system_prompt: str, texts: list[str]) -> list[str]:
        payload = {
            "model": settings.ollama_model,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0},
            "messages": [
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": json.dumps(
                        {str(i): t for i, t in enumerate(texts)}, ensure_ascii=False
                    ),
                },
            ],
        }
        last_error: Exception | None = None
        for _attempt in range(2):
            try:
                async with httpx.AsyncClient(
                    timeout=settings.ollama_timeout_seconds
                ) as client:
                    resp = await client.post(
                        f"{settings.ollama_url}/api/chat", json=payload
                    )
                    resp.raise_for_status()
                out = json.loads(resp.json()["message"]["content"])
                result = [out.get(str(i)) for i in range(len(texts))]
                if all(isinstance(r, str) for r in result):
                    return result
                last_error = ValueError("some ids are missing in LLM answer")
            except (
                httpx.HTTPError,
                KeyError,
                AttributeError,
                TypeError,
                ValueError,
            ) as exc:
                last_error = exc
        raise AIServiceError(f"Ollama failed: {last_error}") from last_error

    async def _process(self, prompt: str, segments: list[SegmentData]) -> list[str]:
        size = settings.ai_batch_size
        texts = [s.text for s in segments]
        out: list[str] = []
        for i in range(0, len(texts), size):
            chunk = texts[i : i + size]
            try:
                out.extend(await self._llm_batch(prompt, chunk))
            except AIServiceError:
                if len(chunk) == 1:
                    raise
                # Batch failed: fall back to one segment per request.
                logger.warning("Batch of %d failed, retrying one by one", len(chunk))
                for text in chunk:
                    out.extend(await self._llm_batch(prompt, [text]))
        return [new.strip() or old for new, old in zip(out, texts, strict=True)]

    async def improve_text(self, segments: list[SegmentData]) -> list[SegmentData]:
        texts = await self._process(IMPROVE_PROMPT, segments)
        return [
            s.model_copy(update={"text": t})
            for s, t in zip(segments, texts, strict=True)
        ]

    async def translate_text(
        self, segments: list[SegmentData], target_lang: str
    ) -> list[SegmentData]:
        prompt = TRANSLATE_PROMPT.format(
            lang=LANGUAGE_NAMES.get(target_lang, target_lang)
        )
        texts = await self._process(prompt, segments)
        return [
            s.model_copy(update={"text": t})
            for s, t in zip(segments, texts, strict=True)
        ]
