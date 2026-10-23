# College Bus Automation & Live Tracking System

A full-stack platform that automates college bus gate entry/exit via UHF RFID, provides live GPS tracking from driver phones, sends ETA alerts via Telegram, and enforces driver punctuality with a penalty system.

Built for a real college in Madurai, Tamil Nadu — 23 buses, ~890 students.

> **Just want to start it?** → **[EXECUTE.md](EXECUTE.md)** — copy-paste runbook for
> the portals and the backend.
>
> **Setting it up from scratch?** → **[RUNNING.md](RUNNING.md)** — Supabase connection,
> database push, environment variables, all five components.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        SUPABASE BACKEND                         │
│  PostgreSQL + PostGIS + Auth + Realtime + Edge Functions        │
└──────────┬──────────────────────────────────────────────────────┘
           │  Realtime / REST / Auth
    ┌──────┼──────────────────────────────────────────┐
    │      │                                          │
    ▼      ▼                                          ▼
┌───────┐ ┌─────────────┐ ┌──────────────┐ ┌──────────────────┐
│ Admin │ │   Student   │ │    Gate      │ │   Driver App     │
│Portal │ │   Portal    │ │   Portal     │ │ (Expo React      │
│(React)│ │  (React)    │ │  (React)     │ │  Native)         │
└───────┘ └─────────────┘ └──────┬───────┘ └────────┬─────────┘
                                  │                   │ GPS location
                          MANUAL  │                   │ (background)
                          logging │          ┌────────▼─────────┐
                                  │          │  bus_locations   │
                          ┌───────▼──────┐   │  table           │
                          │ Raspberry    │   └──────────────────┘
                          │ Pi 5         │
                          │ + UR4 RFID   │──► bus_logs table
                          │ + Python     │    (RFID auto)
                          └─────────────┘

           ┌──────────────────────────────────────────┐
           │         Edge Functions (Deno)             │
           │  eta-notifier  │  telegram-auth           │
           │  (every 60s)   │  (student OTP login)     │
           └────────────────┴──────────────────────────┘
                    │
                    ▼ Telegram Bot API
            Student + Admin group alerts
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 20+ |
| Python | 3.11+ |
| Supabase CLI | Latest (`npm i -g supabase`) |
| Expo CLI | Latest (`npm i -g expo-cli`) |
| EAS CLI | Latest (`npm i -g eas-cli`) |
| Raspberry Pi | Pi 5, Ubuntu 24 / Raspberry Pi OS 64-bit |

---

## Supabase Setup (do this first)

### 1. Create project
Go to https://supabase.com → New Project → note your Project URL and API keys.

### 2. Enable extensions
Dashboard → Database → Extensions, enable:
- **postgis** — required for GPS distance calculations
- **pg_cron** — ⚠️ **Supabase Pro plan required** ($25/mo). For free tier, skip and use the Pi cron alternative below.
- **pg_net** — required alongside pg_cron

### 3. Enable Phone Auth (for driver SMS OTP)
Dashboard → Authentication → Providers → Phone → Enable.
Requires a **Twilio account**. Add your Twilio Account SID, Auth Token, and Message Service SID.

### 4. Run migrations
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```
This runs all migrations:
- `001_initial_schema.sql` — all tables, RLS, triggers
- `002_real_data_seed.sql` — 23 buses, 23 drivers, 241 schedules, 890 students
- `003_scoped_rls.sql` — replaces the blanket `authenticated` read policies with
  role-scoped ones. Read it before pushing: it changes what students can see.

### 5. Create admin user
Dashboard → Authentication → Users → Invite User → enter admin email.
Then in SQL Editor:
```sql
INSERT INTO user_roles (user_id, role)
VALUES ('<paste-admin-user-id-from-auth.users>', 'admin');
```

### 6. Create gate guard user
Same as above, but with `role = 'gate'`.

### 7. Set Telegram bot token
After login to the admin portal, go to Settings and update:
- **Telegram Bot Token** — from @BotFather
- **Admin Telegram Group ID** — your admin notification group chat ID

### 8. Fix pg_cron job (if on Pro plan)
In SQL Editor, update the cron job added by migration with your real project values:
```sql
SELECT cron.unschedule('eta-notifier');
SELECT cron.schedule('eta-notifier','* * * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier',
    headers := jsonb_build_object('Authorization','Bearer YOUR_ANON_KEY'),
    body := '{}'::jsonb
  );
$$);
```

**Free tier alternative** — add to Raspberry Pi crontab:
```bash
crontab -e
# Add this line:
* * * * * curl -s -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier -H "Authorization: Bearer YOUR_ANON_KEY" > /dev/null 2>&1
```

---

## Environment Setup

Copy `.env.example` to `.env` in each location:

**Web portals** (apps/admin-portal, apps/student-portal, apps/gate-portal):
```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

**Gate bridge** (`packages/gate-bridge/.env`):
```
READER_HOST=192.168.1.100
READER_PORT=8160
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
SQLITE_PATH=./local_logs.db
COLLEGE_GATE_ID=GATE_MAIN
```

**Driver app** (`apps/driver-app/.env`, copy from `.env.example`):
```
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

**Edge Functions** (set via CLI — not in .env):
```bash
supabase secrets set JWT_SECRET=your-jwt-secret-from-project-settings
```
> Get JWT secret from: Dashboard → Settings → API → JWT Secret

---

## Running Locally

Full walkthrough in **[RUNNING.md](RUNNING.md)**. Quick version — one terminal each:

```bash
# Install all dependencies
npm install

# Admin portal (http://localhost:5173)
npm run dev:admin

# Student portal (http://localhost:5174)
npm run dev:student

# Gate portal (http://localhost:5175)
npm run dev:gate

# Driver app — Metro on http://localhost:8081
npm run dev:driver

# Supabase Edge Functions locally
npm run functions:serve

# Gate bridge (on Pi or locally for testing)
cd packages/gate-bridge
pip install -r requirements.txt --break-system-packages
cp .env.example .env  # fill in your values
python3 main.py
```

Portal ports are pinned in each `vite.config.ts` with `strictPort`.

**No RFID hardware?** `simulate_reader.py` stands in for the reader. Set
`READER_HOST=127.0.0.1`, start the simulator *first*, then `main.py` — see
[RUNNING.md §8](RUNNING.md#8-gate-bridge-rfid).

---

## Data Notes

### Student telegram_chat_id
The seed data uses Student_ID as placeholder `telegram_chat_id`. Before enabling
student login, you must collect real Telegram numeric chat IDs:
1. Ask students to start a conversation with your Telegram bot
2. The bot receives their numeric `chat_id` (different from @username)
3. Update via admin portal Students page (bulk CSV import supported)

### Stop coordinates
The lat/lng in seed data are approximate Madurai-area values spread algorithmically.
Update with real GPS coordinates using the admin portal Routes page (the stop editor
shows a live map preview as you type coordinates).

---

## Deployment

### Web Portals → Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy each portal
cd apps/admin-portal  && vercel --prod
cd apps/student-portal && vercel --prod
cd apps/gate-portal   && vercel --prod
```
Each portal has a `vercel.json` for SPA routing.

### Edge Functions → Supabase
```bash
npm run functions:deploy
```

### Driver App → Expo EAS Build
```bash
cd apps/driver-app
eas login
eas build:configure

# Android APK
eas build --platform android --profile production

# iOS (requires Apple Developer account)
eas build --platform ios --profile production
```

### Gate Bridge → Raspberry Pi 5

```bash
# On the Pi:
git clone <your-repo> ~/college-bus-system
cd ~/college-bus-system/packages/gate-bridge
pip3 install -r requirements.txt --break-system-packages
cp .env.example .env  # edit with real values

# Install systemd service
sudo cp bus-gate-bridge.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable bus-gate-bridge
sudo systemctl start bus-gate-bridge

# Check logs
sudo journalctl -u bus-gate-bridge -f
```

---

## Hardware Setup (Chainway UR4 RFID Reader)

1. Connect UR4 to Raspberry Pi via Ethernet or to the same LAN switch
2. Set reader IP to a static address (e.g. 192.168.1.100) via UR4 web interface
3. Configure reader to **auto-report mode** on TCP port 8160
4. **Antenna placement:**
   - Antenna Port 1 → mount **outside** the gate (facing approaching buses)
   - Antenna Port 2 → mount **inside** the gate (facing buses that have entered)
   - Direction logic: Ant1→Ant2 = IN, Ant2→Ant1 = OUT
5. Stick a UHF RFID tag on each bus windscreen and record the EPC hex string
6. Enter each EPC in the admin portal: Buses page → Edit → RFID EPC field

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Map renders 0 height | Add `style={{ height: '400px' }}` to MapContainer |
| Realtime double-subscribing | Ensure all `useEffect` subscribe calls return `() => channel.unsubscribe()` |
| Driver app location not updating | Check both foreground AND background permissions are "Allow all the time" |
| Student OTP never arrives | Verify `telegram_chat_id` is the numeric chat ID (not @username). Student must message the bot first. |
| `get_my_role()` returns null | User not in `user_roles` table. Insert a row manually via SQL editor. |
| Gate portal shows "Access denied" | User's `user_roles.role` must be `'gate'`, not `'admin'` |
| Python bridge "unknown EPC" | EPC in database must be uppercase hex, matching exactly what reader sends |
| pg_cron not working | Only available on Pro plan. Use Pi cron alternative instead. |
| Driver identity not linked | `drivers.auth_id` is set by DB trigger on first login. Phone must match exactly (include +91 prefix). |
