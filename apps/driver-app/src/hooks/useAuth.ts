import { useEffect, useState } from 'react'
import supabase from '../lib/supabase'
import { setDriverDbId, setAssignedBusNumber } from '../lib/storage'
import type { Driver, BusAssignment } from '../types'

export function useAuth() {
  const [session,  setSession]  = useState<import('@supabase/supabase-js').Session | null>(null)
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  return { session, loading }
}

export function useDriverProfile(userId: string | undefined) {
  const [driver,  setDriver]  = useState<Driver | null>(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState<string | null>(null)

  const load = async () => {
    if (!userId) { setLoading(false); return }
    setLoading(true)
    const { data, error: err } = await supabase
      .from('drivers')
      .select('*')
      .eq('auth_id', userId)
      .single()

    if (err || !data) {
      setError('Driver profile not found. Contact admin to link your phone number.')
      setLoading(false)
      return
    }

    setDriver(data as Driver)
    // Cache drivers.id for background location task
    await setDriverDbId(data.id)
    setLoading(false)
    setError(null)
  }

  useEffect(() => { load() }, [userId])

  return { driver, loading, error, reload: load }
}

export function useBusAssignment(driverId: string | undefined) {
  const [assignment, setAssignment] = useState<BusAssignment | null>(null)
  const [loading,    setLoading]    = useState(true)

  const load = async () => {
    if (!driverId) { setLoading(false); return }
    setLoading(true)
    const { data } = await supabase
      .from('buses')
      .select('bus_number, route:route_id(name)')
      .eq('driver_id', driverId)
      .single()

    if (data) {
      // PostgREST types an embedded to-one relation as an array; at runtime
      // supabase-js hands back a single object. Same cast the web portals use.
      const routeName = (data.route as unknown as { name: string } | null)?.name ?? ''
      const a: BusAssignment = { busNumber: data.bus_number, routeName, driverId }
      setAssignment(a)
      await setAssignedBusNumber(data.bus_number)
    } else {
      setAssignment(null)
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [driverId])
  return { assignment, loading, reload: load }
}
