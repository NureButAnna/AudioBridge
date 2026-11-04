"""Integration-test fixtures.

Tests run against a real PostgreSQL database (the app relies on asyncpg and
PostgreSQL functions). By default a sibling database named ``<db>_test`` is
created next to the one from ``DB_URL``; override with ``TEST_DB_URL``.
"""

import os
from collections.abc import AsyncIterator, Callable, Coroutine
from pathlib import Path
from typing import Any

import asyncpg
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from src.core.config import settings
from src.core.db_helper import get_db_session
from src.core.models import Base
from src.core.rate_limit import limiter
from src.core.security import create_access_token, hash_password
from src.main import app
from src.modules.projects.models import FileFormat, MediaType, Project
from src.modules.users.models import User

DEFAULT_PASSWORD = "Passw0rdX"


def _test_db_url() -> str:
    if url := os.environ.get("TEST_DB_URL"):
        return url
    base = make_url(settings.db_url)
    return base.set(database=f"{base.database}_test").render_as_string(
        hide_password=False
    )


async def _ensure_database(url: str) -> None:
    parsed = make_url(url)
    conn = await asyncpg.connect(
        user=parsed.username,
        password=parsed.password,
        host=parsed.host,
        port=parsed.port or 5432,
        database="postgres",
    )
    try:
        exists = await conn.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1", parsed.database
        )
        if not exists:
            await conn.execute(f'CREATE DATABASE "{parsed.database}"')
    finally:
        await conn.close()


@pytest.fixture(scope="session")
async def engine() -> AsyncIterator[AsyncEngine]:
    url = _test_db_url()
    await _ensure_database(url)
    test_engine = create_async_engine(url, poolclass=NullPool)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield test_engine
    await test_engine.dispose()


@pytest.fixture
async def session_factory(
    engine: AsyncEngine,
) -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    factory = async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
    yield factory
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    async with engine.begin() as conn:
        await conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
async def session(
    session_factory: async_sessionmaker[AsyncSession],
) -> AsyncIterator[AsyncSession]:
    async with session_factory() as db_session:
        yield db_session


@pytest.fixture(autouse=True)
def media_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    directory = tmp_path / "media"
    directory.mkdir()
    monkeypatch.setattr(settings, "media_dir", directory)
    return directory


@pytest.fixture
async def client(
    session_factory: async_sessionmaker[AsyncSession],
) -> AsyncIterator[AsyncClient]:
    async def override_session() -> AsyncIterator[AsyncSession]:
        async with session_factory() as db_session:
            yield db_session

    app.dependency_overrides[get_db_session] = override_session
    limiter.enabled = False
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        yield http
    app.dependency_overrides.clear()
    limiter.enabled = True


UserFactory = Callable[..., Coroutine[Any, Any, User]]
ProjectFactory = Callable[..., Coroutine[Any, Any, Project]]


@pytest.fixture
def make_user(session: AsyncSession) -> UserFactory:
    counter = 0

    async def factory(
        email: str | None = None, password: str = DEFAULT_PASSWORD
    ) -> User:
        nonlocal counter
        counter += 1
        user = User(
            name=f"User {counter}",
            email=email or f"user{counter}@example.com",
            password_hash=hash_password(password),
            is_verified=True,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)
        return user

    return factory


@pytest.fixture
def make_project(session: AsyncSession, media_dir: Path) -> ProjectFactory:
    async def factory(
        user: User, content: bytes = b"", *, create_file: bool = True
    ) -> Project:
        user_dir = media_dir / str(user.id)
        user_dir.mkdir(exist_ok=True)
        path = user_dir / f"{len(list(user_dir.iterdir()))}.mp4"
        if create_file:
            path.write_bytes(content)
        project = Project(
            user_id=user.id,
            title="Test project",
            file_path=str(path),
            file_format=FileFormat.MP4,
            media_type=MediaType.VIDEO,
            file_size_bytes=len(content),
            duration_seconds=10.0,
            sample_rate=44100,
            has_audio_track=True,
            source_language="en",
        )
        session.add(project)
        user.storage_used_bytes += len(content)
        await session.commit()
        await session.refresh(project)
        return project

    return factory


def auth_headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}
