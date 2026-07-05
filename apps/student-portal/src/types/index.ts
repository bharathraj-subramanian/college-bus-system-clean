export interface Stop {
  name: string
  lat: number
  lng: number
  order: number
}

export interface BusLocation {
  id: string
  bus_number: number
  driver_id: string
  location: string
  speed: number | null
  heading: number | null
  accuracy: number | null
  timestamp: string
}

export interface BusLog {
  id: string
  bus_number: number
  direction: 'IN' | 'OUT'
  method: 'RFID' | 'MANUAL'
  timestamp: string
}
