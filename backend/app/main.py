import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from starlette.middleware.sessions import SessionMiddleware
from starlette.staticfiles import StaticFiles

from app.config import get_settings
from app.database import SessionLocal, engine
from app.media import ensure_media_root, media_root
from app.models import Base
from app.routers import admin, posts

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 起步阶段用 create_all 管理表结构;引入 Alembic 前重置 = DROP/CREATE DATABASE(见 README)
    if get_settings().auto_create_tables:
        try:
            Base.metadata.create_all(bind=engine)
        except OperationalError:
            logger.warning("database unreachable, skipped table bootstrap — check backend/.env")
    # 上传目录:容器启动即建好,避免首个上传请求才创建导致竞态
    try:
        ensure_media_root()
    except OSError:
        logger.warning("media root is not writable — check MEDIA_ROOT setting")
    yield


app = FastAPI(title="SakiBlog API", lifespan=lifespan)

cors_origins = get_settings().cors_origins
use_wildcard = "*" in cors_origins

# Session 先加(CORS 需保持最外层,后添加的中间件在外层)
app.add_middleware(SessionMiddleware, secret_key=get_settings().secret_key, max_age=7 * 24 * 3600)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[] if use_wildcard else cors_origins,
    allow_origin_regex=r"^https?://.*" if use_wildcard else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(posts.router)
app.include_router(admin.router)

# 上传图片的静态服务;check_dir=False,因为目录在 lifespan 里创建
MEDIA_PREFIX = get_settings().media_url_prefix
app.mount(
    MEDIA_PREFIX,
    StaticFiles(directory=str(media_root().resolve()), check_dir=False),
    name="media",
)


@app.middleware("http")
async def media_headers(request, call_next):
    """静态图片强制 nosniff:即便有人把 PNG 魔数塞进 HTML,浏览器也不会当脚本执行。"""
    response = await call_next(request)
    if request.url.path.startswith(MEDIA_PREFIX):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return response


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    try:
        with SessionLocal() as session:
            session.execute(text("SELECT 1"))
        database = "up"
    except OperationalError:
        database = "down"
    return {"status": "ok", "database": database}
