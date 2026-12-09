import os
import tempfile
from pathlib import Path

# Use isolated temporary SQLite database for fast deterministic unit/integration tests
_TEST_DB_DIR = tempfile.mkdtemp(prefix="resumepulse_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_TEST_DB_DIR) / 'test.db'}"
os.environ["USE_EMBEDDED_POSTGRES"] = "false"
os.environ["ENABLE_SENTENCE_TRANSFORMERS"] = "false"

import pytest
from fastapi.testclient import TestClient

from app.database.session import dispose_engine
from app.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c
    dispose_engine()
