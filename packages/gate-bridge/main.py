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

# ── Logging setup ─────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


def epc_refresh_thread(supabase: SupabaseGateClient, mapping: dict, interval: int):
    """Background thread that refreshes EPC→bus mapping every N seconds."""
    while True:
        time.sleep(interval)
        try:
            new_mapping = supabase.fetch_epc_mapping()
            mapping.clear()
            mapping.update(new_mapping)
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


def print_banner(mapping: dict):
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
    epc_mapping: dict[str, int] = supabase.fetch_epc_mapping()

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
                local_db.insert_log(bus_number, direction, "RFID")

                # Then push to Supabase
                ok = supabase.log_entry(bus_number, direction, "RFID")
                if not ok:
                    logger.warning(
                        f"Bus {bus_number} {direction} saved locally only — Supabase unreachable"
                    )
 
    except KeyboardInterrupt:
        logger.info("Shutdown signal received...")
    finally:
        reader.disconnect()
        logger.info("Gate bridge stopped.")


if __name__ == "__main__":
    main()
