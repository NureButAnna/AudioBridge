from fastapi import HTTPException, status


class SubtitleVersionNotFoundError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subtitle version not found",
        )


class GenerationInProgressError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            detail="Subtitle generation is already in progress",
        )


class NotProcessingError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            detail="Project is not being processed",
        )


class NoAudioTrackError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Media file has no audio track",
        )


class OriginalVersionMissingError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            detail="Generate original subtitles first",
        )


class SameLanguageTranslationError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Target language matches the original subtitles language",
        )


class AIServiceUnavailableError(HTTPException):
    def __init__(
        self, detail: str = "AI service failed to process the request"
    ) -> None:
        super().__init__(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)


class AIServiceNotImplementedError(HTTPException):
    def __init__(self) -> None:
        super().__init__(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="The configured AI service is not implemented yet",
        )
