"""heartbeat.py — Background thread that pings Supabase every 30 seconds."""
import logging
import threading
import time

import config

logger = logging.getLogger(__name__)


class HeartbeatService:
    def __init__(self, client, gate_id: str = config.GATE_ID,
                 interval: int = config.HEARTBEAT_INTERVAL_SECONDS):
        self._client   = client
        self._gate_id  = gate_id
        self._interval = interval
        self._thread   = threading.Thread(target=self._run, daemon=True)

    def start(self):
        self._thread.start()
        logger.info(f"Heartbeat service started (interval={self._interval}s, gate_id={self._gate_id})")

    def _run(self):
        while True:
            try:
                ok = self._client.send_heartbeat(self._gate_id)
                logger.debug(f"Heartbeat {'sent' if ok else 'FAILED'}")
            except Exception as e:
                logger.error(f"Heartbeat error: {e}")
            time.sleep(self._interval)
