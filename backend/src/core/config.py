from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"

MB = 1024 * 1024


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AudioBridge"
    environment: Literal["development", "production"] = "development"
    debug: bool = False
    cors_origins: list[str] = ["http://localhost:3000"]

    db_url: str = Field(
        description="postgresql+asyncpg://user:password@host:5432/db",
    )
    db_echo: bool = False

    jwt_private_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    verification_code_ttl_minutes: int = 15

    media_dir: Path = BACKEND_DIR / "media"
    max_upload_size_bytes: int = 200 * MB
    max_media_duration_seconds: int = 60 * 60
    user_storage_quota_bytes: int = 2048 * MB
    ffprobe_binary: str = "ffprobe"
    ffprobe_timeout_seconds: float = 30.0

    use_mock_ai: bool = True

    whisper_model: str = "small"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"

    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:7b"
    ollama_timeout_seconds: float = 180.0
    ai_batch_size: int = 50


settings = Settings()
