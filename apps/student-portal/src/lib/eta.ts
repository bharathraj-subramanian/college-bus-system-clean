/**
 * eta.ts — Client-side ETA and distance utilities.
 *
 * NOTE: This ETA is for real-time display only.
 * The server-side eta-notifier Edge Function calculates ETAs independently
 * and sends Telegram alerts. These two systems are intentionally separate.
 */

/** Haversine distance between two GPS points. Returns meters. */
export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R    = 6371000 // Earth radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a    =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Calculate ETA in minutes.
 * @param busSpeedKmh — current bus speed; falls back to 30 km/h if null/0.
 */
export function calculateETA(
  busLat: number, busLng: number,
  busSpeedKmh: number | null,
  stopLat: number, stopLng: number
): number {
  const distM  = haversineDistance(busLat, busLng, stopLat, stopLng)
  const speed  = (busSpeedKmh && busSpeedKmh > 0) ? busSpeedKmh : 30
  const speedMs = speed / 3.6
  return Math.round((distM / speedMs) / 60)
}

/** Bus status based on last location update time. */
export function getBusStatus(lastUpdate: Date | null): 'active' | 'idle' | 'offline' {
  if (!lastUpdate) return 'offline'
  const mins = (Date.now() - lastUpdate.getTime()) / 60000
  if (mins < 2)  return 'active'
  if (mins < 10) return 'idle'
  return 'offline'
}

/**
 * Parse PostGIS WKT point string to lat/lng.
 * Format: "POINT(longitude latitude)" — longitude first.
 */
export function parseWKT(wkt: string): { lat: number; lng: number } | null {
  const m = wkt.match(/POINT\(([\d.-]+)\s+([\d.-]+)\)/)
  if (!m) return null
  return { lng: parseFloat(m[1]), lat: parseFloat(m[2]) }
}

/**
 * Determine if the bus has likely passed the student's stop.
 * Uses simple distance comparison: if bus is closer to the next stop
 * than to this stop, and > 100m from this stop, the stop is likely passed.
 */
export function isStopPassed(
  busLat: number, busLng: number,
  stopLat: number, stopLng: number,
  nextStopLat?: number, nextStopLng?: number
): boolean {
  const distToStop = haversineDistance(busLat, busLng, stopLat, stopLng)
  if (!nextStopLat || !nextStopLng) return false
  if (distToStop < 100) return false // Bus is at/near the stop
  const distToNext = haversineDistance(busLat, busLng, nextStopLat, nextStopLng)
  return distToNext < distToStop
}
