import os
from pathlib import Path
import socket

import psutil
import psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT

from app.core.config import get_settings

_PG_SERVER_HANDLE = None
_STARTED_BY_THIS_PROCESS = False


def _can_connect_postgres(sqlalchemy_url: str) -> bool:
    """Return True if a PostgreSQL instance is already reachable at sqlalchemy_url."""
    if not sqlalchemy_url.startswith("postgresql"):
        return False
    pg_url = sqlalchemy_url.replace("postgresql+psycopg2://", "postgresql://")
    try:
        conn = psycopg2.connect(pg_url, connect_timeout=2)
        conn.close()
        return True
    except Exception:
        return False


def _ensure_database_exists(base_uri: str, db_name: str) -> None:
    """Create db_name on the target PostgreSQL server if it does not yet exist."""
    pg_uri = base_uri.replace("postgresql+psycopg2://", "postgresql://")
    conn = psycopg2.connect(pg_uri)
    conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (db_name,))
            if not cur.fetchone():
                cur.execute(f'CREATE DATABASE "{db_name}"')
    finally:
        conn.close()


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _cleanup_orphaned_pgdata_processes(pgdata: Path) -> None:
    """Terminate orphaned postgres processes holding pgdata locks if server is unresponsive."""
    for proc in psutil.process_iter(attrs=["name", "exe"]):
        try:
            name = (proc.info.get("name") or "").lower()
            exe = (proc.info.get("exe") or "").lower()
            if "postgres" in name and "pgserver" in exe:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except psutil.TimeoutExpired:
                    proc.kill()
        except Exception:
            pass
    pid_file = pgdata / "postmaster.pid"
    if pid_file.exists():
        try:
            pid_file.unlink()
        except Exception:
            pass


def _try_reuse_running_pgdata(pgdata: Path) -> str | None:
    """If postmaster.pid points to a live, accepting embedded Postgres instance, reuse it."""
    pid_file = pgdata / "postmaster.pid"
    if not pid_file.exists():
        return None
    try:
        lines = pid_file.read_text(encoding="utf-8").splitlines()
        if len(lines) >= 6:
            port = lines[3].strip()
            host = lines[5].strip() or "127.0.0.1"
            base_uri = f"postgresql://postgres@{host}:{port}/postgres"
            if _can_connect_postgres(base_uri):
                _ensure_database_exists(base_uri, "resume_ats_db")
                return f"postgresql+psycopg2://postgres@{host}:{port}/resume_ats_db"
    except Exception:
        pass
    return None


def _start_existing_pgdata_cleanly(pgdata: Path) -> str | None:
    """Start an already-initialized pgdata directory with log file outside pgdata (avoids Windows fsync sharing violation)."""
    if not (pgdata / "PG_VERSION").exists():
        return None
    from pgserver._commands import pg_ctl

    port = _find_free_port()
    log_path = pgdata.parent / "pgserver.log"
    pg_ctl(
        [
            "-w",
            "-o", '-h "127.0.0.1"',
            "-o", f"-p {port}",
            "-l", str(log_path),
            "start",
        ],
        pgdata=pgdata,
        timeout=20,
    )
    base_uri = f"postgresql://postgres@127.0.0.1:{port}/postgres"
    _ensure_database_exists(base_uri, "resume_ats_db")
    return f"postgresql+psycopg2://postgres@127.0.0.1:{port}/resume_ats_db"


def resolve_database_url() -> str:
    """Resolve the active PostgreSQL SQLAlchemy URI, bootstrapping embedded pgserver if needed."""
    global _PG_SERVER_HANDLE, _STARTED_BY_THIS_PROCESS
    settings = get_settings()

    env_override = os.getenv("DATABASE_URL")
    if env_override and not env_override.startswith("postgresql"):
        return env_override

    if _can_connect_postgres(settings.DATABASE_URL):
        return settings.DATABASE_URL

    if not settings.USE_EMBEDDED_POSTGRES:
        return settings.DATABASE_URL

    import pgserver

    pgdata = Path(settings.EMBEDDED_PG_DATA_DIR).expanduser().resolve()
    pgdata.parent.mkdir(parents=True, exist_ok=True)

    reused = _try_reuse_running_pgdata(pgdata)
    if reused:
        return reused

    if (pgdata / "postmaster.pid").exists():
        _cleanup_orphaned_pgdata_processes(pgdata)

    started_uri = _start_existing_pgdata_cleanly(pgdata)
    if started_uri:
        _STARTED_BY_THIS_PROCESS = True
        return started_uri

    if _PG_SERVER_HANDLE is None:
        _PG_SERVER_HANDLE = pgserver.get_server(pgdata, cleanup_mode="stop")
        _STARTED_BY_THIS_PROCESS = True

    base_uri = _PG_SERVER_HANDLE.get_uri(database="postgres")
    _ensure_database_exists(base_uri, "resume_ats_db")
    target_uri = _PG_SERVER_HANDLE.get_uri(database="resume_ats_db")
    if target_uri.startswith("postgresql://"):
        target_uri = target_uri.replace("postgresql://", "postgresql+psycopg2://", 1)
    return target_uri


def shutdown_embedded_postgres() -> None:
    """Cleanly stop embedded pgserver only if started by this process."""
    global _PG_SERVER_HANDLE, _STARTED_BY_THIS_PROCESS
    env_db = os.getenv("DATABASE_URL", "")
    if env_db and not env_db.startswith("postgresql"):
        return

    if _PG_SERVER_HANDLE is not None:
        try:
            _PG_SERVER_HANDLE.cleanup()
        except Exception:
            pass
        _PG_SERVER_HANDLE = None
        _STARTED_BY_THIS_PROCESS = False
        return

    if not _STARTED_BY_THIS_PROCESS:
        return

    settings = get_settings()
    pgdata = Path(settings.EMBEDDED_PG_DATA_DIR).expanduser().resolve()
    if (pgdata / "postmaster.pid").exists():
        try:
            from pgserver._commands import pg_ctl

            pg_ctl(["-m", "fast", "stop"], pgdata=pgdata, timeout=10)
        except Exception:
            pass
    _STARTED_BY_THIS_PROCESS = False
