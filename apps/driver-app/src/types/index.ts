export interface Driver {
  id: string
  auth_id: string | null
  name: string
  phone: string
}

export interface Bus {
  bus_number: number
  driver_id: string | null
  route_id: string | null
  rfid_epc: string | null
}

export interface Route {
  id: string
  name: string
  stops: Stop[]
}

export interface Stop {
  name: string
  lat: number
  lng: number
  order: number
}

export interface Student {
  roll_no: string
  name: string
  stop_name: string
  phone: string | null
}

export interface LocationPayload {
  bus_number: number
  driver_id: string
  location: string
  speed: number | null
  heading: number | null
  accuracy: number | null
  timestamp: string
}

export interface BusAssignment {
  busNumber: number
  routeName: string
  driverId: string
}
