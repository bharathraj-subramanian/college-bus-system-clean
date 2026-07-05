import { useState } from 'react'
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native'
import supabase from '../lib/supabase'

type Step = 'phone' | 'otp'

export default function LoginScreen() {
  const [step,    setStep]    = useState<Step>('phone')
  const [phone,   setPhone]   = useState('+91')
  const [otp,     setOtp]     = useState('')
  const [loading, setLoading] = useState(false)

  const sendOTP = async () => {
    const clean = phone.trim()
    if (!clean.startsWith('+') || clean.length < 10) {
      Alert.alert('Invalid phone', 'Enter your number in international format, e.g. +919876543210')
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.signInWithOtp({ phone: clean })
    setLoading(false)
    if (error) { Alert.alert('Error', error.message); return }
    setStep('otp')
  }

  const verifyOTP = async () => {
    if (otp.length !== 6) { Alert.alert('Invalid OTP', 'Enter the 6-digit code from SMS'); return }
    setLoading(true)
    const { error } = await supabase.auth.verifyOtp({
      phone: phone.trim(), token: otp, type: 'sms',
    })
    setLoading(false)
    if (error) { Alert.alert('Verification Failed', error.message); return }
    // Navigation handled automatically by App.tsx auth state listener
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.card}>
        <Text style={styles.emoji}>🚌</Text>
        <Text style={styles.title}>Driver Login</Text>
        <Text style={styles.subtitle}>
          {step === 'phone' ? 'Enter your registered phone number' : 'Enter the OTP sent via SMS'}
        </Text>

        {step === 'phone' ? (
          <>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoFocus
              placeholder="+919876543210"
              placeholderTextColor="#64748b"
            />
            <TouchableOpacity
              style={[styles.btn, loading && styles.btnDisabled]}
              onPress={sendOTP}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color="#0f172a"/>
                : <Text style={styles.btnText}>Send OTP</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.label}>6-Digit OTP</Text>
            <TextInput
              style={[styles.input, styles.otpInput]}
              value={otp}
              onChangeText={t => setOtp(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              placeholder="000000"
              placeholderTextColor="#64748b"
            />
            <TouchableOpacity
              style={[styles.btn, loading && styles.btnDisabled]}
              onPress={verifyOTP}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color="#0f172a"/>
                : <Text style={styles.btnText}>Verify & Sign In</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setStep('phone'); setOtp('') }} style={styles.back}>
              <Text style={styles.backText}>← Change number</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', padding: 24 },
  card:      { backgroundColor: '#1e293b', borderRadius: 20, padding: 28, borderWidth: 1, borderColor: '#334155' },
  emoji:     { fontSize: 48, textAlign: 'center', marginBottom: 12 },
  title:     { fontSize: 24, fontWeight: '800', color: '#f1f5f9', textAlign: 'center', marginBottom: 4 },
  subtitle:  { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginBottom: 24 },
  label:     { fontSize: 12, color: '#94a3b8', fontWeight: '600', marginBottom: 6 },
  input:     { backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#475569', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#f1f5f9', marginBottom: 16 },
  otpInput:  { fontSize: 28, letterSpacing: 12, textAlign: 'center', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  btn:       { backgroundColor: '#f59e0b', borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  btnDisabled:{ opacity: 0.5 },
  btnText:   { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  back:      { marginTop: 16, alignItems: 'center' },
  backText:  { color: '#64748b', fontSize: 14 },
})
