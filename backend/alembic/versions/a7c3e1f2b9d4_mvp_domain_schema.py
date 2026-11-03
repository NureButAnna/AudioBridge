"""MVP domain schema: users, verification_codes, projects, subtitle_versions,
subtitle_segments.

Replaces the prototype tables (projects/subtitle_tracks/subtitle_segments/
email_verifications). The prototype had no production data, so old tables are
dropped rather than migrated in place.

Revision ID: a7c3e1f2b9d4
Revises: ddc066ede000
Create Date: 2026-11-03 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a7c3e1f2b9d4"
down_revision: str | Sequence[str] | None = "ddc066ede000"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    # --- drop prototype schema ---
    op.drop_table("subtitle_segments")
    op.drop_table("subtitle_tracks")
    op.drop_table("projects")
    op.drop_table("email_verifications")
    op.drop_table("users")

    # --- users ---
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=50), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("password_hash", sa.String(length=128), nullable=False),
        sa.Column("is_verified", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "storage_used_bytes", sa.BigInteger(), server_default="0", nullable=False
        ),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    # --- verification_codes ---
    op.create_table(
        "verification_codes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("code", sa.String(length=6), nullable=False),
        sa.Column("purpose", sa.String(length=14), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "purpose IN ('registration', 'password_reset')",
            name="ck_verification_codes_verification_purpose",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_verification_codes_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_verification_codes"),
    )
    op.create_index(
        "ix_verification_codes_user_purpose",
        "verification_codes",
        ["user_id", "purpose"],
    )

    # --- projects ---
    op.create_table(
        "projects",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("file_path", sa.String(length=1024), nullable=False),
        sa.Column("file_format", sa.String(length=3), nullable=False),
        sa.Column("media_type", sa.String(length=5), nullable=False),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("duration_seconds", sa.Float(), nullable=False),
        sa.Column("sample_rate", sa.Integer(), nullable=True),
        sa.Column("has_audio_track", sa.Boolean(), nullable=False),
        sa.Column("source_language", sa.String(length=2), nullable=False),
        sa.Column(
            "status", sa.String(length=10), server_default="uploaded", nullable=False
        ),
        sa.Column("processing_step", sa.String(length=100), nullable=True),
        sa.Column("ai_summary", sa.Text(), nullable=True),
        *_timestamps(),
        sa.CheckConstraint(
            "file_format IN ('mp4', 'mp3', 'wav')", name="ck_projects_file_format"
        ),
        sa.CheckConstraint(
            "media_type IN ('video', 'audio')", name="ck_projects_media_type"
        ),
        sa.CheckConstraint(
            "source_language IN ('uk', 'en')", name="ck_projects_source_language"
        ),
        sa.CheckConstraint(
            "status IN ('uploaded', 'processing', 'ready', 'error', 'cancelled')",
            name="ck_projects_project_status",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_projects_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_projects"),
    )
    op.create_index("ix_projects_user_id", "projects", ["user_id"])
    op.create_index("ix_projects_status", "projects", ["status"])

    # --- subtitle_versions ---
    op.create_table(
        "subtitle_versions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=False),
        sa.Column("language", sa.String(length=2), nullable=False),
        sa.Column("is_original", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "is_ai_improved", sa.Boolean(), server_default="false", nullable=False
        ),
        *_timestamps(),
        sa.CheckConstraint(
            "language IN ('uk', 'en')", name="ck_subtitle_versions_subtitle_language"
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["projects.id"],
            name="fk_subtitle_versions_project_id_projects",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_subtitle_versions"),
    )
    op.create_index(
        "ix_subtitle_versions_project_id", "subtitle_versions", ["project_id"]
    )

    # --- subtitle_segments ---
    op.create_table(
        "subtitle_segments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("version_id", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("start_time_ms", sa.Integer(), nullable=False),
        sa.Column("end_time_ms", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.CheckConstraint(
            "start_time_ms >= 0", name="ck_subtitle_segments_start_non_negative"
        ),
        sa.CheckConstraint(
            "end_time_ms > start_time_ms",
            name="ck_subtitle_segments_end_after_start",
        ),
        sa.ForeignKeyConstraint(
            ["version_id"],
            ["subtitle_versions.id"],
            name="fk_subtitle_segments_version_id_subtitle_versions",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_subtitle_segments"),
        sa.UniqueConstraint(
            "version_id", "position", name="uq_subtitle_segments_version_position"
        ),
    )


def downgrade() -> None:
    op.drop_table("subtitle_segments")
    op.drop_table("subtitle_versions")
    op.drop_table("projects")
    op.drop_table("verification_codes")
    op.drop_table("users")

    # Recreate the prototype schema (revisions d164db987cb7 + ddc066ede000).
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=50), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("hashed_password", sa.String(length=128), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_id", "users", ["id"])
    op.create_table(
        "email_verifications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token", sa.String(length=255), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_email_verifications_token", "email_verifications", ["token"], unique=True
    )
    op.create_table(
        "projects",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("file_path", sa.String(), nullable=False),
        sa.Column("file_size_mb", sa.Float(), nullable=True),
        sa.Column("duration_seconds", sa.Float(), nullable=True),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_projects_id", "projects", ["id"])
    op.create_table(
        "subtitle_tracks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=False),
        sa.Column("language", sa.String(length=50), nullable=False),
        sa.Column("track_type", sa.String(length=50), nullable=False),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_subtitle_tracks_id", "subtitle_tracks", ["id"])
    op.create_table(
        "subtitle_segments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("track_id", sa.Integer(), nullable=False),
        sa.Column("start_time", sa.Float(), nullable=False),
        sa.Column("end_time", sa.Float(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["track_id"], ["subtitle_tracks.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_subtitle_segments_id", "subtitle_segments", ["id"])
