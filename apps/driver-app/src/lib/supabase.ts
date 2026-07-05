// Must be first import in the app — polyfills URL for React Native
import 'react-native-url-polyfill/auto'
import { createClient } from '@supabase/supabase-js'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'

const supabaseUrl  = Constants.expoConfig?.extra?.supabaseUrl     as string
const supabaseKey  = Constants.expoConfig?.extra?.supabaseAnonKey as string

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Supabase config missing from app.json extra fields')
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage:          AsyncStorage,
    autoRefreshToken: true,
    persistSession:   true,
    detectSessionInUrl: false,
  },
})

export default supabase
