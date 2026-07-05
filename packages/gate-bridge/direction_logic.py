"""direction_logic.py — Determines bus direction from two-antenna RFID reads.

Antenna 1 (outside gate) → Antenna 2 (inside gate) = BUS ENTERING (IN)
Antenna 2 (inside gate)  → Antenna 1 (outside gate) = BUS LEAVING  (OUT)
"""
import logging
from datetime import datetime
from typing import Optional

import config

logger = logging.getLogger(__name__)

_State = dict  # {"last_antenna": int, "ts": datetime}


class DirectionDetector:
    """Stateful detector tracking per-EPC antenna sequence."""

    def __init__(self):
        self._state: dict[str, _State] = {}

    def determine_direction(self, epc: str, antenna_id: int) -> Optional[str]:
        """
        Returns "IN", "OUT", or None.
        None means: first read for this EPC, noise, or unexpected sequence.
        """
        now  = datetime.now()
        prev = self._state.get(epc)

        if prev is None:
            # First time we see this EPC — record and wait for second read
            self._state[epc] = {"last_antenna": antenna_id, "ts": now}
            logger.debug(f"EPC {epc}: first read on antenna {antenna_id}")
            return None

        elapsed = (now - prev["ts"]).total_seconds()

        # Noise suppression: same antenna within short window
        if prev["last_antenna"] == antenna_id and elapsed < config.NOISE_SUPPRESSION_SECONDS:
            logger.debug(f"EPC {epc}: same antenna {antenna_id} within {elapsed:.1f}s — suppressed")
            return None

        # Stale entry: too much time has passed — treat as fresh first read
        if elapsed > config.DIRECTION_TIMEOUT_SECONDS:
            logger.debug(f"EPC {epc}: stale ({elapsed:.0f}s) — resetting")
            self._state[epc] = {"last_antenna": antenna_id, "ts": now}
            return None

        # Direction determination
        if prev["last_antenna"] == 1 and antenna_id == 2:
            direction = "IN"
        elif prev["last_antenna"] == 2 and antenna_id == 1:
            direction = "OUT"
        else:
            # Unexpected (e.g., same antenna with noise timeout exceeded)
            self._state[epc] = {"last_antenna": antenna_id, "ts": now}
            return None

        self._state[epc] = {"last_antenna": antenna_id, "ts": now}
        logger.info(f"EPC {epc}: direction={direction} (ant {prev['last_antenna']}→{antenna_id}, {elapsed:.1f}s)")
        return direction

    def clean_stale_entries(self) -> int:
        """Remove entries older than DIRECTION_TIMEOUT_SECONDS. Returns count removed."""
        now = datetime.now()
        stale = [
            epc for epc, state in self._state.items()
            if (now - state["ts"]).total_seconds() > config.DIRECTION_TIMEOUT_SECONDS
        ]
        for epc in stale:
            del self._state[epc]
        if stale:
            logger.debug(f"Cleaned {len(stale)} stale EPC entries")
        return len(stale)
