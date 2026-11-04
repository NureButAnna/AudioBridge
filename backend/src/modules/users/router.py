from fastapi import APIRouter, Request, status

from src.core.db_helper import SessionDep
from src.core.rate_limit import limiter
from src.core.schemas import MessageResponse
from src.modules.auth.dependencies import CurrentUser
from src.modules.users import service
from src.modules.users.schemas import (
    ChangePasswordRequest,
    UserResponse,
    UserUpdate,
)

router = APIRouter(prefix="/users", tags=["Users"])


@router.patch("/me", response_model=UserResponse)
async def update_me(
    data: UserUpdate, user: CurrentUser, session: SessionDep
) -> UserResponse:
    updated = await service.update_profile(session, user, data)
    return UserResponse.model_validate(updated)


@router.patch("/me/password", response_model=MessageResponse)
@limiter.limit("5/minute")
async def change_password(
    request: Request,
    data: ChangePasswordRequest,
    user: CurrentUser,
    session: SessionDep,
) -> MessageResponse:
    await service.change_password(session, user, data)
    return MessageResponse(message="Password has been changed successfully.")


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(user: CurrentUser, session: SessionDep) -> None:
    await service.delete_account(session, user)
