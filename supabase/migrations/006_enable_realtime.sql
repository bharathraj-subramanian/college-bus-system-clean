-- ============================================================
-- 006_enable_realtime.sql
-- Makes gate logs and bus positions appear live instead of only after a
-- manual page refresh.
--
-- CAUSE: the portals already subscribe to postgres_changes — the gate portal's
-- live feed, the admin dashboard's recent-activity list, the admin live map,
-- and the student home screen all call supabase.channel(...).on('postgres_changes').
-- But the `supabase_realtime` publication contained ZERO tables, so Postgres
-- never emitted the replication messages those subscriptions depend on. Every
-- channel connected successfully and then sat silent forever, which is exactly
-- why a refresh was needed to see a newly logged bus.
--
-- Adding a table to the publication is what the dashboard's
-- Database -> Replication toggle does; doing it here keeps it reproducible.
-- ============================================================

-- The publication normally ships with the project, but create it empty if a
-- fresh project somehow lacks it, so this migration is self-contained.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- Add each table only if it is not already a member — ALTER PUBLICATION ... ADD
-- errors on duplicates, which would make this migration non-rerunnable.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bus_logs', 'bus_locations', 'gate_heartbeats', 'penalties']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- gate_heartbeats is written by upsert, so subscribers see UPDATE events. With
-- the default replica identity an UPDATE only replicates the primary key, which
-- is not enough for Realtime to evaluate RLS against the changed row — the event
-- gets dropped. FULL makes the whole row available.
ALTER TABLE gate_heartbeats REPLICA IDENTITY FULL;

-- bus_logs and bus_locations are insert-only in normal operation, where the
-- default (primary key) replica identity is sufficient.
