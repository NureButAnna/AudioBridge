from pathlib import Path

from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.security import create_access_token
from src.modules.projects.models import Project
from src.modules.subtitles.models import SubtitleSegment, SubtitleVersion
from tests.conftest import ProjectFactory, UserFactory, auth_headers

CONTENT = bytes(range(256)) * 40  # 10 240 bytes


async def test_stream_full_file(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT)

    response = await client.get(
        f"/projects/{project.id}/stream", headers=auth_headers(user)
    )

    assert response.status_code == 200
    assert response.headers["content-type"] == "video/mp4"
    assert response.headers["accept-ranges"] == "bytes"
    assert int(response.headers["content-length"]) == len(CONTENT)
    assert response.content == CONTENT


async def test_stream_range_request(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT)

    response = await client.get(
        f"/projects/{project.id}/stream",
        headers={**auth_headers(user), "Range": "bytes=100-199"},
    )

    assert response.status_code == 206
    assert response.headers["content-range"] == f"bytes 100-199/{len(CONTENT)}"
    assert response.headers["content-length"] == "100"
    assert response.content == CONTENT[100:200]


async def test_stream_open_ended_and_suffix_ranges(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT)
    url = f"/projects/{project.id}/stream"

    open_ended = await client.get(
        url, headers={**auth_headers(user), "Range": "bytes=10000-"}
    )
    suffix = await client.get(url, headers={**auth_headers(user), "Range": "bytes=-5"})

    assert open_ended.status_code == 206
    assert open_ended.content == CONTENT[10000:]
    assert suffix.status_code == 206
    assert suffix.content == CONTENT[-5:]


async def test_stream_unsatisfiable_range(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT)

    response = await client.get(
        f"/projects/{project.id}/stream",
        headers={**auth_headers(user), "Range": f"bytes={len(CONTENT) + 10}-"},
    )

    assert response.status_code == 416


async def test_stream_with_query_token(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT)

    response = await client.get(
        f"/projects/{project.id}/stream",
        params={"access_token": create_access_token(user.id)},
    )

    assert response.status_code == 200


async def test_stream_requires_auth(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT)

    response = await client.get(f"/projects/{project.id}/stream")

    assert response.status_code == 401


async def test_stream_foreign_project_is_404(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    owner = await make_user()
    stranger = await make_user()
    project = await make_project(owner, CONTENT)

    response = await client.get(
        f"/projects/{project.id}/stream", headers=auth_headers(stranger)
    )

    assert response.status_code == 404


async def test_stream_missing_file_is_404(
    client: AsyncClient, make_user: UserFactory, make_project: ProjectFactory
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT, create_file=False)

    response = await client.get(
        f"/projects/{project.id}/stream", headers=auth_headers(user)
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Media file not found"


async def test_delete_project_with_missing_file(
    client: AsyncClient,
    session: AsyncSession,
    make_user: UserFactory,
    make_project: ProjectFactory,
) -> None:
    user = await make_user()
    project = await make_project(user, CONTENT, create_file=False)

    response = await client.delete(
        f"/projects/{project.id}", headers=auth_headers(user)
    )

    assert response.status_code == 204
    session.expunge_all()
    assert await session.get(Project, project.id) is None


async def test_delete_all_projects(
    client: AsyncClient,
    session: AsyncSession,
    make_user: UserFactory,
    make_project: ProjectFactory,
) -> None:
    user = await make_user()
    other = await make_user()
    kept = await make_project(other, b"keep me")
    first = await make_project(user, CONTENT)
    await make_project(user, b"second")
    await make_project(user, b"gone", create_file=False)  # missing on disk

    version = SubtitleVersion(project_id=first.id, language="en", is_original=True)
    session.add(version)
    await session.flush()
    session.add(
        SubtitleSegment(
            version_id=version.id,
            position=0,
            start_time_ms=0,
            end_time_ms=500,
            text="x",
        )
    )
    await session.commit()

    response = await client.delete("/projects", headers=auth_headers(user))

    assert response.status_code == 200
    assert response.json() == {"deleted_count": 3}

    session.expunge_all()
    remaining = (await session.scalars(select(Project))).all()
    assert [p.id for p in remaining] == [kept.id]
    assert await session.scalar(select(func.count(SubtitleVersion.id))) == 0
    assert await session.scalar(select(func.count(SubtitleSegment.id))) == 0
    assert not Path(first.file_path).exists()
    assert Path(kept.file_path).exists()

    me = await client.get("/auth/me", headers=auth_headers(user))
    assert me.json()["storage_used_bytes"] == 0


async def test_delete_all_projects_when_empty(
    client: AsyncClient, make_user: UserFactory
) -> None:
    user = await make_user()

    response = await client.delete("/projects", headers=auth_headers(user))

    assert response.status_code == 200
    assert response.json() == {"deleted_count": 0}
