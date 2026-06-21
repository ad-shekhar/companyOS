"""Pytest configuration for the CompanyOS backend smoke test.

Everything that must be in place *before* the FastAPI app is imported is done at
module import time (top of this file), because the app builds several singletons
at import: the settings object (reads SQLITE_DB_PATH + API keys), the Qdrant
client, and the LangGraph instance. Setting env vars or monkeypatching after the
import would be too late.
"""
import os
import sys
import shutil
import tempfile
from pathlib import Path

# ---------------------------------------------------------------------------
# 1. Make the `src` package importable (the app uses `from src.main import app`,
#    which requires the backend/ directory to be on sys.path). Use pathlib so
#    this works identically on Windows and Linux.
# ---------------------------------------------------------------------------
BACKEND_DIR = Path(__file__).resolve().parent.parent  # .../backend
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# ---------------------------------------------------------------------------
# 2. Point persistence at an isolated, throwaway SQLite database. main.py reads
#    settings.SQLITE_DB_PATH at import time, so this env var must be set first.
# ---------------------------------------------------------------------------
_TMP_DIR = Path(tempfile.mkdtemp(prefix="companyos_smoke_"))
os.environ["SQLITE_DB_PATH"] = str(_TMP_DIR / "test_companyos.db")

# ---------------------------------------------------------------------------
# 3. Neutralize every external-service credential so the offline fallback paths
#    run: no real Gemini calls (-> DummyEmbedder + rule-based synthesis) and no
#    real GitHub/Slack/Jira/Datadog calls (-> mock connector data). Env vars take
#    priority over any backend/.env file in pydantic-settings, so blanking them
#    here is authoritative regardless of where pytest is invoked from.
# ---------------------------------------------------------------------------
for _key in (
    "GEMINI_API_KEY",
    "GITHUB_TOKEN", "GITHUB_ORG",
    "SLACK_BOT_TOKEN", "SLACK_WEBHOOK_URL", "SLACK_TEAM_ID",
    "JIRA_API_TOKEN", "JIRA_EMAIL", "JIRA_DOMAIN",
    "DATADOG_API_KEY", "DATADOG_APP_KEY",
    "PAGERDUTY_KEY",
):
    os.environ[_key] = ""

# Keep Qdrant on the "local" code path (it is then redirected to in-memory below).
os.environ["USE_LOCAL_QDRANT"] = "True"

# ---------------------------------------------------------------------------
# 4. Force Qdrant into in-memory mode. There is no env knob for this in the
#    codebase (vector_db._init_qdrant hardcodes an on-disk path), so we patch the
#    QdrantClient constructor before the vector_db singleton is built. Patching
#    the attribute on the qdrant_client package means vector_db's
#    `from qdrant_client import QdrantClient` picks up the wrapper.
# ---------------------------------------------------------------------------
import qdrant_client  # noqa: E402

_REAL_QDRANT_CLIENT = qdrant_client.QdrantClient


def _in_memory_qdrant_client(*_args, **_kwargs):
    """Ignore any requested path/url and always return an in-memory instance."""
    return _REAL_QDRANT_CLIENT(location=":memory:")


qdrant_client.QdrantClient = _in_memory_qdrant_client

# ---------------------------------------------------------------------------
# 5. Now it is safe to import the app and the test client.
# ---------------------------------------------------------------------------
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from src.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    """A synchronous FastAPI TestClient.

    Used as a context manager so the app's lifespan runs — that is what creates
    the SQLite tables, seeds the property graph, and seeds the in-memory Qdrant
    collections the smoke test depends on.
    """
    with TestClient(app) as test_client:
        yield test_client


def pytest_sessionfinish(session, exitstatus):  # noqa: ARG001
    """Restore the patched client and remove the temp SQLite directory."""
    qdrant_client.QdrantClient = _REAL_QDRANT_CLIENT
    shutil.rmtree(_TMP_DIR, ignore_errors=True)
