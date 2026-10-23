-- ============================================================
-- 005_fix_auth_user_trigger.sql
-- Fixes "Database error creating new user" — no user could be created from the
-- dashboard or the Auth Admin API, which also made it impossible to create the
-- admin and gate logins the portals require.
--
-- CAUSE: link_driver_auth() is the AFTER INSERT trigger on auth.users. It is
-- SECURITY DEFINER but had no `SET search_path`, so it inherited the caller's.
-- GoTrue runs as supabase_auth_admin, whose search_path does not include
-- public, so `UPDATE drivers ...` raised "relation drivers does not exist".
-- The exception propagated out of the trigger and rolled back the INSERT into
-- auth.users, surfacing to the client as a generic 500.
--
-- FIX (two parts):
--   1. Pin search_path on the trigger function and every other function that
--      references unqualified table names.
--   2. Make the trigger non-fatal. Linking a driver profile is bookkeeping;
--      it must never be able to block account creation. Any failure is now
--      logged as a WARNING and swallowed.
-- ============================================================

CREATE OR REPLACE FUNCTION link_driver_auth()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Email-only signups (admin, gate) have a NULL or empty phone. Skip them
  -- outright rather than running a pointless UPDATE against every driver row.
  IF NEW.phone IS NULL OR NEW.phone = '' THEN
    RETURN NEW;
  END IF;

  UPDATE drivers
  SET auth_id = NEW.id
  WHERE phone = NEW.phone AND auth_id IS NULL;

  IF FOUND THEN
    INSERT INTO user_roles (user_id, role)
    VALUES (NEW.id, 'driver')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never let profile linking break authentication. A driver whose row fails
  -- to link can still sign in; an admin can repair auth_id afterwards.
  RAISE WARNING 'link_driver_auth failed for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

-- ─── Harden the remaining functions ──────────────────────────
-- Same latent failure: unqualified table names resolved through an inherited
-- search_path. These run as triggers on public tables, so they have not broken
-- yet, but they would misbehave for any caller with a different search_path.
ALTER FUNCTION update_bus_last_exit()      SET search_path = public, pg_temp;
ALTER FUNCTION cleanup_old_bus_locations() SET search_path = public, pg_temp;
ALTER FUNCTION cleanup_old_eta_alerts()    SET search_path = public, pg_temp;
ALTER FUNCTION get_my_roll_no()            SET search_path = public, pg_temp;
