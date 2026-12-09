from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import ai, ats, auth, dashboard, linkedin, resumes, templates
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.database.base import Base
from app.database.pg_bootstrap import shutdown_embedded_postgres
from app.database.seed import seed_demo_data
from app.database.session import dispose_engine, get_engine, get_session_factory

settings = get_settings()


def _run_migrations_and_seed() -> None:
    engine = get_engine()
    alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
    if alembic_ini.exists():
        cfg = Config(str(alembic_ini))
        cfg.set_main_option("script_location", str(alembic_ini.parent / "alembic"))
        command.upgrade(cfg, "head")
    else:
        Base.metadata.create_all(bind=engine)

    SessionFactory = get_session_factory()
    db = SessionFactory()
    try:
        seed_demo_data(db)
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    _run_migrations_and_seed()
    yield
    dispose_engine()
    shutdown_embedded_postgres()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="AI Resume Builder, PDF/DOCX Parser, Weighted ATS Compatibility Engine & Local Ollama Assistant",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(dashboard.router, prefix=settings.API_V1_PREFIX)
app.include_router(templates.router, prefix=settings.API_V1_PREFIX)
app.include_router(resumes.router, prefix=settings.API_V1_PREFIX)
app.include_router(linkedin.router, prefix=settings.API_V1_PREFIX)
app.include_router(ats.router, prefix=settings.API_V1_PREFIX)
app.include_router(ai.router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["Health"])
def health_check() -> dict:
    return {"status": "ok", "service": settings.APP_NAME, "version": settings.APP_VERSION}
