from fastapi import HTTPException, status

MB = 1024 * 1024


class ProjectNotFoundError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND, detail="Project not found"
        )


class UnsupportedFileFormatError(HTTPException):
    def __init__(self, allowed: list[str]) -> None:
        super().__init__(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file format. Allowed: {', '.join(allowed)}",
        )


class InvalidMediaFileError(HTTPException):
    def __init__(self, detail: str) -> None:
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=detail
        )


class FileTooLargeHTTPError(HTTPException):
    def __init__(self, max_bytes: int) -> None:
        super().__init__(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds the maximum size of {max_bytes // MB} MB",
        )


class MediaTooLongError(HTTPException):
    def __init__(self, max_seconds: int) -> None:
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Media exceeds the maximum duration of {max_seconds // 60} minutes",
        )


class StorageQuotaExceededError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="Storage quota exceeded",
        )


class ProjectBusyError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            detail="Project is currently being processed",
        )


class MediaFileMissingError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Media file not found",
        )
