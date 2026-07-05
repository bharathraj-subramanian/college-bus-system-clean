import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'

interface Props {
  isTracking: boolean
  busNumber:  number | undefined
  onStart:    () => Promise<boolean>
  onStop:     () => void
}

export default function TrackingStatusCard({ isTracking, busNumber, onStart, onStop }: Props) {
  return (
    <View style={[styles.card, isTracking ? styles.cardActive : styles.cardIdle]}>
      <View style={styles.row}>
        <View>
          <Text style={[styles.statusText, isTracking ? styles.textActive : styles.textIdle]}>
            {isTracking ? '● TRACKING ACTIVE' : '○ TRACKING PAUSED'}
          </Text>
          <Text style={styles.sub}>
            {isTracking
              ? `Bus ${busNumber} — students can see your location`
              : 'Students cannot see bus location'}
          </Text>
        </View>
      </View>
      <TouchableOpacity
        style={[styles.btn, isTracking ? styles.btnStop : styles.btnStart]}
        onPress={isTracking ? onStop : () => onStart()}
        disabled={!busNumber}
      >
        <Text style={styles.btnText}>
          {isTracking ? 'Stop Tracking' : 'Start Tracking'}
        </Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  card:       { margin: 16, marginTop: 0, borderRadius: 16, padding: 16, borderWidth: 1 },
  cardActive: { backgroundColor: '#052e16', borderColor: '#16a34a' },
  cardIdle:   { backgroundColor: '#1e293b', borderColor: '#334155' },
  row:        { marginBottom: 14 },
  statusText: { fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  textActive: { color: '#4ade80' },
  textIdle:   { color: '#94a3b8' },
  sub:        { fontSize: 12, color: '#64748b', marginTop: 3 },
  btn:        { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnStart:   { backgroundColor: '#16a34a' },
  btnStop:    { backgroundColor: '#dc2626' },
  btnText:    { color: '#fff', fontSize: 15, fontWeight: '700' },
})
