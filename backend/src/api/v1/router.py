from fastapi import APIRouter

from src.modules.auth.router import router as auth_router
from src.modules.projects.router import router as projects_router
from src.modules.subtitles.router import router as subtitles_router
from src.modules.users.router import router as users_router

api_v1_router = APIRouter()

api_v1_router.include_router(auth_router)
api_v1_router.include_router(projects_router)
api_v1_router.include_router(subtitles_router)
api_v1_router.include_router(users_router)
