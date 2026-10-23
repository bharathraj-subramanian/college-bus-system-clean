"""simulate_reader.py — Fake UR4 RFID reader for local testing.

Acts as a TCP *server* on READER_HOST:READER_PORT (the same address main.py's
RFIDReader connects to as a client) and sends XML <TagReport> frames on demand,
so you can exercise the full gate-bridge pipeline (direction detection ->
SQLite -> Supabase -> heartbeat) without any real RFID hardware or tags.

Usage:
    1. In packages/gate-bridge/.env, set:
         READER_HOST=127.0.0.1
         READER_PORT=8160
       (Supabase vars still need to be set for main.py to run — the sim itself
       doesn't touch Supabase.)
    2. Start this simulator FIRST (it must be listening before main.py connects):
         python simulate_reader.py
    3. In another terminal, start the real bridge:
         python main.py
    4. At the simulator's prompt, type commands to simulate tag reads:
         101 in       -> simulates bus 101 entering (antenna 1 then antenna 2)
         101 out      -> simulates bus 101 leaving  (antenna 2 then antenna 1)
         epc EPC0000000101 1   -> raw: send one read for this EPC on antenna 1
         quit

Bus EPCs in the seed data follow the pattern EPC{bus_number:010d}, e.g. bus 101
-> "EPC0000000101" (see supabase/migrations/002_real_data_seed.sql). "101 in"
and "101 out" build that EPC for you automatically.
"""
import os
import socket
import sys
import time

from dotenv import load_dotenv

load_dotenv()

HOST = os.getenv("READER_HOST", "127.0.0.1")
PORT = int(os.getenv("READER_PORT", "8160"))

ANTENNA_GAP_SECONDS = 2.0  # delay between the two antenna reads in a simulated pass


def build_frame(epc: str, antenna_id: int, rssi: int = -60) -> bytes:
    xml = (
        f"<TagReport><EPC>{epc}</EPC>"
        f"<Antenna>{antenna_id}</Antenna>"
        f"<RSSI>{rssi}</RSSI></TagReport>"
    )
    return xml.encode("utf-8")


def bus_epc(bus_number: int) -> str:
    return f"EPC{bus_number:010d}"


def send(conn: socket.socket, epc: str, antenna_id: int) -> None:
    conn.sendall(build_frame(epc, antenna_id))
    print(f"  -> sent EPC={epc} antenna={antenna_id}")


def run_command(conn: socket.socket, line: str) -> bool:
    """Returns False to stop the simulator."""
    parts = line.strip().split()
    if not parts:
        return True

    cmd = parts[0].lower()

    if cmd in ("quit", "exit"):
        return False

    if cmd == "epc" and len(parts) == 3:
        send(conn, parts[1].upper(), int(parts[2]))
        return True

    if len(parts) == 2 and parts[0].isdigit() and parts[1].lower() in ("in", "out"):
        bus_number = int(parts[0])
        direction = parts[1].lower()
        epc = bus_epc(bus_number)
        first_ant, second_ant = (1, 2) if direction == "in" else (2, 1)
        send(conn, epc, first_ant)
        time.sleep(ANTENNA_GAP_SECONDS)
        send(conn, epc, second_ant)
        return True

    print("  ! unrecognized command. Examples: '101 in', '101 out', 'epc EPC0000000101 1', 'quit'")
    return True


def main() -> None:
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((HOST, PORT))
    server.listen(1)
    print(f"Fake RFID reader listening on {HOST}:{PORT}")
    print("Waiting for gate-bridge (main.py) to connect...")

    conn, addr = server.accept()
    print(f"gate-bridge connected from {addr}\n")
    print("Commands: '<bus_number> in' | '<bus_number> out' | 'epc <EPC> <antenna>' | 'quit'")

    try:
        while True:
            line = input("> ")
            if not run_command(conn, line):
                break
    except (KeyboardInterrupt, EOFError):
        pass
    finally:
        conn.close()
        server.close()
        print("Simulator stopped.")


if __name__ == "__main__":
    sys.exit(main() or 0)
