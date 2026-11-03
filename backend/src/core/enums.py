from enum import StrEnum

from sqlalchemy import Enum as SAEnum


class Language(StrEnum):
    UK = "uk"
    EN = "en"


def str_enum_column(enum_cls: type[StrEnum], name: str) -> SAEnum:
    """VARCHAR + CHECK constraint instead of a native PG enum.

    Stores enum *values* (``"uk"``), not member names (``"UK"``), and avoids
    the ``ALTER TYPE`` pain native enums bring to migrations.
    """
    return SAEnum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=max(len(m.value) for m in enum_cls),
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
    )
