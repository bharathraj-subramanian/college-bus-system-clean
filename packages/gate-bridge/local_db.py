"""local_db.py — SQLite fallback for when Supabase is unreachable."""
import sqlite3
import logging
from datetime import datetime, timezone
from typing import Optional

import config

logger = logging.getLogger(__name__)


class LocalDB:
    """Persists bus log entries locally and syncs them to Supabase when available."""

    def __init__(self, db_path: str = config.SQLITE_PATH):
        self._path = db_path
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self):
        with self._connect() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS bus_logs (
                    id          INTEGER PRIMARY KEY AUTOINCREMENT,
                    bus_number  INTEGER NOT NULL,
                    direction   TEXT    NOT NULL,
                    method      TEXT    NOT NULL DEFAULT 'RFID',
                    timestamp   TEXT    NOT NULL,
                    synced      INTEGER NOT NULL DEFAULT 0
                )
            """)
        logger.debug(f"SQLite initialised at {self._path}")

    def insert_log(self, bus_number: int, direction: str, method: str = "RFID",
                   timestamp: Optional[str] = None) -> tuple[int, str]:
        """Insert an unsynced log row.

        Returns (rowid, timestamp). The caller must pass the rowid to
        mark_synced() once the row reaches Supabase, and should reuse the
        returned timestamp so the local and remote rows agree.
        """
        ts = timestamp or datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO bus_logs (bus_number, direction, method, timestamp) VALUES (?,?,?,?)",
                (bus_number, direction, method, ts),
            )
            return int(cur.lastrowid), ts

    def get_unsynced_logs(self, limit: int = 100) -> list[dict]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM bus_logs WHERE synced=0 ORDER BY id ASC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(row) for row in rows]

    def mark_synced(self, log_id: int) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE bus_logs SET synced=1 WHERE id=?", (log_id,))

    def sync_to_supabase(self, client) -> tuple[int, int]:
        """Push unsynced rows to Supabase. Returns (success_count, fail_count)."""
        rows = self.get_unsynced_logs()
        success = fail = 0
        for row in rows:
            # Replay the ORIGINAL event time, not the sync time — otherwise logs
            # buffered during an outage all land with the same wrong timestamp.
            ok = client.log_entry(
                row["bus_number"], row["direction"], row["method"], row["timestamp"]
            )
            if ok:
                self.mark_synced(row["id"])
                success += 1
            else:
                fail += 1
        if rows:
            logger.info(f"SQLite sync: {success} synced, {fail} failed out of {len(rows)}")
        return success, fail
