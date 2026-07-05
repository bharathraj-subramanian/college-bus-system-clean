"""config.py — Gate Bridge configuration. Loaded once at startup."""
import os
from dotenv import load_dotenv

load_dotenv()

# ── Hardware ──────────────────────────────────────────────────────────────────
READER_HOST: str = os.getenv("READER_HOST", "192.168.1.100")
READER_PORT: int = int(os.getenv("READER_PORT", "8160"))

# ── Supabase ──────────────────────────────────────────────────────────────────
SUPABASE_URL: str | None = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_KEY: str | None = os.getenv("SUPABASE_SERVICE_KEY")

# ── Local SQLite fallback ─────────────────────────────────────────────────────
SQLITE_PATH: str = os.getenv("SQLITE_PATH", "./local_logs.db")

# ── Gate identity ─────────────────────────────────────────────────────────────
GATE_ID: str = os.getenv("COLLEGE_GATE_ID", "GATE_MAIN")

# ── Tuning constants ──────────────────────────────────────────────────────────
HEARTBEAT_INTERVAL_SECONDS: int = 30
DIRECTION_TIMEOUT_SECONDS: int = 60
NOISE_SUPPRESSION_SECONDS: int = 10
MAX_SYNC_RETRY: int = 3
EPC_REFRESH_INTERVAL_SECONDS: int = 300

def validate():
    """Raise ValueError with a clear message if any required variable is missing."""
    if not SUPABASE_URL:
        raise ValueError("SUPABASE_URL is not set in .env")
    if not SUPABASE_SERVICE_KEY:
        raise ValueError("SUPABASE_SERVICE_KEY is not set in .env")

validate()
