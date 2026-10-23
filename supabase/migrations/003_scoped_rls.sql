-- ============================================================
-- 003_scoped_rls.sql
-- Replaces the blanket `auth.role() = 'authenticated'` read policies with
-- role-scoped ones.
--
-- WHY: students authenticate with a custom JWT minted by the telegram-auth
-- Edge Function, and that JWT carries role='authenticated' so PostgREST will
-- accept it. That made every `USING (auth.role() = 'authenticated')` policy
-- true for every logged-in student, granting each of them read access to the
-- full driver roster (including phone numbers), every bus, every route, and
-- the live GPS position of all 23 buses.
--
-- Also fixes: the student portal's "Today's Gate Activity" panel queried
-- bus_logs, which had no student policy at all, so it always rendered empty.
-- ============================================================

-- ─── HELPER ──────────────────────────────────────────────────
-- SECURITY DEFINER so it can read students without recursing through that
-- table's own RLS. Scoped to the caller's own roll_no claim, so a student can
-- only ever resolve their own bus.
CREATE OR REPLACE FUNCTION get_my_student_bus_number()
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT bus_number FROM students WHERE roll_no = get_my_roll_no();
$$;

-- Harden the existing definer functions against search_path hijacking.
ALTER FUNCTION get_my_role()       SET search_path = public, pg_temp;
ALTER FUNCTION get_my_bus_number() SET search_path = public, pg_temp;

-- ─── DROP THE BLANKET POLICIES ───────────────────────────────
DROP POLICY IF EXISTS "auth_select_drivers"   ON drivers;
DROP POLICY IF EXISTS "auth_select_routes"    ON routes;
DROP POLICY IF EXISTS "auth_select_buses"     ON buses;
DROP POLICY IF EXISTS "auth_select_loc"       ON bus_locations;
DROP POLICY IF EXISTS "auth_select_schedules" ON bus_schedules;

-- ─── DRIVERS ─────────────────────────────────────────────────
-- Staff roles see the roster; a driver sees only themselves; a student sees
-- only the driver currently assigned to their own bus (for the "Driver" field
-- on the home screen).
CREATE POLICY "staff_select_drivers" ON drivers FOR SELECT
  USING (get_my_role() IN ('admin', 'gate'));

CREATE POLICY "driver_select_self" ON drivers FOR SELECT
  USING (auth_id = auth.uid());

CREATE POLICY "student_select_own_bus_driver" ON drivers FOR SELECT
  USING (
    id = (SELECT driver_id FROM buses WHERE bus_number = get_my_student_bus_number())
  );

-- ─── BUSES ───────────────────────────────────────────────────
CREATE POLICY "staff_select_buses" ON buses FOR SELECT
  USING (get_my_role() IN ('admin', 'gate'));

CREATE POLICY "driver_select_own_bus" ON buses FOR SELECT
  USING (driver_id = (SELECT id FROM drivers WHERE auth_id = auth.uid()));

CREATE POLICY "student_select_own_bus" ON buses FOR SELECT
  USING (bus_number = get_my_student_bus_number());

-- ─── ROUTES ──────────────────────────────────────────────────
CREATE POLICY "staff_select_routes" ON routes FOR SELECT
  USING (get_my_role() IN ('admin', 'gate'));

CREATE POLICY "driver_select_own_route" ON routes FOR SELECT
  USING (id = (SELECT route_id FROM buses WHERE bus_number = get_my_bus_number()));

CREATE POLICY "student_select_own_route" ON routes FOR SELECT
  USING (id = (SELECT route_id FROM buses WHERE bus_number = get_my_student_bus_number()));

-- ─── BUS_LOCATIONS ───────────────────────────────────────────
-- student_select_own_bus_loc from 001 already covers students and stays.
CREATE POLICY "staff_select_loc" ON bus_locations FOR SELECT
  USING (get_my_role() IN ('admin', 'gate'));

CREATE POLICY "driver_select_own_loc" ON bus_locations FOR SELECT
  USING (bus_number = get_my_bus_number());

-- ─── BUS_SCHEDULES ───────────────────────────────────────────
CREATE POLICY "staff_select_schedules" ON bus_schedules FOR SELECT
  USING (get_my_role() IN ('admin', 'gate'));

CREATE POLICY "driver_select_own_schedules" ON bus_schedules FOR SELECT
  USING (bus_number = get_my_bus_number());

CREATE POLICY "student_select_own_schedules" ON bus_schedules FOR SELECT
  USING (bus_number = get_my_student_bus_number());

-- ─── BUS_LOGS ────────────────────────────────────────────────
-- New: students may read gate activity for their own bus. Without this the
-- "Today's Gate Activity" card on the student home screen was always empty.
CREATE POLICY "student_select_own_bus_logs" ON bus_logs FOR SELECT
  USING (bus_number = get_my_student_bus_number());
