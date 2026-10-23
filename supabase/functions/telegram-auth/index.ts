// supabase/functions/telegram-auth/index.ts
// Handles student authentication via Telegram OTP.
// Deno runtime — use Deno.env.get() and "npm:" imports.

import { createClient } from "npm:@supabase/supabase-js@2";
import jwt from "npm:jsonwebtoken@9";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Fixed namespace for deriving student subject IDs. Arbitrary but must not change,
// or every student's `sub` changes with it.
const STUDENT_NS = "6f9619ff-8b86-d011-b42d-00c04fc964ff";

/**
 * RFC 4122 v5 UUID (SHA-1) from the namespace above plus `name`.
 *
 * The `sub` claim MUST be a UUID. Postgres defines auth.uid() as
 * (auth.jwt() ->> 'sub')::uuid, so a non-UUID sub — a roll number, say — makes
 * that cast raise 22P02 "invalid input syntax for type uuid". Every RLS policy
 * here reaches auth.uid() via get_my_role(), so a bad sub failed EVERY query the
 * student portal made, before any policy was even evaluated.
 *
 * Derived from roll_no so a student's subject ID is stable across logins.
 * Nothing authorises off it — policies use the roll_no claim via get_my_roll_no().
 */
async function uuidV5(name: string, namespace = STUDENT_NS): Promise<string> {
  const nsBytes = Uint8Array.from(
    namespace.replace(/-/g, "").match(/.{2}/g)!.map((b) => parseInt(b, 16)),
  );
  const nameBytes = new TextEncoder().encode(name);
  const input = new Uint8Array(nsBytes.length + nameBytes.length);
  input.set(nsBytes, 0);
  input.set(nameBytes, nsBytes.length);

  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", input)).slice(0, 16);
  digest[6] = (digest[6] & 0x0f) | 0x50; // version 5
  digest[8] = (digest[8] & 0x3f) | 0x80; // RFC 4122 variant

  const hex = [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // SUPABASE_SERVICE_ROLE_KEY is the name the Edge runtime auto-injects. The
  // SUPABASE_ prefix is reserved, so `supabase secrets set SUPABASE_SERVICE_KEY`
  // is rejected by the CLI and that variable is always undefined in production.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
     Deno.env.get("SUPABASE_SERVICE_KEY"))!,
  );

  const url = new URL(req.url);
  const path = url.pathname.split("/").pop(); // "send" or "verify"

  try {
    if (path === "send") {
      return await handleSend(req, supabase);
    } else if (path === "verify") {
      return await handleVerify(req, supabase);
    } else {
      return json({ error: "Not found" }, 404);
    }
  } catch (err) {
    console.error("Unhandled error:", err);
    return json({ error: "Internal server error" }, 500);
  }
});

async function handleSend(req: Request, supabase: ReturnType<typeof createClient>) {
  const body = await req.json().catch(() => ({}));
  const roll_no = (body.roll_no ?? "").trim();
  if (!roll_no) return json({ error: "roll_no is required" }, 400);

  // Fetch student
  const { data: student, error: sErr } = await supabase
    .from("students")
    .select("roll_no, name, telegram_chat_id")
    .eq("roll_no", roll_no)
    .single();

  if (sErr || !student) return json({ error: "Student not found" }, 404);

  // Rate limit: one OTP per 60 seconds
  const { data: existing } = await supabase
    .from("otp_codes")
    .select("last_requested_at")
    .eq("roll_no", roll_no)
    .eq("used", false)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (existing) {
    const secondsAgo = (Date.now() - new Date(existing.last_requested_at).getTime()) / 1000;
    if (secondsAgo < 60) {
      const retryAfter = Math.ceil(60 - secondsAgo);
      return json({ error: "Please wait before requesting a new OTP", retry_after_seconds: retryAfter }, 429);
    }
  }

  // Delete all existing unused OTPs for this roll_no
  await supabase
    .from("otp_codes")
    .delete()
    .eq("roll_no", roll_no)
    .eq("used", false);

  // Generate cryptographically secure 6-digit OTP
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const code = String(100000 + (array[0] % 900000));

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const { error: insertErr } = await supabase.from("otp_codes").insert({
    roll_no,
    code,
    expires_at: expiresAt,
    used: false,
    attempt_count: 0,
    last_requested_at: new Date().toISOString(),
  });

  if (insertErr) {
    console.error("OTP insert error:", insertErr);
    return json({ error: "Failed to create OTP" }, 500);
  }

  // Fetch bot token from app_settings
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "telegram_bot_token")
    .single();

  if (!setting?.value || setting.value === "REPLACE_WITH_REAL_TOKEN") {
    console.error("Telegram bot token not configured in app_settings");
    return json({ error: "Telegram not configured" }, 500);
  }

  const botToken = setting.value;
  const text = `🔐 Your Bus Tracker OTP: *${code}*\n\nThis code expires in 10 minutes. Do not share it with anyone.`;

  const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: student.telegram_chat_id,
      text,
      parse_mode: "Markdown",
    }),
  });

  const tgData = await tgRes.json();
  if (!tgData.ok) {
    console.error("Telegram API error:", tgData);
    return json({ error: "Failed to send OTP via Telegram. Check your Telegram setup." }, 500);
  }

  return json({ success: true, message: "OTP sent to your Telegram account" });
}

async function handleVerify(req: Request, supabase: ReturnType<typeof createClient>) {
  const body = await req.json().catch(() => ({}));
  const roll_no = (body.roll_no ?? "").trim();
  const code    = (body.code ?? "").trim();

  if (!roll_no || !code) return json({ error: "roll_no and code are required" }, 400);

  // Fetch latest valid OTP
  const { data: otp, error: otpErr } = await supabase
    .from("otp_codes")
    .select("*")
    .eq("roll_no", roll_no)
    .eq("used", false)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (otpErr || !otp) return json({ error: "OTP not found or expired" }, 400);

  if (otp.attempt_count >= 3) {
    return json({ error: "Too many failed attempts. Request a new OTP." }, 429);
  }

  // Constant-time comparison
  const encoder = new TextEncoder();
  const a = encoder.encode(otp.code);
  const b = encoder.encode(code);

  let match = a.length === b.length;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) match = false;
  }

  if (!match) {
    await supabase
      .from("otp_codes")
      .update({ attempt_count: otp.attempt_count + 1 })
      .eq("id", otp.id);
    return json({ error: "Invalid OTP" }, 400);
  }

  // Mark OTP as used
  await supabase.from("otp_codes").update({ used: true }).eq("id", otp.id);

  // Fetch student info
  const { data: student } = await supabase
    .from("students")
    .select("roll_no, name, bus_number, stop_name")
    .eq("roll_no", roll_no)
    .single();

  // Sign custom JWT
  const jwtSecret = Deno.env.get("JWT_SECRET");
  if (!jwtSecret) {
    console.error("JWT_SECRET not set");
    return json({ error: "Server configuration error" }, 500);
  }

  const payload = {
    // Must be a UUID — see uuidV5(). Authorisation keys off roll_no, not this.
    sub:      await uuidV5(roll_no),
    aud:      "authenticated",
    role:     "authenticated",
    app_role: "student",
    roll_no:  roll_no,
    exp:      Math.floor(Date.now() / 1000) + 86400, // 24 hours
  };

  const token = jwt.sign(payload, jwtSecret, { algorithm: "HS256" });

  return json({
    token,
    student: {
      name:       student?.name,
      bus_number: student?.bus_number,
      stop_name:  student?.stop_name,
    },
  });
}
