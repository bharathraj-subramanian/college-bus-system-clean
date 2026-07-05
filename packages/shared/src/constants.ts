// packages/shared/src/constants.ts

export const BUS_NUMBERS = Array.from({ length: 25 }, (_, i) => 101 + i);

export const GATE_ID = "GATE_MAIN";

export const COLLEGE_COORDS = { lat: 9.9252, lng: 78.1198 };

export const BACKGROUND_LOCATION_TASK = "BACKGROUND_LOCATION_TASK";

export const OPERATING_HOURS = { start: "05:30", end: "20:00" };

export const DAYS_OF_WEEK = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

export const APP_SETTINGS_KEYS = [
  "telegram_bot_token",
  "telegram_admin_group_id",
  "eta_alert_cooldown_minutes",
  "penalty_threshold_minutes",
  "college_lat",
  "college_lng",
  "college_geofence_radius_meters",
  "operating_hours_start",
  "operating_hours_end",
] as const;
