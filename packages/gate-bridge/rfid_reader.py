"""rfid_reader.py — Chainway UR4 UHF RFID reader over TCP socket.

Auto-detects binary vs XML protocol from the first byte received.
Binary: first byte < 0x20
XML:    first byte >= 0x20
"""
import socket
import time
import logging
import xml.etree.ElementTree as ET
from datetime import datetime
from typing import Generator, Optional

import config

logger = logging.getLogger(__name__)

TagRead = dict  # {epc: str, antenna_id: int, rssi: int, timestamp: datetime}


class RFIDReader:
    """Manages TCP connection to the Chainway UR4 reader."""

    def __init__(self, host: str = config.READER_HOST, port: int = config.READER_PORT):
        self.host = host
        self.port = port
        self._sock: Optional[socket.socket] = None
        self._protocol: Optional[str] = None  # "binary" or "xml"

    # ── Connection ─────────────────────────────────────────────────────────────

    def connect(self) -> None:
        """Open TCP connection with exponential backoff."""
        delays = [0.5, 1, 2, 4, 8, 16]
        for attempt, delay in enumerate(delays, start=1):
            try:
                sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                sock.settimeout(5)
                sock.connect((self.host, self.port))
                self._sock = sock
                self._protocol = None  # reset for re-detection
                logger.info(f"Connected to RFID reader at {self.host}:{self.port}")
                return
            except (socket.error, OSError) as e:
                logger.warning(f"Connect attempt {attempt}/6 failed: {e}. Retrying in {delay}s...")
                time.sleep(delay)
        raise ConnectionError(f"Could not connect to RFID reader at {self.host}:{self.port} after 6 attempts")

    def disconnect(self) -> None:
        if self._sock:
            try:
                self._sock.close()
            except Exception:
                pass
            self._sock = None

    def reconnect(self) -> None:
        logger.info("Reconnecting to RFID reader...")
        self.disconnect()
        time.sleep(2)
        self.connect()

    # ── Main listen loop ───────────────────────────────────────────────────────

    def listen(self) -> Generator[TagRead, None, None]:
        """Infinite generator yielding parsed tag reads."""
        buf = bytearray()

        while True:
            try:
                chunk = self._sock.recv(1024)
                if not chunk:
                    logger.warning("Reader closed connection — reconnecting")
                    self.reconnect()
                    buf = bytearray()
                    continue

                buf.extend(chunk)

                # Auto-detect protocol on first data
                if self._protocol is None and buf:
                    self._protocol = "binary" if buf[0] < 0x20 else "xml"
                    logger.info(f"Auto-detected protocol: {self._protocol}")

                if self._protocol == "binary":
                    frames, buf = self._extract_binary_frames(buf)
                    for frame in frames:
                        yield frame
                else:
                    frames, buf = self._extract_xml_frames(buf)
                    for frame in frames:
                        yield frame

            except socket.timeout:
                continue  # Normal — no data in this window
            except (socket.error, OSError) as e:
                logger.error(f"Socket error: {e} — reconnecting")
                self.reconnect()
                buf = bytearray()

    # ── Binary frame parser ────────────────────────────────────────────────────

    def _extract_binary_frames(self, buf: bytearray) -> tuple[list[TagRead], bytearray]:
        """
        UR4 binary auto-report frame:
        [addr:1][cmd:1][data_len:1][epc:N bytes][antenna:1][rssi:1][read_count:2]
        epc length = data_len - 4
        """
        results = []
        MIN_FRAME = 6  # minimum bytes for a parseable frame header

        while len(buf) >= MIN_FRAME:
            data_len = buf[2]
            epc_len  = data_len - 4
            total    = 3 + data_len  # addr + cmd + data_len_byte + data

            if epc_len < 0 or len(buf) < total:
                break  # Incomplete frame — wait for more data

            epc_bytes   = buf[3: 3 + epc_len]
            antenna_id  = buf[3 + epc_len]
            rssi_raw    = buf[3 + epc_len + 1]
            # rssi_raw is unsigned; convert to negative dBm (UR4 convention)
            rssi        = -(rssi_raw if rssi_raw <= 127 else rssi_raw - 256)

            epc = epc_bytes.hex().upper()
            if epc:
                results.append({
                    "epc":        epc,
                    "antenna_id": antenna_id,
                    "rssi":       rssi,
                    "timestamp":  datetime.now(),
                })

            buf = buf[total:]

        return results, buf

    # ── XML frame parser ───────────────────────────────────────────────────────

    def _extract_xml_frames(self, buf: bytearray) -> tuple[list[TagRead], bytearray]:
        """Extract complete <TagReport> XML frames from the buffer."""
        results = []
        text    = buf.decode("utf-8", errors="ignore")
        end_tag = "</TagReport>"

        while end_tag in text:
            end_idx = text.index(end_tag) + len(end_tag)
            fragment = text[:end_idx]
            text     = text[end_idx:]

            parsed = self._parse_xml_frame(fragment)
            if parsed:
                results.append(parsed)

        return results, bytearray(text.encode("utf-8"))

    def _parse_xml_frame(self, xml_str: str) -> Optional[TagRead]:
        try:
            root = ET.fromstring(xml_str)
            epc_el      = root.find("EPC")
            if epc_el is None:
                epc_el = root.find("epc")
            antenna_el  = root.find("Antenna")
            if antenna_el is None:
                antenna_el = root.find("antenna")
            if antenna_el is None:
                antenna_el = root.find("AntennaID")
            rssi_el     = root.find("RSSI")
            if rssi_el is None:
                rssi_el = root.find("rssi")

            epc = (epc_el.text or "").strip().upper() if epc_el is not None else ""
            if not epc:
                return None

            antenna_id = int(antenna_el.text or "1") if antenna_el is not None else 1
            rssi       = int(rssi_el.text or "0") if rssi_el is not None else 0

            return {"epc": epc, "antenna_id": antenna_id, "rssi": rssi, "timestamp": datetime.now()}
        except Exception as e:
            logger.debug(f"XML parse error: {e}")
            return None
