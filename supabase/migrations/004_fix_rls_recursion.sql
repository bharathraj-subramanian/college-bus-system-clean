-- ============================================================
-- 004_fix_rls_recursion.sql
-- Fixes "infinite recursion detected in policy for relation buses" (SQLSTATE
-- 42P17) introduced by 003.
--
-- CAUSE: 003 wrote policies whose USING clause selected from another
-- RLS-protected table:
--   buses.driver_select_own_bus          -> SELECT ... FROM drivers
--   drivers.student_select_own_bus_driver-> SELECT ... FROM buses
-- Evaluating either one re-entered the other's policy, so Postgres aborted
-- every query against buses, drivers, and routes.
--
-- FIX: route every cross-table lookup through a SECURITY DEFINER function.
-- Those run as the function owner and therefore do not re-trigger RLS on the
-- table they read. Each is still scoped to the caller's own identity — either
-- auth.uid() or the roll_no claim in their JWT — so this narrows nothing.
-- ============================================================

-- ─── IDENTITY HELPERS (all SECURITY DEFINER, all self-scoped) ────

-- The drivers.id row belonging to the current Supabase auth user.
CREATE OR REPLACE FUNCTION get_my_driver_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM drivers WHERE auth_id = auth.uid();
$$;

-- The route assigned to the current driver's bus.
CREATE OR REPLACE FUNCTION get_my_route_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT b.route_id
  FROM buses b
  JOIN drivers d ON d.id = b.driver_id
  WHERE d.auth_id = auth.uid()
  LIMIT 1;
$$;

-- The route assigned to the current student's bus.
CREATE OR REPLACE FUNCTION get_my_student_route_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT route_id FROM buses WHERE bus_number = get_my_student_bus_number();
$$;

-- The driver assigned to the current student's bus.
CREATE OR REPLACE FUNCTION get_my_student_driver_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT driver_id FROM buses WHERE bus_number = get_my_student_bus_number();
$$;

-- ─── DRIVERS ─────────────────────────────────────────────────
DROP POLICY IF EXISTS "student_select_own_bus_driver" ON drivers;
CREATE POLICY "student_select_own_bus_driver" ON drivers FOR SELECT
  USING (id = get_my_student_driver_id());

-- ─── BUSES ───────────────────────────────────────────────────
DROP POLICY IF EXISTS "driver_select_own_bus" ON buses;
CREATE POLICY "driver_select_own_bus" ON buses FOR SELECT
  USING (driver_id = get_my_driver_id());

-- ─── ROUTES ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "driver_select_own_route" ON routes;
CREATE POLICY "driver_select_own_route" ON routes FOR SELECT
  USING (id = get_my_route_id());

DROP POLICY IF EXISTS "student_select_own_route" ON routes;
CREATE POLICY "student_select_own_route" ON routes FOR SELECT
  USING (id = get_my_student_route_id());

-- ─── BUS_LOCATIONS ───────────────────────────────────────────
-- These two came from 001 and have the same latent problem: they subquery
-- drivers/students inside a policy. Route them through the definer helpers.
DROP POLICY IF EXISTS "driver_insert_loc" ON bus_locations;
CREATE POLICY "driver_insert_loc" ON bus_locations FOR INSERT WITH CHECK (
  get_my_role() = 'driver'
  AND bus_number = get_my_bus_number()
  AND driver_id  = get_my_driver_id()
);

DROP POLICY IF EXISTS "student_select_own_bus_loc" ON bus_locations;
CREATE POLICY "student_select_own_bus_loc" ON bus_locations FOR SELECT
  USING (bus_number = get_my_student_bus_number());
