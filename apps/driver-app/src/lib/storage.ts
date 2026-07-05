import AsyncStorage from '@react-native-async-storage/async-storage'

// Keys used throughout the app
export const KEYS = {
  TRACKING_ENABLED:    'tracking_enabled',
  ASSIGNED_BUS_NUMBER: 'assigned_bus_number',
  DRIVER_DB_ID:        'driver_db_id',       // drivers.id UUID (NOT auth.uid)
  LAST_SENT_LOCATION:  'last_sent_location',
  OFFLINE_QUEUE:       'offline_location_queue',
} as const

export interface LastSentLocation {
  lat: number
  lng: number
  timestamp: number // Date.now()
}

export interface OfflineQueueItem {
  bus_number: number
  driver_id: string
  location: string
  speed: number | null
  heading: number | null
  accuracy: number | null
  timestamp: string
}

export async function getTrackingEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.TRACKING_ENABLED)) === 'true'
}
export async function setTrackingEnabled(val: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.TRACKING_ENABLED, val ? 'true' : 'false')
}

export async function getAssignedBusNumber(): Promise<number | null> {
  const v = await AsyncStorage.getItem(KEYS.ASSIGNED_BUS_NUMBER)
  return v ? parseInt(v) : null
}
export async function setAssignedBusNumber(n: number): Promise<void> {
  await AsyncStorage.setItem(KEYS.ASSIGNED_BUS_NUMBER, String(n))
}

export async function getDriverDbId(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.DRIVER_DB_ID)
}
export async function setDriverDbId(id: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.DRIVER_DB_ID, id)
}

export async function getLastSentLocation(): Promise<LastSentLocation | null> {
  const v = await AsyncStorage.getItem(KEYS.LAST_SENT_LOCATION)
  return v ? JSON.parse(v) : null
}
export async function setLastSentLocation(loc: LastSentLocation): Promise<void> {
  await AsyncStorage.setItem(KEYS.LAST_SENT_LOCATION, JSON.stringify(loc))
}

const MAX_QUEUE = 500
export async function enqueueLocation(item: OfflineQueueItem): Promise<void> {
  const raw   = await AsyncStorage.getItem(KEYS.OFFLINE_QUEUE)
  const queue: OfflineQueueItem[] = raw ? JSON.parse(raw) : []
  queue.push(item)
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE)
  await AsyncStorage.setItem(KEYS.OFFLINE_QUEUE, JSON.stringify(queue))
}
export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  const raw = await AsyncStorage.getItem(KEYS.OFFLINE_QUEUE)
  return raw ? JSON.parse(raw) : []
}
export async function clearOfflineQueue(): Promise<void> {
  await AsyncStorage.removeItem(KEYS.OFFLINE_QUEUE)
}
