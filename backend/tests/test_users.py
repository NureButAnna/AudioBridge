from pathlib import Path

from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.security import verify_password
from src.modules.auth.models import VerificationCode, VerificationPurpose
from src.modules.projects.models import Project
from src.modules.subtitles.models import SubtitleSegment, SubtitleVersion
from src.modules.users.models import User
from tests.conftest import (
    DEFAULT_PASSWORD,
    ProjectFactory,
    UserFactory,
    auth_headers,
)

NEW_PASSWORD = "N3wSecret!"


async def _count(session: AsyncSession, model: type) -> int:
    return await session.scalar(select(func.count()).select_from(model)) or 0


async def test_change_password_success(
    client: AsyncClient, session: AsyncSession, make_user: UserFactory
) -> None:
    user = await make_user()

    response = await client.patch(
        "/users/me/password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": NEW_PASSWORD},
        headers=auth_headers(user),
    )

    assert response.status_code == 200
    await session.refresh(user)
    assert verify_password(NEW_PASSWORD, user.password_hash)

    login_new = await client.post(
        "/auth/login", json={"email": user.email, "password": NEW_PASSWORD}
    )
    login_old = await client.post(
        "/auth/login", json={"email": user.email, "password": DEFAULT_PASSWORD}
    )
    assert login_new.status_code == 200
    assert login_old.status_code == 401


async def test_change_password_wrong_current(
    client: AsyncClient, make_user: UserFactory
) -> None:
    user = await make_user()

    response = await client.patch(
        "/users/me/password",
        json={"current_password": "WrongPass1", "new_password": NEW_PASSWORD},
        headers=auth_headers(user),
    )

    assert response.status_code == 400


async def test_change_password_weak_new_password(
    client: AsyncClient, make_user: UserFactory
) -> None:
    user = await make_user()

    response = await client.patch(
        "/users/me/password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": "weakpass"},
        headers=auth_headers(user),
    )

    assert response.status_code == 422


async def test_update_profile(client: AsyncClient, make_user: UserFactory) -> None:
    user = await make_user()

    response = await client.patch(
        "/users/me",
        json={"name": "Олена", "email": "  New.Mail@Example.com "},
        headers=auth_headers(user),
    )

    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Олена"
    assert body["email"] == "new.mail@example.com"


async def test_update_email_conflict(
    client: AsyncClient, make_user: UserFactory
) -> None:
    await make_user(email="taken@example.com")
    user = await make_user()

    response = await client.patch(
        "/users/me",
        json={"email": "Taken@example.com"},
        headers=auth_headers(user),
    )

    assert response.status_code == 409


async def test_update_email_to_own_email_is_noop(
    client: AsyncClient, make_user: UserFactory
) -> None:
    user = await make_user(email="me@example.com")

    response = await client.patch(
        "/users/me", json={"email": "me@example.com"}, headers=auth_headers(user)
    )

    assert response.status_code == 200


async def test_delete_account_cascades(
    client: AsyncClient,
    session: AsyncSession,
    make_user: UserFactory,
    make_project: ProjectFactory,
) -> None:
    user = await make_user()
    other = await make_user()
    project = await make_project(user, b"video-bytes")
    await make_project(other, b"other")

    version = SubtitleVersion(project_id=project.id, language="en", is_original=True)
    session.add(version)
    await session.flush()
    session.add(
        SubtitleSegment(
            version_id=version.id,
            position=0,
            start_time_ms=0,
            end_time_ms=1000,
            text="hi",
        )
    )
    session.add(
        VerificationCode(
            user_id=user.id,
            code="123456",
            purpose=VerificationPurpose.PASSWORD_RESET,
            expires_at=func.now(),
        )
    )
    await session.commit()

    response = await client.delete("/users/me", headers=auth_headers(user))

    assert response.status_code == 204
    session.expunge_all()
    assert await session.get(User, user.id) is None
    assert await _count(session, Project) == 1  # only the other user's project
    assert await _count(session, SubtitleVersion) == 0
    assert await _count(session, SubtitleSegment) == 0
    assert await _count(session, VerificationCode) == 0
    assert not Path(project.file_path).exists()

    after = await client.get("/auth/me", headers=auth_headers(user))
    assert after.status_code == 401
