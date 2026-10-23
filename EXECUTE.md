# EXECUTE — start everything

Copy-paste runbook for bringing the whole system up locally. Every command here
was run and verified against the live project.

- First-time setup (Supabase link, migrations, env vars) → **[RUNNING.md](RUNNING.md)**
- Architecture, hardware, deployment → **[README.md](README.md)**

Project: `eqdvjiajzzzlvqwprogm` · Repo root: `c:\Users\bhara\clgp\college-bus-system-clean`

---

## TL;DR

Five terminals, all from the repo root except where noted.

```bash
npm run dev:admin                                   # 1  :5173
npm run dev:student                                 # 2  :5174
npm run dev:gate                                    # 3  :5175
npm run dev:driver                                  # 4  :8081
cd packages/gate-bridge && python simulate_reader.py  # 5a backend (fake reader)
cd packages/gate-bridge && python main.py             # 5b backend (bridge)
```

Then open http://localhost:5173, http://localhost:5174, http://localhost:5175.

---

## 1. Frontends

| Terminal | Command | URL | What it is |
|---|---|---|---|
| 1 | `npm run dev:admin` | http://localhost:5173 | Admin panel |
| 2 | `npm run dev:student` | http://localhost:5174 | Student portal |
| 3 | `npm run dev:gate` | http://localhost:5175 | Gate / security monitor |
| 4 | `npm run dev:driver` | http://localhost:8081 | Driver app (Expo + Metro) |

Ports are pinned with `strictPort` in each `vite.config.ts`, so a clash fails
loudly instead of silently sliding to the next free port. To clear stale ones:

```bash
npx kill-port 5173 5174 5175 8081
```

`npm run dev:driver` prints a QR code — scan with **Expo Go**. Background GPS
needs a dev build (`npx expo run:android`), not Expo Go.

### Logging in

Staff accounts were created during setup:

| Portal | Email |
|---|---|
| Admin (5173) | `admin@college.edu` |
| Gate (5175)  | `gate@college.edu` |

Passwords were set at creation time — reset either from **Dashboard →
Authentication → Users** if you don't have them. They are deliberately not
written into this file, since it's tracked in git.

The student portal (5174) logs in with a **roll number + Telegram OTP**, not a
password. See §4 for what that still needs.

---

## 2. Backend — the RFID gate bridge

`packages/gate-bridge` is the Python service that reads RFID tags, decides
IN/OUT from the two-antenna sequence, and writes to `bus_logs`.

### One-time

```bash
cd packages/gate-bridge
python -m venv .venv
.venv/Scripts/activate           # Windows;  source .venv/bin/activate elsewhere
pip install -r requirements.txt
```

### Without hardware (simulator)

`simulate_reader.py` is a TCP **server**; `main.py` connects to it as a client.
**Start the simulator first** or the bridge will fail to connect and exit.

```bash
# Terminal 5a — fake reader (start FIRST)
cd packages/gate-bridge
READER_HOST=127.0.0.1 python simulate_reader.py

# Terminal 5b — the bridge
cd packages/gate-bridge
READER_HOST=127.0.0.1 python main.py
```

> `READER_HOST` is overridden on the command line on purpose. `.env` holds the
> real reader IP (`192.168.1.100`) for the Pi, and python-dotenv does **not**
> overwrite a variable already set in the environment — so this points the bridge
> at the simulator without editing your production config.

At the simulator prompt:

```
101 in                  # bus 101 entering  (antenna 1 → 2)
101 out                 # bus 101 leaving   (antenna 2 → 1)
epc EPC0000000101 1     # raw single read on antenna 1
quit
```

Expected bridge output:

```
════════════════════════════════════════════════════════════
  College Bus Gate RFID Bridge
  Reader:  127.0.0.1:8160
  Gate ID: GATE_MAIN
  Buses loaded: 24
════════════════════════════════════════════════════════════
[INFO] rfid_reader: Connected to RFID reader at 127.0.0.1:8160
[INFO] rfid_reader: Auto-detected protocol: xml
[INFO] direction_logic: EPC EPC0000000101: direction=IN (ant 1→2, 2.0s)
[INFO] __main__: Bus 101 → IN (ant=2, rssi=-60 dBm)
```

Each read should appear **immediately** in the gate portal feed (5175) and on
the admin dashboard (5173) with no refresh.

### With real hardware

Leave `READER_HOST` alone (it reads `192.168.1.100` from `.env`) and run only:

```bash
cd packages/gate-bridge && python main.py
```

Antenna 1 outside the gate, antenna 2 inside — reversing them inverts every
IN/OUT. See [README.md](README.md#hardware-setup-chainway-ur4-rfid-reader).

---

## 3. Backend — Supabase side

Already deployed; these are for when you change something.

```bash
npm run db:migrate           # push new migrations (supabase db push)
npm run functions:deploy     # redeploy eta-notifier + telegram-auth
npm run functions:serve      # run Edge Functions locally
npx supabase migration list  # local vs remote migration state
```

`eta-notifier` needs to fire every 60s. Either the `pg_cron` job (edit the
placeholders from migration 001 first) or a Pi crontab entry — both in
[RUNNING.md §7](RUNNING.md#7-edge-functions).

---

## 4. Student portal — outstanding

The portal runs and its Edge Functions are deployed, but OTP login needs:

1. **Bot in the group** — `@busnotifyagbot` must be added to the admin Telegram
   group. `getChat` currently returns `chat not found`, so penalty alerts can't
   be delivered. Verify with:
   ```bash
   curl -s "https://api.telegram.org/bot<TOKEN>/getChat?chat_id=<GROUP_ID>"
   ```
2. **Real chat IDs** — all 900 students have the seed placeholder in
   `telegram_chat_id`. Telegram needs the **numeric** chat ID, and each student
   must message the bot first. Bulk-update via the admin portal's Students page.

The bot token and admin group ID are already stored in `app_settings`, and
`JWT_SECRET` is already set as an Edge Function secret.

---

## 5. Verify it's all up

```bash
# All four servers
for p in 5173 5174 5175 8081; do \
  echo "$p -> $(curl -s -o /dev/null -w '%{http_code}' http://localhost:$p/)"; done

# Recent gate logs
npx supabase db query --linked \
  "SELECT bus_number, direction, method, timestamp FROM bus_logs ORDER BY timestamp DESC LIMIT 5;"

# Bridge heartbeat — under ~30s means the gate portal shows RFID ONLINE
npx supabase db query --linked \
  "SELECT gate_id, EXTRACT(EPOCH FROM (now()-last_ping))::int AS seconds_ago FROM gate_heartbeats;"

# Realtime replication must be non-empty, or nothing updates without a refresh
npx supabase db query --linked \
  "SELECT tablename FROM pg_publication_tables WHERE pubname='supabase_realtime';"
```

Expected: four `200`s, recent logs, `seconds_ago` under 30, and four tables
(`bus_logs`, `bus_locations`, `gate_heartbeats`, `penalties`).

---

## 6. Stop everything

```bash
npx kill-port 5173 5174 5175 8081
```

Ctrl-C the bridge and simulator. On Windows, to find whatever is holding a port:

```powershell
Get-NetTCPConnection -LocalPort 5173 -State Listen |
  ForEach-Object { Get-Process -Id $_.OwningProcess }
```

---

## Troubleshooting

Ordered by how often these actually came up.

| Symptom | Cause / fix |
|---|---|
| Portal loads but is a **blank white page** | A module-eval crash kills React before mount. Check DevTools console. Caused before by `optimizeDeps.exclude: ['leaflet']` — leaflet is UMD with no ESM entry, so `import L` gave `undefined`. Keep it in `optimizeDeps.include`. |
| New logs only appear **after a refresh** | The `supabase_realtime` publication is empty. Verify with the §5 query; migration `006` populates it. |
| `Port 5173 is already in use` | `npx kill-port 5173`. `strictPort` makes this fail loudly by design. |
| Bridge exits instantly with `UnicodeEncodeError` | Windows cp1252 console vs the banner's box-drawing chars. Fixed in `main.py`; if it resurfaces, run `PYTHONIOENCODING=utf-8 python main.py`. |
| Bridge: `Cannot connect to RFID reader` | Simulator not started first, or `READER_HOST` still pointing at `192.168.1.100`. |
| Gate portal stuck on **RFID OFFLINE** | No heartbeat. Check the bridge terminal for `send_heartbeat failed` and the §5 heartbeat query. |
| Same bus logged **twice** per pass | Local row not marked synced, so the 5-min sweep replays it. Should not recur — `main.py` calls `mark_synced` after a successful push. |
| Dashboard "Database error creating new user" | A trigger on `auth.users` is throwing. `link_driver_auth` needs `SET search_path` — migration `005`. |
| Admin portal bounces to `/login` | No `user_roles` row for that user, or role isn't exactly `'admin'`. |
| Metro: `Unable to resolve module ./index` | `npm run dev:driver -- --clear`. |
| Edge Function 500s on every call | `JWT_SECRET` missing: `npx supabase secrets list --project-ref eqdvjiajzzzlvqwprogm`. |

---

## Migration history

| # | Purpose |
|---|---|
| 001 | Tables, indexes, helper functions, triggers, RLS, seed settings |
| 002 | Real data — 23 drivers, 23 routes, 241 schedules, 890 students |
| 003 | Scoped RLS — replaced blanket `authenticated` read policies |
| 004 | Fixed infinite recursion in the 003 policies (`42P17`) |
| 005 | Fixed `auth.users` trigger that blocked all user creation |
| 006 | Enabled realtime replication so updates arrive without a refresh |
