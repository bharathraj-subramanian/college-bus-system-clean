// supabase/functions/eta-notifier/index.ts
// Called every 60 seconds via pg_cron or Raspberry Pi cron.
// Sends ETA alerts to students and detects late arrivals for penalties.

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface Stop {
  name: string;
  lat: number;
  lng: number;
  order: number;
}

interface ActiveBus {
  bus_number: number;
  location: string;
  speed: number | null;
  route_id: string;
  driver_name: string;
  driver_id: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_KEY")!,
  );

  try {
    // ── 1. Fetch app settings ──────────────────────────────────────────────────
    const { data: settings } = await supabase.from("app_settings").select("key, value");
    const cfg: Record<string, string> = {};
    for (const s of settings ?? []) cfg[s.key] = s.value;

    const botToken      = cfg["telegram_bot_token"];
    const adminGroupId  = cfg["telegram_admin_group_id"];
    const cooldownMin   = parseInt(cfg["eta_alert_cooldown_minutes"] ?? "30");
    const penaltyThresh = parseInt(cfg["penalty_threshold_minutes"] ?? "5");

    if (!botToken || botToken === "REPLACE_WITH_REAL_TOKEN") {
      console.warn("Telegram bot token not configured — skipping notifications");
      return new Response(JSON.stringify({ skipped: true, reason: "No bot token" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── 2. Fetch active buses (location within last 3 minutes) ─────────────────
    const { data: activeBuses, error: busErr } = await supabase.rpc("get_active_buses");
    // Fallback: manual query if RPC not available
    let buses: ActiveBus[] = activeBuses ?? [];

    if (busErr || !activeBuses) {
      const { data: rawBuses } = await supabase
        .from("bus_locations")
        .select(`
          bus_number,
          location,
          speed,
          timestamp,
          buses!inner(route_id, driver_id, drivers!inner(name, id))
        `)
        .gt("timestamp", new Date(Date.now() - 3 * 60 * 1000).toISOString())
        .order("bus_number")
        .order("timestamp", { ascending: false });

      // Deduplicate to latest per bus
      const seen = new Set<number>();
      buses = [];
      for (const row of rawBuses ?? []) {
        if (!seen.has(row.bus_number)) {
          seen.add(row.bus_number);
          const bus = row.buses as any;
          const driver = bus?.drivers;
          buses.push({
            bus_number:  row.bus_number,
            location:    row.location,
            speed:       row.speed,
            route_id:    bus?.route_id,
            driver_name: driver?.name ?? "Unknown",
            driver_id:   driver?.id,
          });
        }
      }
    }

    let processed = 0;

    for (const bus of buses) {
      if (!bus.route_id) continue;

      // ── 3. Fetch route stops ───────────────────────────────────────────────
      const { data: routeData } = await supabase
        .from("routes")
        .select("stops")
        .eq("id", bus.route_id)
        .single();

      const stops: Stop[] = routeData?.stops ?? [];
      const now = new Date();
      const dayOfWeek = now.getDay();

      for (const stop of stops) {
        // ── 4. Distance calculation via PostGIS ──────────────────────────────
        const { data: distData } = await supabase.rpc("calculate_distance_to_stop", {
          bus_location: bus.location,
          stop_lng: stop.lng,
          stop_lat: stop.lat,
        });

        // Fallback: Haversine if RPC unavailable
        let distanceMeters: number = distData ?? haversine(
          extractLat(bus.location), extractLng(bus.location),
          stop.lat, stop.lng,
        );

        const speedKmh = (bus.speed && bus.speed > 0) ? bus.speed : 30;
        const speedMs  = speedKmh / 3.6;
        const etaSecs  = distanceMeters / speedMs;
        const etaMins  = Math.round(etaSecs / 60);

        // ── 5. ETA alert ────────────────────────────────────────────────────
        if (etaMins > 0 && etaMins <= 10) {
          const cooldownTime = new Date(Date.now() - cooldownMin * 60 * 1000).toISOString();
          const { data: recentAlert } = await supabase
            .from("bus_eta_alerts")
            .select("id")
            .eq("bus_number", bus.bus_number)
            .eq("stop_name", stop.name)
            .gt("alerted_at", cooldownTime)
            .limit(1)
            .single();

          if (!recentAlert) {
            // Fetch students at this stop
            const { data: students } = await supabase
              .from("students")
              .select("telegram_chat_id, name")
              .eq("bus_number", bus.bus_number)
              .eq("stop_name", stop.name);

            for (const student of students ?? []) {
              await sendTelegram(botToken, student.telegram_chat_id,
                `🚌 Bus ${bus.bus_number} is arriving at *${stop.name}* in approximately *${etaMins} minute${etaMins === 1 ? "" : "s"}*!`
              );
            }

            await supabase.from("bus_eta_alerts").insert({
              bus_number: bus.bus_number,
              stop_name:  stop.name,
              alerted_at: now.toISOString(),
            });
          }
        }

        // ── 6. Penalty detection (bus AT stop) ───────────────────────────────
        if (distanceMeters < 50) {
          const { data: schedule } = await supabase
            .from("bus_schedules")
            .select("scheduled_arrival")
            .eq("bus_number", bus.bus_number)
            .eq("stop_name", stop.name)
            .or(`day_of_week.eq.${dayOfWeek},day_of_week.is.null`)
            .limit(1)
            .single();

          if (schedule) {
            const scheduledParts = schedule.scheduled_arrival.split(":");
            const scheduledMinutes =
              parseInt(scheduledParts[0]) * 60 + parseInt(scheduledParts[1]);
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            const delayMinutes   = currentMinutes - scheduledMinutes;

            if (delayMinutes > penaltyThresh) {
              // Check for existing penalty today
              const today = now.toISOString().split("T")[0];
              const { data: existingPenalty } = await supabase
                .from("penalties")
                .select("id")
                .eq("bus_number", bus.bus_number)
                .eq("stop_name", stop.name)
                .gte("created_at", `${today}T00:00:00Z`)
                .limit(1)
                .single();

              if (!existingPenalty) {
                const { data: newPenalty } = await supabase
                  .from("penalties")
                  .insert({
                    bus_number:     bus.bus_number,
                    driver_id:      bus.driver_id,
                    stop_name:      stop.name,
                    scheduled_time: schedule.scheduled_arrival,
                    actual_arrival: now.toISOString(),
                    delay_minutes:  delayMinutes,
                    notified:       false,
                  })
                  .select("id")
                  .single();

                if (adminGroupId && adminGroupId !== "REPLACE_WITH_REAL_GROUP_ID") {
                  await sendTelegram(botToken, adminGroupId,
                    `⚠️ *Penalty Alert*\nBus ${bus.bus_number} arrived at *${stop.name}* ${delayMinutes} min late.\nDriver: ${bus.driver_name}\nScheduled: ${schedule.scheduled_arrival}`
                  );
                }

                if (newPenalty) {
                  await supabase
                    .from("penalties")
                    .update({ notified: true })
                    .eq("id", newPenalty.id);
                }
              }
            }
          }
        }
      }

      processed++;
    }

    return new Response(JSON.stringify({ success: true, processed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("eta-notifier fatal error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function sendTelegram(token: string, chatId: string, text: string) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown" }),
    });
    const data = await res.json();
    if (!data.ok) console.error(`Telegram error for chat ${chatId}:`, data.description);
  } catch (err) {
    console.error(`Failed to send Telegram message to ${chatId}:`, err);
  }
}

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 +
    Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function extractLat(wkt: string): number {
  const m = wkt.match(/POINT\(([\d.-]+)\s+([\d.-]+)\)/);
  return m ? parseFloat(m[2]) : 0;
}
function extractLng(wkt: string): number {
  const m = wkt.match(/POINT\(([\d.-]+)\s+([\d.-]+)\)/);
  return m ? parseFloat(m[1]) : 0;
}
