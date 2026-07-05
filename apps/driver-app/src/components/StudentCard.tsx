import { memo } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native'
import type { Student } from '../types'

// React.memo prevents re-renders when parent updates (e.g. location polling)
const StudentCard = memo(function StudentCard({ student }: { student: Student }) {
  const callPhone = () => {
    if (!student.phone) return
    Linking.openURL(`tel:${student.phone}`)
  }

  return (
    <View style={styles.card}>
      <View style={styles.info}>
        <Text style={styles.name}>{student.name}</Text>
        <View style={styles.stopRow}>
          <Text style={styles.stopIcon}>📍</Text>
          <Text style={styles.stop}>{student.stop_name}</Text>
        </View>
      </View>
      {student.phone ? (
        <TouchableOpacity style={styles.callBtn} onPress={callPhone}>
          <Text style={styles.callIcon}>📞</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.noPhone}><Text style={styles.noPhoneText}>—</Text></View>
      )}
    </View>
  )
})

export default StudentCard

const styles = StyleSheet.create({
  card:        { flexDirection:'row', alignItems:'center', backgroundColor:'#1e293b', borderRadius:12, padding:14, marginBottom:8 },
  info:        { flex: 1 },
  name:        { fontSize: 15, fontWeight: '600', color: '#f1f5f9' },
  stopRow:     { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  stopIcon:    { fontSize: 11, marginRight: 4 },
  stop:        { fontSize: 12, color: '#94a3b8' },
  callBtn:     { backgroundColor: '#164e63', borderRadius: 10, padding: 10 },
  callIcon:    { fontSize: 18 },
  noPhone:     { padding: 10 },
  noPhoneText: { color: '#475569', fontSize: 14 },
})
