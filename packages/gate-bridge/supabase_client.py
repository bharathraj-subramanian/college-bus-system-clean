"""supabase_client.py — Supabase integration for the gate bridge.

Uses the SERVICE ROLE KEY — bypasses RLS by design. This is correct behaviour
for a server-side process running on the Raspberry Pi.
"""
import logging
import socket
import time
from typing import Optional

from supabase import create_client, Client
import config

logger = logging.getLogger(__name__)


class SupabaseGateClient:
    """Wraps Supabase operations needed by the gate bridge."""

    def __init__(self):
        self._client: Client = create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)
        logger.info("Supabase client initialised (service role)")

    def log_entry(self, bus_number: int, direction: str, method: str = "RFID") -> bool:
        """Insert a bus_log entry. Returns True on success."""
        for attempt in range(1, config.MAX_SYNC_RETRY + 1):
            try:
                self._client.table("bus_logs").insert({
                    "bus_number": bus_number,
                    "direction":  direction,
                    "method":     method,
                }).execute()
                return True
            except Exception as e:
                logger.warning(f"Supabase log_entry attempt {attempt}/{config.MAX_SYNC_RETRY} failed: {e}")
                if attempt < config.MAX_SYNC_RETRY:
                    time.sleep(2)
        logger.error(f"Failed to log Bus {bus_number} {direction} after {config.MAX_SYNC_RETRY} retries")
        return False

    def fetch_epc_mapping(self) -> dict[str, int]:
        """Return {epc_uppercase: bus_number} for all buses with a configured EPC."""
        try:
            result = self._client.table("buses").select("rfid_epc, bus_number").not_.is_("rfid_epc", "null").execute()
            mapping = {row["rfid_epc"].upper(): row["bus_number"] for row in result.data}
            logger.info(f"Loaded {len(mapping)} EPC→bus mappings from Supabase")
            return mapping
        except Exception as e:
            logger.error(f"fetch_epc_mapping failed: {e}")
            return {}

    def send_heartbeat(self, gate_id: str, ip_address: Optional[str] = None) -> bool:
        """Upsert a heartbeat record for this gate."""
        try:
            ip = ip_address or self._get_local_ip()
            self._client.table("gate_heartbeats").upsert({
                "gate_id":    gate_id,
                "last_ping":  "now()",
                "ip_address": ip,
            }, on_conflict="gate_id").execute()
            return True
        except Exception as e:
            logger.error(f"send_heartbeat failed: {e}")
            return False

    @staticmethod
    def _get_local_ip() -> str:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            s.close()
            return ip
        except Exception:
            return "unknown"
