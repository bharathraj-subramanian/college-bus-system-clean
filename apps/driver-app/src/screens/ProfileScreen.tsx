import { useState, useEffect } from 'react'
import {
  View, Text, TouchableOpacity, StyleSheet,
  Alert, ScrollView, ActivityIndicator,
} from 'react-native'
import { BarCodeScanner } from 'expo-barcode-scanner'
import supabase  from '../lib/supabase'
import { useDriverProfile, useBusAssignment } from '../hooks/useAuth'

interface Props { userId: string }

export default function ProfileScreen({ userId }: Props) {
  const { driver,     loading: driverLoading }     = useDriverProfile(userId)
  const { assignment, loading: busLoading, reload } = useBusAssignment(driver?.id)

  const [scanMode,     setScanMode]     = useState(false)
  const [camPermission,setCamPermission]= useState<'granted'|'denied'|'undetermined'>('undetermined')
  const [scanning,     setScanning]     = useState(false)

  useEffect(() => {
    BarCodeScanner.requestPermissionsAsync().then(({ status }) => {
      setCamPermission(status as 'granted'|'denied'|'undetermined')
    })
  }, [])

  const handleQRScanned = async ({ data }: { data: string }) => {
    if (scanning) return
    setScanning(true)
    setScanMode(false)

    const busNum = parseInt(data.trim())
    if (isNaN(busNum) || busNum < 101 || busNum > 125) {
      Alert.alert('Invalid QR Code', `"${data}" is not a valid bus number (101–125).`)
      setScanning(false)
      return
    }

    Alert.alert(
      'Confirm Bus Assignment',
      `Assign yourself to Bus ${busNum}?`,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => setScanning(false) },
        {
          text: 'Confirm',
          onPress: async () => {
            if (!driver?.id) { setScanning(false); return }

            // First unassign from any current bus
            await supabase
              .from('buses')
              .update({ driver_id: null })
              .eq('driver_id', driver.id)

            // Assign to new bus
            const { error } = await supabase
              .from('buses')
              .update({ driver_id: driver.id })
              .eq('bus_number', busNum)

            if (error) {
              Alert.alert('Error', error.message)
            } else {
              Alert.alert('✅ Success', `You are now assigned to Bus ${busNum}`)
              await reload()
            }
            setScanning(false)
          },
        },
      ],
    )
  }

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive',
        onPress: async () => {
          await supabase.auth.signOut()
        },
      },
    ])
  }

  if (driverLoading || busLoading) {
    return <View style={styles.center}><ActivityIndicator color="#f59e0b" size="large"/></View>
  }

  if (scanMode) {
    if (camPermission !== 'granted') {
      return (
        <View style={styles.center}>
          <Text style={styles.permText}>Camera permission denied.</Text>
          <Text style={styles.permSub}>Enable it in Settings → Apps → Bus Driver</Text>
          <TouchableOpacity style={styles.btn} onPress={() => setScanMode(false)}>
            <Text style={styles.btnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      )
    }
    return (
      <View style={styles.scanContainer}>
        <BarCodeScanner
          onBarCodeScanned={handleQRScanned}
          style={StyleSheet.absoluteFillObject}
        />
        <View style={styles.scanOverlay}>
          <Text style={styles.scanTitle}>Scan Bus QR Code</Text>
          <View style={styles.scanFrame}/>
          <Text style={styles.scanHint}>Point camera at the QR code on the bus dashboard</Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => setScanMode(false)}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.nameText}>{driver?.name ?? 'Driver'}</Text>
        <Text style={styles.phoneText}>{driver?.phone}</Text>
      </View>

      <View style={styles.card}>
        <Row label="Bus Number"  value={assignment ? `Bus ${assignment.busNumber}` : 'Not assigned'} />
        <Row label="Route"       value={assignment?.routeName ?? '—'} />
        <Row label="Auth Linked" value={driver?.auth_id ? '✅ Active' : '⏳ Pending'} />
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.qrBtn} onPress={() => setScanMode(true)}>
          <Text style={styles.qrBtnText}>📷 Scan Bus QR Code</Text>
          <Text style={styles.qrBtnSub}>Confirm or change your bus assignment</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={rowStyles.row}>
      <Text style={rowStyles.label}>{label}</Text>
      <Text style={rowStyles.value}>{value}</Text>
    </View>
  )
}
const rowStyles = StyleSheet.create({
  row:   { flexDirection:'row', justifyContent:'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  label: { color: '#94a3b8', fontSize: 14 },
  value: { color: '#f1f5f9', fontSize: 14, fontWeight: '600', textAlign: 'right', flex: 1, marginLeft: 12 },
})

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#0f172a' },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a', padding: 24 },
  permText:     { color: '#f1f5f9', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  permSub:      { color: '#94a3b8', fontSize: 14, textAlign: 'center', marginBottom: 24 },
  header:       { padding: 24, paddingTop: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  nameText:     { fontSize: 24, fontWeight: '800', color: '#f1f5f9' },
  phoneText:    { fontSize: 15, color: '#94a3b8', marginTop: 4, fontFamily: 'monospace' },
  card:         { margin: 16, backgroundColor: '#1e293b', borderRadius: 16, padding: 16 },
  actions:      { padding: 16, gap: 12 },
  qrBtn:        { backgroundColor: '#1e40af', borderRadius: 14, padding: 18 },
  qrBtnText:    { fontSize: 17, fontWeight: '700', color: '#fff' },
  qrBtnSub:     { fontSize: 13, color: '#93c5fd', marginTop: 4 },
  logoutBtn:    { borderWidth: 1, borderColor: '#dc2626', borderRadius: 14, padding: 16, alignItems: 'center' },
  logoutText:   { color: '#dc2626', fontSize: 16, fontWeight: '600' },
  btn:          { backgroundColor: '#f59e0b', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 28, marginTop: 16 },
  btnText:      { color: '#0f172a', fontWeight: '700', fontSize: 15 },
  scanContainer:{ flex: 1 },
  scanOverlay:  { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 60, paddingHorizontal: 24 },
  scanTitle:    { fontSize: 22, fontWeight: '800', color: '#fff', textShadowColor: '#000', textShadowRadius: 4 },
  scanFrame:    { width: 220, height: 220, borderWidth: 3, borderColor: '#f59e0b', borderRadius: 16 },
  scanHint:     { fontSize: 14, color: '#fff', textAlign: 'center', textShadowColor: '#000', textShadowRadius: 4 },
  cancelBtn:    { backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 36 },
  cancelText:   { color: '#fff', fontSize: 16, fontWeight: '600' },
})
