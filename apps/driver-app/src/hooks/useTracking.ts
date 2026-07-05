import { useEffect, useState } from 'react'
import * as Location   from 'expo-location'
import { Alert }       from 'react-native'
import { BACKGROUND_LOCATION_TASK } from '../tasks/locationTask'
import { setTrackingEnabled, getTrackingEnabled } from '../lib/storage'

export function useTracking(busNumber: number | undefined) {
  const [isTracking, setIsTracking] = useState(false)

  // Sync tracking state from storage on mount
  useEffect(() => {
    getTrackingEnabled().then(setIsTracking)
  }, [])

  const startTracking = async (): Promise<boolean> => {
    if (!busNumber) {
      Alert.alert('No Bus Assigned', 'You need a bus assignment before tracking can start.')
      return false
    }

    const { status: fg } = await Location.requestForegroundPermissionsAsync()
    if (fg !== 'granted') {
      Alert.alert(
        'Location Permission Required',
        'Foreground location permission is needed to track the bus. Please enable it in Settings.',
      )
      return false
    }

    const { status: bg } = await Location.requestBackgroundPermissionsAsync()
    if (bg !== 'granted') {
      Alert.alert(
        'Background Location Required',
        'Background location is required so students receive updates even when the app is minimised. Please enable "Allow all the time" in Settings.',
      )
      return false
    }

    await setTrackingEnabled(true)

    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy:                        Location.Accuracy.Balanced,
      timeInterval:                    15000,      // 15 s minimum OS interval
      distanceInterval:                50,         // 50 m — task filters to 100 m internally
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Bus Tracking Active',
        notificationBody:  `Bus ${busNumber} — location sharing is on`,
        notificationColor: '#16a34a',
      },
    })

    setIsTracking(true)
    return true
  }

  const stopTracking = () => {
    Alert.alert(
      'Stop Tracking?',
      'Students will no longer receive live bus location updates.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop', style: 'destructive',
          onPress: async () => {
            await setTrackingEnabled(false)
            await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK).catch(() => {})
            setIsTracking(false)
          },
        },
      ],
    )
  }

  return { isTracking, startTracking, stopTracking }
}
