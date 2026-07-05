import * as TaskManager from 'expo-task-manager'
import * as Location   from 'expo-location'
import supabase from '../lib/supabase'
import {
  getTrackingEnabled, getAssignedBusNumber, getDriverDbId,
  getLastSentLocation, setLastSentLocation,
  enqueueLocation, getOfflineQueue, clearOfflineQueue,
  type OfflineQueueItem,
} from '../lib/storage'

export const BACKGROUND_LOCATION_TASK = 'BACKGROUND_LOCATION_TASK'

/** Haversine distance in metres */
function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R    = 6371000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a    =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Drain the offline queue when network is available */
async function drainOfflineQueue(): Promise<void> {
  const queue = await getOfflineQueue()
  if (queue.length === 0) return

  const failed: OfflineQueueItem[] = []
  for (const item of queue) {
    const { error } = await supabase.from('bus_locations').insert(item)
    if (error) failed.push(item)
  }

  await clearOfflineQueue()
  for (const item of failed) await enqueueLocation(item)
}

/** Checks if current time is within operating hours (05:30 – 20:00) */
function isOperatingHours(): boolean {
  const now   = new Date()
  const h     = now.getHours()
  const m     = now.getMinutes()
  const total = h * 60 + m
  return total >= 330 && total < 1200  // 5h30 = 330 min, 20h00 = 1200 min
}

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.error('[LocationTask] Error:', error.message)
    return
  }

  try {
    // Guard: tracking must be enabled
    if (!(await getTrackingEnabled())) return

    // Guard: operating hours
    if (!isOperatingHours()) return

    // Guard: required state
    const busNumber = await getAssignedBusNumber()
    const driverDbId = await getDriverDbId()
    if (!busNumber || !driverDbId) return

    const { locations } = data as { locations: Location.LocationObject[] }
    const lastSent = await getLastSentLocation()

    for (const loc of locations) {
      const timeSinceLast = lastSent ? Date.now() - lastSent.timestamp : Infinity
      const distance = lastSent
        ? haversineDistance(lastSent.lat, lastSent.lng, loc.coords.latitude, loc.coords.longitude)
        : Infinity

      // Send if moved ≥100m OR ≥30 seconds since last send
      if (distance < 100 && timeSinceLast < 30000) continue

      // PostGIS WKT format: POINT(longitude latitude) — longitude FIRST
      const payload: OfflineQueueItem = {
        bus_number: busNumber,
        driver_id:  driverDbId,  // drivers.id UUID, NOT auth.uid()
        location:   `POINT(${loc.coords.longitude} ${loc.coords.latitude})`,
        speed:      loc.coords.speed != null ? Math.round(loc.coords.speed * 3.6) : null, // m/s → km/h
        heading:    loc.coords.heading,
        accuracy:   loc.coords.accuracy,
        timestamp:  new Date(loc.timestamp).toISOString(),
      }

      const { error: insertErr } = await supabase.from('bus_locations').insert(payload)

      if (!insertErr) {
        await setLastSentLocation({
          lat:       loc.coords.latitude,
          lng:       loc.coords.longitude,
          timestamp: Date.now(),
        })
        // Try draining offline queue now that we have connectivity
        await drainOfflineQueue()
      } else {
        console.warn('[LocationTask] Insert failed, queuing offline:', insertErr.message)
        await enqueueLocation(payload)
      }
    }
  } catch (e) {
    console.error('[LocationTask] Unexpected error:', e)
  }
})
