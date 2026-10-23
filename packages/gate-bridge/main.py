"""main.py — College Bus Gate RFID Bridge entry point.

Runs on Raspberry Pi 5. Reads RFID tags from the Chainway UR4 reader,
determines bus direction, and logs to both Supabase and local SQLite.
"""
import logging
import sys
import threading
import time

import config
from rfid_reader     import RFIDReader
from direction_logic import DirectionDetector
from supabase_client import SupabaseGateClient
from local_db        import LocalDB
from heartbeat       import HeartbeatService

# ── Console encoding ──────────────────────────────────────────────────────────
# The banner uses box-drawing characters and the log messages use "→". On the Pi
# stdout is UTF-8 so these are fine, but a Windows console defaults to cp1252 and
# raises UnicodeEncodeError, killing the bridge at startup. Force UTF-8 and
# degrade unmappable characters rather than crash.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass  # Already UTF-8, or a stream that doesn't support reconfigure.

# ── Logging setup ─────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


class EpcMapping:
    """Thread-safe EPC→bus_number lookup.

    The refresher swaps the whole dict in one reference rebind (atomic under the
    GIL) instead of clear()+update(), so a tag read landing mid-refresh can never
    observe a partially-populated — or momentarily empty — map and drop a bus.
    """

    def __init__(self, initial: dict[str, int]):
        self._map = dict(initial)

    def get(self, epc: str) -> int | None:
        return self._map.get(epc)

    def replace(self, new_map: dict[str, int]) -> None:
        self._map = dict(new_map)

    def __len__(self) -> int:
        return len(self._map)


def epc_refresh_thread(supabase: SupabaseGateClient, mapping: EpcMapping, interval: int):
    """Background thread that refreshes EPC→bus mapping every N seconds."""
    while True:
        time.sleep(interval)
        try:
            new_mapping = supabase.fetch_epc_mapping()
            if not new_mapping:
                # fetch_epc_mapping() returns {} on error — keep the last known
                # good map rather than blinding the reader until the next cycle.
                logger.warning("EPC refresh returned no rows — keeping previous mapping")
                continue
            mapping.replace(new_mapping)
            logger.info(f"EPC mapping refreshed: {len(mapping)} buses")
        except Exception as e:
            logger.error(f"EPC refresh failed: {e}")


def sqlite_sync_thread(local_db: LocalDB, supabase: SupabaseGateClient, interval: int = 300):
    """Background thread that pushes unsynced SQLite rows to Supabase every 5 min."""
    while True:
        time.sleep(interval)
        try:
            local_db.sync_to_supabase(supabase)
        except Exception as e:
            logger.error(f"SQLite sync error: {e}")


def print_banner(mapping: EpcMapping):
    print("\n" + "═" * 60)
    print("  College Bus Gate RFID Bridge")
    print(f"  Reader:  {config.READER_HOST}:{config.READER_PORT}")
    print(f"  Gate ID: {config.GATE_ID}")
    print(f"  Buses loaded: {len(mapping)}")
    print("═" * 60 + "\n")


def main():
    logger.info("Starting College Bus Gate Bridge...")

    supabase   = SupabaseGateClient()
    local_db   = LocalDB()
    reader     = RFIDReader()
    detector   = DirectionDetector()

    # Initial EPC mapping
    epc_mapping = EpcMapping(supabase.fetch_epc_mapping())

    # Run a startup sync (push any logs that failed last session)
    local_db.sync_to_supabase(supabase)

    # Start background threads
    HeartbeatService(supabase).start()

    threading.Thread(
        target=epc_refresh_thread,
        args=(supabase, epc_mapping, config.EPC_REFRESH_INTERVAL_SECONDS),
        daemon=True,
    ).start()

    threading.Thread(
        target=sqlite_sync_thread,
        args=(local_db, supabase),
        daemon=True,
    ).start()

    print_banner(epc_mapping)

    # Connect to reader
    try:
        reader.connect()
    except ConnectionError as e:
        logger.critical(f"Cannot connect to RFID reader: {e}")
        sys.exit(1)

    # ── Main loop ─────────────────────────────────────────────────────────────
    read_count = 0
    try:
        for tag in reader.listen():
            read_count += 1

            # Periodic stale entry cleanup
            if read_count % 100 == 0:
                detector.clean_stale_entries()

            epc        = tag["epc"].upper().strip()
            bus_number = epc_mapping.get(epc)

            if not bus_number:
                logger.debug(f"Unknown EPC: {epc}")
                continue

            direction = detector.determine_direction(epc, tag["antenna_id"])

            if direction:
                logger.info(
                    f"Bus {bus_number} → {direction} "
                    f"(ant={tag['antenna_id']}, rssi={tag['rssi']} dBm)"
                )

                # Always save locally first (guarantees no data loss)
                log_id, log_ts = local_db.insert_log(bus_number, direction, "RFID")

                # Then push to Supabase. On success the local row MUST be marked
                # synced, otherwise sqlite_sync_thread replays it and Supabase
                # ends up with two rows for a single gate event.
                ok = supabase.log_entry(bus_number, direction, "RFID", log_ts)
                if ok:
                    local_db.mark_synced(log_id)
                else:
                    logger.warning(
                        f"Bus {bus_number} {direction} saved locally only — "
                        f"Supabase unreachable, will retry on next sync"
                    )

    except KeyboardInterrupt:
        logger.info("Shutdown signal received...")
    finally:
        reader.disconnect()
        logger.info("Gate bridge stopped.")


if __name__ == "__main__":
    main()
