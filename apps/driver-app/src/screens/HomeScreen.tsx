import { useEffect, useState, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Alert, ActivityIndicator, RefreshControl,
} from 'react-native'
import supabase from '../lib/supabase'
import { useDriverProfile, useBusAssignment } from '../hooks/useAuth'
import { useTracking }      from '../hooks/useTracking'
import TrackingStatusCard   from '../components/TrackingStatusCard'
import StudentCard          from '../components/StudentCard'
import type { Student }     from '../types'

interface Props { userId: string }

export default function HomeScreen({ userId }: Props) {
  const { driver, loading: driverLoading, error: driverError } = useDriverProfile(userId)
  const { assignment, loading: busLoading, reload: reloadBus }  = useBusAssignment(driver?.id)
  const { isTracking, startTracking, stopTracking } = useTracking(assignment?.busNumber)

  const [students,  setStudents]  = useState<Student[]>([])
  const [search,    setSearch]    = useState('')
  const [stuLoading,setStuLoading]= useState(false)
  const [refreshing,setRefreshing]= useState(false)

  const loadStudents = useCallback(async () => {
    if (!assignment?.busNumber) return
    setStuLoading(true)
    const { data } = await supabase
      .from('students')
      .select('roll_no, name, stop_name, phone')
      .eq('bus_number', assignment.busNumber)
      .order('stop_name')
      .order('name')
    setStudents((data as Student[]) ?? [])
    setStuLoading(false)
  }, [assignment?.busNumber])

  useEffect(() => { loadStudents() }, [loadStudents])

  // Subscribe to bus_logs for auto-tracking prompts
  useEffect(() => {
    if (!assignment?.busNumber) return
    const ch = supabase
      .channel(`driver-bus-logs-${assignment.busNumber}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bus_logs',
          filter: `bus_number=eq.${assignment.busNumber}` },
        payload => {
          const dir = payload.new.direction as 'IN' | 'OUT'
          if (dir === 'OUT' && !isTracking) {
            Alert.alert(
              '🚌 Bus Left Gate',
              'Start location tracking so students can see where the bus is?',
              [
                { text: 'Not Now', style: 'cancel' },
                { text: 'Start Tracking', onPress: () => startTracking() },
              ],
            )
          } else if (dir === 'IN' && isTracking) {
            Alert.alert(
              '🏫 Bus Returned',
              'The bus is back at college. Stop location tracking?',
              [
                { text: 'Keep Tracking', style: 'cancel' },
                { text: 'Stop', style: 'destructive', onPress: stopTracking },
              ],
            )
          }
        })
      .subscribe()
    return () => { ch.unsubscribe() }
  }, [assignment?.busNumber, isTracking])

  const onRefresh = async () => {
    setRefreshing(true)
    await Promise.all([reloadBus(), loadStudents()])
    setRefreshing(false)
  }

  const filtered = students.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.stop_name.toLowerCase().includes(search.toLowerCase())
  )

  if (driverLoading || busLoading) {
    return <View style={styles.center}><ActivityIndicator color="#f59e0b" size="large"/></View>
  }

  if (driverError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorEmoji}>⚠️</Text>
        <Text style={styles.errorTitle}>Setup Incomplete</Text>
        <Text style={styles.errorMsg}>{driverError}</Text>
      </View>
    )
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#f59e0b"/>}
    >
      {/* Bus header */}
      <View style={styles.busHeader}>
        {assignment ? (
          <>
            <Text style={styles.busNum}>Bus {assignment.busNumber}</Text>
            <Text style={styles.busRoute}>{assignment.routeName}</Text>
          </>
        ) : (
          <View style={styles.noBus}>
            <Text style={styles.noBusText}>⚠️ No bus assigned — contact admin</Text>
          </View>
        )}
      </View>

      {/* Tracking card */}
      <TrackingStatusCard
        isTracking={isTracking}
        busNumber={assignment?.busNumber}
        onStart={startTracking}
        onStop={stopTracking}
      />

      {/* Student list */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Students ({students.length})
        </Text>
        <TextInput
          style={styles.search}
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name or stop…"
          placeholderTextColor="#475569"
        />
        {stuLoading ? (
          <ActivityIndicator color="#f59e0b" style={{ marginTop: 20 }}/>
        ) : (
          filtered.map(s => <StudentCard key={s.roll_no} student={s}/>)
        )}
        {!stuLoading && filtered.length === 0 && (
          <Text style={styles.emptyText}>No students found</Text>
        )}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: '#0f172a' },
  center:     { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a', padding: 24 },
  errorEmoji: { fontSize: 48, marginBottom: 12 },
  errorTitle: { fontSize: 20, fontWeight: '700', color: '#f1f5f9', textAlign: 'center', marginBottom: 8 },
  errorMsg:   { fontSize: 14, color: '#94a3b8', textAlign: 'center', lineHeight: 20 },
  busHeader:  { padding: 20, paddingTop: 12 },
  busNum:     { fontSize: 28, fontWeight: '800', color: '#f59e0b' },
  busRoute:   { fontSize: 15, color: '#94a3b8', marginTop: 2 },
  noBus:      { backgroundColor: '#451a03', borderRadius: 12, padding: 14 },
  noBusText:  { color: '#fcd34d', fontSize: 14, fontWeight: '600' },
  section:    { padding: 16 },
  sectionTitle:{ fontSize: 16, fontWeight: '700', color: '#f1f5f9', marginBottom: 10 },
  search:     { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#f1f5f9', marginBottom: 12 },
  emptyText:  { color: '#475569', textAlign: 'center', marginTop: 20, fontSize: 14 },
})
