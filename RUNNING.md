# Running the College Bus System

Step-by-step guide to connecting Supabase, pushing the database, and running all
five components locally.

Already set up and just need the start commands? → **[EXECUTE.md](EXECUTE.md)**

For architecture, hardware wiring, and production deployment see [README.md](README.md).

---

## 0. Prerequisites

| Tool | Version | Check with |
|------|---------|------------|
| Node.js | 20+ | `node -v` |
| npm | 10+ | `npm -v` |
| Python | 3.11+ | `python --version` |
| Supabase CLI | latest | `supabase --version` |

Install the Supabase CLI if you don't have it:

```bash
npm i -g supabase
```

---

## 1. Install dependencies

Once, from the repo root. npm workspaces installs all four apps together:

```bash
npm install
```

---

## 2. Connect to Supabase

### 2a. Log in and link the project

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

Your project ref is the subdomain of your Supabase URL —
for `https://abcdefgh.supabase.co` the ref is `abcdefgh`.
Find it at **Dashboard → Settings → General → Reference ID**.

Linking writes to `supabase/.temp/` and is remembered, so you only do it once
per machine.

### 2b. Enable the required extensions

**Dashboard → Database → Extensions**, enable:

| Extension | Needed for | Notes |
|-----------|-----------|-------|
| `postgis` | GPS distance + `bus_locations.location` | Required |
| `pg_cron` | Triggering `eta-notifier` every 60s | **Pro plan only** — see fallback in §7 |
| `pg_net` | HTTP calls from `pg_cron` | Required alongside `pg_cron` |

Migration `001` will fail on the `CREATE EXTENSION` lines if these aren't
available on your plan.

### 2c. Enable phone auth (drivers)

**Dashboard → Authentication → Providers → Phone → Enable.**
Requires a Twilio account — add the Account SID, Auth Token, and Message
Service SID. Drivers log in with SMS OTP; students do **not** use this (they use
Telegram OTP + a custom JWT).

---

## 3. Push the database

```bash
npm run db:migrate          # wraps: supabase db push
```

This applies every file in `supabase/migrations/` in filename order:

| Migration | What it does |
|-----------|--------------|
| `001_initial_schema.sql` | All tables, indexes, helper functions, triggers, RLS, seed settings |
| `002_real_data_seed.sql` | 23 drivers, 23 routes, 241 schedules, 890 students |
| `003_scoped_rls.sql` | Tightens RLS — see warning below |

> **Read `003_scoped_rls.sql` before pushing.** It replaces the blanket
> `auth.role() = 'authenticated'` read policies with role-scoped ones. Those
> blanket policies let *any* logged-in student read the full driver roster
> (including phone numbers) and the live GPS of all 23 buses, because the
> student JWT carries `role: "authenticated"`. After applying it, re-check each
> portal — this is the one migration that can visibly change what users see.

Verify what landed:

```bash
supabase migration list      # local vs remote migration state
```

### Reset and re-seed (destructive)

```bash
supabase db reset            # LOCAL database only — drops everything and replays all migrations
```

There is no safe "reset" for a linked remote project. To re-run seeds against
production, re-execute the `INSERT`s manually — they all use
`ON CONFLICT DO NOTHING`, so they're idempotent.

---

## 4. Create the admin and gate users

Migrations seed drivers and students but **not** staff logins.

1. **Dashboard → Authentication → Users → Add User** — create an email/password
   user for the admin, and another for the gate guard.
2. Copy each new user's UUID.
3. **Dashboard → SQL Editor**, run:

```sql
INSERT INTO user_roles (user_id, role) VALUES
  ('<admin-user-uuid>', 'admin'),
  ('<gate-user-uuid>',  'gate');
```

Without a `user_roles` row, `get_my_role()` returns `NULL` and every portal
denies access — the admin portal signs you straight back out.

---

## 5. Environment variables

The three web portals each need their own `.env` (already present in this
checkout; recreate from `.env.example` if missing):

```bash
# apps/admin-portal/.env, apps/student-portal/.env, apps/gate-portal/.env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Vite only exposes variables prefixed `VITE_`. Restart the dev server after
editing — `.env` is read at startup, not on hot reload.

**Driver app** reads `apps/driver-app/.env` (copy from `.env.example`). Expo inlines
`EXPO_PUBLIC_*` variables when Metro builds the bundle, so restart Metro after editing:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

For EAS cloud builds, set the same two variables in your EAS project environment, because
the local `.env` is not uploaded.

**Gate bridge** — `packages/gate-bridge/.env`:

```bash
READER_HOST=192.168.1.100     # use 127.0.0.1 with the simulator
READER_PORT=8160
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
SQLITE_PATH=./local_logs.db
COLLEGE_GATE_ID=GATE_MAIN
```

This one uses the **service role key**, which bypasses RLS. That is correct for
a trusted process on the Pi — never put this key in a frontend.

**Edge Function secrets** are set through the CLI, not `.env`:

```bash
supabase secrets set JWT_SECRET=your-jwt-secret
```

Get the value from **Dashboard → Settings → API → JWT Secret**. It must match
the project's signing secret or PostgREST will reject the student tokens the
`telegram-auth` function mints.

> The name cannot start with `SUPABASE_` — that prefix is reserved and the CLI
> will reject it. `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
> `SUPABASE_SERVICE_ROLE_KEY` are injected automatically; don't set them.

---

## 6. Run the apps

Each command runs in the **foreground** — use a separate terminal per app. All
are run from the repo root.

| Command | App | URL |
|---------|-----|-----|
| `npm run dev:admin` | Admin portal | http://localhost:5173 |
| `npm run dev:student` | Student portal | http://localhost:5174 |
| `npm run dev:gate` | Gate / security monitor | http://localhost:5175 |
| `npm run dev:driver` | Driver app (Expo + Metro) | http://localhost:8081 |

Ports are pinned in each `vite.config.ts` with `strictPort`, so a clash fails
loudly rather than silently moving to the next free port. If one is already
taken:

```bash
npx kill-port 5173 5174 5175 8081
```

### Driver app specifics

`npm run dev:driver` starts Metro and prints a QR code. Scan it with **Expo Go**
to run on a phone on the same Wi-Fi.

> **Background GPS does not work in Expo Go.** The foreground-service location
> tracking in `src/tasks/locationTask.ts` needs a development build:
> ```bash
> cd apps/driver-app
> npx expo run:android          # or: eas build --profile development
> ```
> Expo Go is fine for login, the home screen, and foreground behaviour.

Useful Metro flags:

```bash
npm run dev:driver -- --clear     # clear the transform cache (fixes stale-module errors)
npm run dev:driver -- --tunnel    # phone on a different network
```

---

## 7. Edge Functions

Serve locally against your linked project:

```bash
npm run functions:serve
```

Deploy both functions:

```bash
npm run functions:deploy
```

Test them directly:

```bash
# Send a student OTP
curl -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/telegram-auth/send \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"roll_no":"2021CS001"}'

# Kick the ETA notifier once
curl -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier \
  -H "Authorization: Bearer YOUR_ANON_KEY"
```

`eta-notifier` must run every 60 seconds. On the **Pro plan** use the `pg_cron`
job from migration `001` — but edit it first, it ships with literal
`YOUR_PROJECT_REF` / `YOUR_ANON_KEY` placeholders:

```sql
SELECT cron.unschedule('eta-notifier');
SELECT cron.schedule('eta-notifier', '* * * * *', $$
  SELECT net.http_post(
    url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_ANON_KEY'),
    body    := '{}'::jsonb
  );
$$);
```

On the **free plan**, put it in the Raspberry Pi's crontab instead:

```bash
crontab -e
* * * * * curl -s -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier -H "Authorization: Bearer YOUR_ANON_KEY" > /dev/null 2>&1
```

---

## 8. Gate bridge (RFID)

First-time setup:

```bash
cd packages/gate-bridge
python -m venv .venv
.venv/Scripts/activate          # Windows;  source .venv/bin/activate on Linux/macOS
pip install -r requirements.txt
```

### Without RFID hardware

`simulate_reader.py` acts as a fake UR4 reader. It is a TCP **server** and
`main.py` connects to it as a client, so **start the simulator first**.

Set `READER_HOST=127.0.0.1` in `packages/gate-bridge/.env`, then:

```bash
# Terminal 1 — fake reader
cd packages/gate-bridge && python simulate_reader.py

# Terminal 2 — the bridge
cd packages/gate-bridge && python main.py
```

At the simulator prompt:

```
101 in                  # bus 101 entering  (antenna 1 → 2)
101 out                 # bus 101 leaving   (antenna 2 → 1)
epc EPC0000000101 1     # raw single read on antenna 1
quit
```

Each command writes a row to `bus_logs`. Watch it appear live in the gate portal
feed at http://localhost:5175.

### With real hardware

Set `READER_HOST` to the reader's static IP and run `python main.py` only. See
[README.md](README.md#hardware-setup-chainway-ur4-rfid-reader) for antenna
placement — antenna 1 outside the gate, antenna 2 inside, or every direction
will be inverted.

---

## 9. Verifying a change

```bash
# Typecheck a portal
cd apps/admin-portal && npx tsc --noEmit

# Production build
cd apps/admin-portal && npm run build
```

There is no test suite or linter configured in this repo yet.

---

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `Port 5173 is already in use` | `npx kill-port 5173`, or an old dev server is still running |
| Portal loads but every query returns empty | Missing `user_roles` row, or `003_scoped_rls.sql` applied and the JWT lacks the expected claim |
| Admin portal bounces to `/login` immediately | `user_roles.role` for that user is not exactly `'admin'` |
| Gate portal shows "RFID OFFLINE" while the bridge runs | No `gate_heartbeats` row updating — check the bridge terminal for `send_heartbeat failed` |
| `Unable to resolve module ./index` from Metro | Stale cache: `npm run dev:driver -- --clear` |
| Metro: `Cannot find module 'react-native-worklets/plugin'` | `cd apps/driver-app && npx expo install react-native-worklets` |
| Student OTP never arrives | `students.telegram_chat_id` must be the **numeric** chat ID, not `@username`, and the student must have messaged the bot first |
| Edge Function 500 on every call | `JWT_SECRET` not set — `supabase secrets set JWT_SECRET=...` |
| `supabase db push` fails on `CREATE EXTENSION` | `pg_cron` / `pg_net` need the Pro plan; enable `postgis` at minimum |
| Driver location never updates | Background location needs a dev build, not Expo Go (§6) |

---

## Command reference

```bash
npm install                  # install all workspaces

npm run dev:admin            # admin portal      :5173
npm run dev:student          # student portal    :5174
npm run dev:gate             # gate portal       :5175
npm run dev:driver           # driver app        :8081

npm run db:migrate           # supabase db push
npm run functions:serve      # run Edge Functions locally
npm run functions:deploy     # deploy both Edge Functions

supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase migration list
supabase secrets set JWT_SECRET=...
```
