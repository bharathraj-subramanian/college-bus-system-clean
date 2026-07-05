// packages/shared/src/types.ts
// TypeScript interfaces matching the Supabase database schema.

export interface Driver {
  id: string;
  auth_id: string | null;
  name: string;
  phone: string;
  created_at: string;
}

export interface Route {
  id: string;
  name: string;
  stops: Stop[];
  created_at: string;
}

export interface Stop {
  name: string;
  lat: number;
  lng: number;
  order: number;
}

export interface Bus {
  bus_number: number;
  driver_id: string | null;
  route_id: string | null;
  rfid_epc: string | null;
  last_exit: string | null;
  created_at: string;
  // Joined fields
  driver?: Pick<Driver, 'id' | 'name' | 'phone'>;
  route?: Route;
}

export interface Student {
  roll_no: string;
  name: string;
  telegram_chat_id: string;
  telegram_username: string | null;
  bus_number: number | null;
  stop_name: string;
  phone: string | null;
  created_at: string;
}

export interface BusLog {
  id: string;
  bus_number: number;
  direction: 'IN' | 'OUT';
  method: 'RFID' | 'MANUAL';
  gate_user_id: string | null;
  timestamp: string;
}

export interface BusLocation {
  id: string;
  bus_number: number;
  driver_id: string;
  location: string; // PostGIS WKT: "POINT(lng lat)"
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  timestamp: string;
}

export interface BusSchedule {
  id: string;
  bus_number: number;
  stop_name: string;
  scheduled_arrival: string; // "HH:MM:SS"
  day_of_week: number | null;
}

export interface Penalty {
  id: string;
  bus_number: number;
  driver_id: string | null;
  stop_name: string;
  scheduled_time: string;
  actual_arrival: string;
  delay_minutes: number;
  notified: boolean;
  excused: boolean;
  excuse_note: string | null;
  created_at: string;
  driver?: Pick<Driver, 'name'>;
}

export interface AppSetting {
  key: string;
  value: string;
}

export interface GateHeartbeat {
  id: string;
  gate_id: string;
  last_ping: string;
  ip_address: string | null;
}

export interface UserRole {
  user_id: string;
  role: 'admin' | 'gate' | 'driver';
  created_at: string;
}

export type Direction = 'IN' | 'OUT';
export type LogMethod = 'RFID' | 'MANUAL';
export type UserRoleType = 'admin' | 'gate' | 'driver';
