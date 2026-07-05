-- ============================================================
-- College Bus Automation & Live Tracking System
-- Migration: 001_initial_schema.sql
-- ============================================================

-- ─── EXTENSIONS ──────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ─── TABLES ──────────────────────────────────────────────────

-- Role registry for admin, gate, and driver accounts.
-- Students are NOT here; they use a custom JWT with roll_no claim.
CREATE TABLE IF NOT EXISTS user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role    text NOT NULL CHECK (role IN ('admin', 'gate', 'driver')),
  created_at timestamptz DEFAULT NOW()
);

-- Driver profiles. auth_id is NULL until the driver logs in via phone OTP for
-- the first time. A trigger (on_auth_user_created) auto-links them by phone number.
CREATE TABLE IF NOT EXISTS drivers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_id    uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  name       text NOT NULL,
  phone      text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT NOW()
);
COMMENT ON COLUMN drivers.auth_id IS 'Populated automatically by on_auth_user_created trigger when driver first logs in via phone OTP';

-- Bus routes. stops is a JSONB array of stop objects.
-- Stop format: {"name":"Stop A","lat":10.9340,"lng":78.1234,"order":1}
-- "order" is 1-indexed, ascending away from college (stop 1 = first pickup).
CREATE TABLE IF NOT EXISTS routes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  stops      jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz DEFAULT NOW()
);

-- Individual buses. last_exit is updated by trigger on bus_log OUT event.
CREATE TABLE IF NOT EXISTS buses (
  bus_number  integer PRIMARY KEY CHECK (bus_number BETWEEN 101 AND 125),
  driver_id   uuid REFERENCES drivers(id) ON DELETE SET NULL,
  route_id    uuid REFERENCES routes(id) ON DELETE SET NULL,
  rfid_epc    text UNIQUE,
  last_exit   timestamptz,
  created_at  timestamptz DEFAULT NOW()
);
COMMENT ON COLUMN buses.rfid_epc IS 'Uppercase hex EPC string from the RFID tag mounted on the bus windscreen';
COMMENT ON COLUMN buses.last_exit IS 'Auto-updated by on_bus_log_insert trigger when direction=OUT';

-- Student profiles.
-- telegram_chat_id: numeric chat ID used by Bot API to send messages (required).
-- telegram_username: @handle for display only — NOT used for message delivery.
CREATE TABLE IF NOT EXISTS students (
  roll_no          text PRIMARY KEY,
  name             text NOT NULL,
  telegram_chat_id text UNIQUE NOT NULL,
  telegram_username text,
  bus_number       integer REFERENCES buses(bus_number) ON DELETE SET NULL,
  stop_name        text NOT NULL,
  phone            text,
  created_at       timestamptz DEFAULT NOW()
);
COMMENT ON COLUMN students.telegram_chat_id IS 'Numeric chat ID — use this for Bot API sendMessage, NOT telegram_username';
COMMENT ON COLUMN students.telegram_username IS 'Display-only @handle. Do not use for sending messages.';

-- Gate entry/exit log.
-- gate_user_id is populated only for MANUAL entries via gate portal.
-- RFID entries are inserted by the Python bridge using the service role key.
CREATE TABLE IF NOT EXISTS bus_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number   integer NOT NULL,
  direction    text NOT NULL CHECK (direction IN ('IN', 'OUT')),
  method       text NOT NULL CHECK (method IN ('RFID', 'MANUAL')),
  gate_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  timestamp    timestamptz DEFAULT NOW()
);

-- Live GPS locations from driver phones.
-- driver_id references drivers(id), NOT auth.users(id) directly.
-- location uses PostGIS geography with SRID 4326.
-- Insert format from driver app: 'POINT(longitude latitude)' — longitude FIRST.
CREATE TABLE IF NOT EXISTS bus_locations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number integer NOT NULL REFERENCES buses(bus_number) ON DELETE CASCADE,
  driver_id  uuid NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  location   geography(POINT, 4326) NOT NULL,
  speed      float,
  heading    float,
  accuracy   float,
  timestamp  timestamptz DEFAULT NOW()
);
COMMENT ON COLUMN bus_locations.driver_id IS 'References drivers.id (UUID), NOT auth.users.id';
COMMENT ON COLUMN bus_locations.location IS 'PostGIS geography. Insert as POINT(longitude latitude) — longitude comes FIRST';

-- Scheduled arrival times per bus per stop.
-- day_of_week: 0=Sunday,...,6=Saturday. NULL means every day.
CREATE TABLE IF NOT EXISTS bus_schedules (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number       integer NOT NULL REFERENCES buses(bus_number) ON DELETE CASCADE,
  stop_name        text NOT NULL,
  scheduled_arrival time NOT NULL,
  day_of_week      integer CHECK (day_of_week BETWEEN 0 AND 6),
  UNIQUE (bus_number, stop_name, day_of_week)
);

-- Auto-generated late arrival records.
CREATE TABLE IF NOT EXISTS penalties (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number     integer NOT NULL,
  driver_id      uuid REFERENCES drivers(id) ON DELETE SET NULL,
  stop_name      text NOT NULL,
  scheduled_time time NOT NULL,
  actual_arrival timestamptz NOT NULL,
  delay_minutes  integer NOT NULL,
  notified       boolean DEFAULT false,
  excused        boolean DEFAULT false,
  excuse_note    text,
  created_at     timestamptz DEFAULT NOW()
);

-- Telegram OTP codes for student authentication.
-- attempt_count tracks failed verify attempts; lock after 3.
-- last_requested_at prevents resending within 60 seconds.
CREATE TABLE IF NOT EXISTS otp_codes (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  roll_no           text NOT NULL REFERENCES students(roll_no) ON DELETE CASCADE,
  code              text NOT NULL,
  attempt_count     integer NOT NULL DEFAULT 0,
  last_requested_at timestamptz NOT NULL DEFAULT NOW(),
  expires_at        timestamptz NOT NULL,
  used              boolean DEFAULT false,
  created_at        timestamptz DEFAULT NOW()
);

-- Tracks when ETA alerts were sent to prevent duplicate floods.
-- Cleaned up by trigger after 1 hour.
CREATE TABLE IF NOT EXISTS bus_eta_alerts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number integer NOT NULL,
  stop_name  text NOT NULL,
  alerted_at timestamptz NOT NULL DEFAULT NOW()
);

-- Key-value store for runtime configuration.
CREATE TABLE IF NOT EXISTS app_settings (
  key   text PRIMARY KEY,
  value text NOT NULL
);

-- Heartbeat pings from the Raspberry Pi RFID bridge.
CREATE TABLE IF NOT EXISTS gate_heartbeats (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_id     text NOT NULL UNIQUE,
  last_ping   timestamptz DEFAULT NOW(),
  ip_address  text
);

-- ─── INDEXES ─────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_bus_locations_bus_ts    ON bus_locations(bus_number, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_bus_locations_ts        ON bus_locations(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_bus_logs_bus_ts         ON bus_logs(bus_number, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_bus_logs_ts             ON bus_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_penalties_bus_ts        ON penalties(bus_number, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_codes_roll_no       ON otp_codes(roll_no, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_eta_alerts_bus_stop     ON bus_eta_alerts(bus_number, stop_name, alerted_at DESC);

-- ─── HELPER FUNCTIONS ─────────────────────────────────────────

-- Returns the role of the currently authenticated Supabase user.
-- Returns NULL if user is not in user_roles (e.g. students using custom JWT).
CREATE OR REPLACE FUNCTION get_my_role()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT role FROM user_roles WHERE user_id = auth.uid();
$$;

-- Returns the bus_number assigned to the currently authenticated driver.
CREATE OR REPLACE FUNCTION get_my_bus_number()
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT b.bus_number
  FROM buses b
  JOIN drivers d ON d.id = b.driver_id
  WHERE d.auth_id = auth.uid()
  LIMIT 1;
$$;

-- Returns the roll_no from the custom student JWT claim.
-- Used by RLS policies on the students and bus_locations tables.
CREATE OR REPLACE FUNCTION get_my_roll_no()
RETURNS text
LANGUAGE sql STABLE
AS $$
  SELECT (auth.jwt() ->> 'roll_no')::text;
$$;

-- ─── TRIGGERS ─────────────────────────────────────────────────

-- TRIGGER 1: Auto-link driver auth account on first phone OTP login.
-- When a new auth.users row is created (driver signs in for first time),
-- match their phone to drivers.phone and set auth_id + create user_roles row.
CREATE OR REPLACE FUNCTION link_driver_auth()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE drivers
  SET auth_id = NEW.id
  WHERE phone = NEW.phone AND auth_id IS NULL;

  IF FOUND THEN
    INSERT INTO user_roles (user_id, role)
    VALUES (NEW.id, 'driver')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION link_driver_auth();

-- TRIGGER 2: Update buses.last_exit when a bus logs OUT.
CREATE OR REPLACE FUNCTION update_bus_last_exit()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.direction = 'OUT' THEN
    UPDATE buses SET last_exit = NEW.timestamp WHERE bus_number = NEW.bus_number;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_bus_log_insert ON bus_logs;
CREATE TRIGGER on_bus_log_insert
  AFTER INSERT ON bus_logs
  FOR EACH ROW EXECUTE FUNCTION update_bus_last_exit();

-- TRIGGER 3: Delete bus_locations older than 24 hours after each insert.
-- Keeps the table lean for live tracking. Historical data is in bus_logs.
CREATE OR REPLACE FUNCTION cleanup_old_bus_locations()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM bus_locations
  WHERE bus_number = NEW.bus_number
    AND timestamp < NOW() - INTERVAL '24 hours';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_bus_location_insert ON bus_locations;
CREATE TRIGGER on_bus_location_insert
  AFTER INSERT ON bus_locations
  FOR EACH ROW EXECUTE FUNCTION cleanup_old_bus_locations();

-- TRIGGER 4: Delete bus_eta_alerts older than 1 hour after each insert.
CREATE OR REPLACE FUNCTION cleanup_old_eta_alerts()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM bus_eta_alerts WHERE alerted_at < NOW() - INTERVAL '1 hour';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_eta_alert_insert ON bus_eta_alerts;
CREATE TRIGGER on_eta_alert_insert
  AFTER INSERT ON bus_eta_alerts
  FOR EACH ROW EXECUTE FUNCTION cleanup_old_eta_alerts();

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────

ALTER TABLE user_roles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE buses             ENABLE ROW LEVEL SECURITY;
ALTER TABLE students          ENABLE ROW LEVEL SECURITY;
ALTER TABLE bus_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE bus_locations     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bus_schedules     ENABLE ROW LEVEL SECURITY;
ALTER TABLE penalties         ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_codes         ENABLE ROW LEVEL SECURITY;
ALTER TABLE bus_eta_alerts    ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings      ENABLE ROW LEVEL SECURITY;
ALTER TABLE gate_heartbeats   ENABLE ROW LEVEL SECURITY;

-- user_roles
CREATE POLICY "admin_all_user_roles"  ON user_roles FOR ALL    USING (get_my_role() = 'admin');
CREATE POLICY "self_read_user_roles"  ON user_roles FOR SELECT USING (user_id = auth.uid());

-- drivers (all authenticated users can SELECT; admins can modify)
CREATE POLICY "auth_select_drivers"   ON drivers FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "admin_modify_drivers"  ON drivers FOR ALL    USING (get_my_role() = 'admin');

-- routes
CREATE POLICY "auth_select_routes"    ON routes FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "admin_modify_routes"   ON routes FOR ALL    USING (get_my_role() = 'admin');

-- buses
CREATE POLICY "auth_select_buses"     ON buses FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "admin_modify_buses"    ON buses FOR ALL    USING (get_my_role() = 'admin');

-- students: own row for student JWT; full access for admin
CREATE POLICY "student_select_own"    ON students FOR SELECT USING (roll_no = get_my_roll_no());
CREATE POLICY "student_update_stop"   ON students FOR UPDATE
  USING (roll_no = get_my_roll_no())
  WITH CHECK (roll_no = get_my_roll_no());
CREATE POLICY "admin_all_students"    ON students FOR ALL USING (get_my_role() = 'admin');

-- bus_logs
CREATE POLICY "gate_insert_logs"      ON bus_logs FOR INSERT WITH CHECK (get_my_role() = 'gate');
CREATE POLICY "admin_gate_sel_logs"   ON bus_logs FOR SELECT USING (get_my_role() IN ('admin', 'gate'));
-- Drivers can SELECT logs for their own bus (needed for auto-tracking logic)
CREATE POLICY "driver_select_own_logs" ON bus_logs FOR SELECT USING (
  get_my_role() = 'driver' AND bus_number = get_my_bus_number()
);

-- bus_locations
CREATE POLICY "driver_insert_loc"     ON bus_locations FOR INSERT WITH CHECK (
  get_my_role() = 'driver'
  AND bus_number = get_my_bus_number()
  AND driver_id = (SELECT id FROM drivers WHERE auth_id = auth.uid())
);
CREATE POLICY "auth_select_loc"       ON bus_locations FOR SELECT USING (auth.role() = 'authenticated');
-- Students can SELECT locations for their assigned bus
CREATE POLICY "student_select_own_bus_loc" ON bus_locations FOR SELECT USING (
  bus_number = (SELECT bus_number FROM students WHERE roll_no = get_my_roll_no())
);

-- bus_schedules
CREATE POLICY "auth_select_schedules" ON bus_schedules FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "admin_modify_schedules" ON bus_schedules FOR ALL USING (get_my_role() = 'admin');

-- penalties (admin only)
CREATE POLICY "admin_all_penalties"   ON penalties FOR ALL USING (get_my_role() = 'admin');

-- otp_codes: only service_role (Edge Functions) interacts with this — no client policies
-- bus_eta_alerts: only service_role — no client policies

-- app_settings
CREATE POLICY "admin_all_settings"    ON app_settings FOR ALL USING (get_my_role() = 'admin');

-- gate_heartbeats
CREATE POLICY "admin_gate_sel_hb"     ON gate_heartbeats FOR SELECT USING (get_my_role() IN ('admin', 'gate'));

-- ─── pg_cron JOB ──────────────────────────────────────────────
-- Calls the eta-notifier Edge Function every 60 seconds.
-- REQUIRES: Supabase Pro plan for pg_cron and pg_net.
-- ALTERNATIVE (free tier): Add to crontab on Raspberry Pi 5:
--   * * * * * curl -s -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier \
--               -H "Authorization: Bearer YOUR_ANON_KEY" > /dev/null 2>&1

SELECT cron.schedule(
  'eta-notifier',
  '* * * * *',
  $$
  SELECT net.http_post(
    url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/eta-notifier',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer YOUR_ANON_KEY'
               ),
    body    := '{}'::jsonb
  ) AS request_id;
  $$
);

-- ─── SEED DATA ────────────────────────────────────────────────

INSERT INTO app_settings (key, value) VALUES
  ('telegram_bot_token',             'REPLACE_WITH_REAL_TOKEN'),
  ('telegram_admin_group_id',        'REPLACE_WITH_REAL_GROUP_ID'),
  ('eta_alert_cooldown_minutes',     '30'),
  ('penalty_threshold_minutes',      '5'),
  ('college_lat',                    '9.9252'),
  ('college_lng',                    '78.1198'),
  ('college_geofence_radius_meters', '200'),
  ('operating_hours_start',          '05:30'),
  ('operating_hours_end',            '20:00')
ON CONFLICT (key) DO NOTHING;

INSERT INTO routes (id, name, stops) VALUES
(
  'a0000000-0000-0000-0000-000000000001',
  'City Express',
  '[
    {"name":"Periyar Bus Stand","lat":9.9195,"lng":78.1185,"order":1},
    {"name":"Anna Nagar","lat":9.9101,"lng":78.1056,"order":2},
    {"name":"Bypass Road","lat":9.9334,"lng":78.1398,"order":3},
    {"name":"Thirunagar","lat":9.9280,"lng":78.1190,"order":4}
  ]'::jsonb
),
(
  'a0000000-0000-0000-0000-000000000002',
  'North Route',
  '[
    {"name":"Mattuthavani","lat":9.9452,"lng":78.1203,"order":1},
    {"name":"KK Nagar","lat":9.9381,"lng":78.1142,"order":2},
    {"name":"Simmakkal","lat":9.9173,"lng":78.1195,"order":3}
  ]'::jsonb
),
(
  'a0000000-0000-0000-0000-000000000003',
  'South Route',
  '[
    {"name":"Villapuram","lat":9.8921,"lng":78.1123,"order":1},
    {"name":"Tallakulam","lat":9.9063,"lng":78.1231,"order":2},
    {"name":"Goripalayam","lat":9.9122,"lng":78.1182,"order":3}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- auth_id is NULL until drivers log in via phone OTP for the first time
INSERT INTO drivers (id, name, phone) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'Murugan Selvam',     '+919876543210'),
  ('d0000000-0000-0000-0000-000000000002', 'Rajan Krishnamurthy','+919876543211'),
  ('d0000000-0000-0000-0000-000000000003', 'Arumugam Pillai',    '+919876543212')
ON CONFLICT (id) DO NOTHING;

INSERT INTO buses (bus_number, driver_id, route_id, rfid_epc) VALUES
  (101,'d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','EPC0000000101'),
  (102,'d0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002','EPC0000000102'),
  (103,'d0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000003','EPC0000000103'),
  (104,NULL,'a0000000-0000-0000-0000-000000000001','EPC0000000104'),
  (105,NULL,'a0000000-0000-0000-0000-000000000002','EPC0000000105'),
  (106,NULL,'a0000000-0000-0000-0000-000000000003','EPC0000000106'),
  (107,NULL,'a0000000-0000-0000-0000-000000000001','EPC0000000107'),
  (108,NULL,'a0000000-0000-0000-0000-000000000002','EPC0000000108'),
  (109,NULL,'a0000000-0000-0000-0000-000000000003','EPC0000000109'),
  (110,NULL,'a0000000-0000-0000-0000-000000000001','EPC0000000110')
ON CONFLICT (bus_number) DO NOTHING;

INSERT INTO students (roll_no,name,telegram_chat_id,telegram_username,bus_number,stop_name,phone) VALUES
  ('2021CS001','Arun Kumar',      '111111001','@arun_k',   101,'Anna Nagar',        '+919800000001'),
  ('2021CS002','Priya Sundaram',  '111111002','@priya_s',  101,'Bypass Road',       '+919800000002'),
  ('2021CS003','Karthik Rajan',   '111111003','@karthik_r',102,'Mattuthavani',      '+919800000003'),
  ('2021CS004','Deepa Murugan',   '111111004','@deepa_m',  102,'KK Nagar',         '+919800000004'),
  ('2021CS005','Surya Prakash',   '111111005','@surya_p',  103,'Villapuram',        '+919800000005'),
  ('2021CS006','Meena Lakshmi',   '111111006','@meena_l',  103,'Tallakulam',        '+919800000006'),
  ('2021CS007','Vijay Anand',     '111111007','@vijay_a',  101,'Periyar Bus Stand', '+919800000007'),
  ('2021CS008','Kavitha Raj',     '111111008','@kavitha_r',102,'Simmakkal',         '+919800000008'),
  ('2021CS009','Bala Murugesan',  '111111009','@bala_m',   103,'Goripalayam',       '+919800000009'),
  ('2021CS010','Nandhini Selvam', '111111010','@nandhi_s', 101,'Thirunagar',        '+919800000010')
ON CONFLICT (roll_no) DO NOTHING;
