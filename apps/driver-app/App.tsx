// Must be first — polyfills URL for React Native + Supabase
import 'react-native-url-polyfill/auto'
// Register background task before anything else
import './src/tasks/locationTask'

import { useEffect } from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createStackNavigator }     from '@react-navigation/stack'
import { Text, View }               from 'react-native'
import { StatusBar }                from 'expo-status-bar'
import supabase                     from './src/lib/supabase'
import { useAuth }                  from './src/hooks/useAuth'
import LoginScreen                  from './src/screens/LoginScreen'
import HomeScreen                   from './src/screens/HomeScreen'
import ProfileScreen                from './src/screens/ProfileScreen'

const Tab   = createBottomTabNavigator()
const Stack = createStackNavigator()

const THEME = {
  dark: true,
  colors: {
    primary:    '#f59e0b',
    background: '#0f172a',
    card:       '#1e293b',
    text:       '#f1f5f9',
    border:     '#334155',
    notification:'#f59e0b',
  },
}

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{icon}</Text>
    </View>
  )
}

function MainTabs({ userId }: { userId: string }) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle:        { backgroundColor: '#1e293b', borderBottomColor: '#334155', borderBottomWidth: 1 },
        headerTintColor:    '#f1f5f9',
        headerTitleStyle:   { fontWeight: '700' },
        tabBarStyle:        { backgroundColor: '#1e293b', borderTopColor: '#334155' },
        tabBarActiveTintColor:   '#f59e0b',
        tabBarInactiveTintColor: '#64748b',
      }}
    >
      <Tab.Screen
        name="Home"
        options={{
          title:   'Dashboard',
          tabBarIcon: ({ focused }) => <TabIcon icon="🚌" focused={focused}/>,
        }}
      >
        {() => <HomeScreen userId={userId}/>}
      </Tab.Screen>
      <Tab.Screen
        name="Profile"
        options={{
          title:   'Profile',
          tabBarIcon: ({ focused }) => <TabIcon icon="👤" focused={focused}/>,
        }}
      >
        {() => <ProfileScreen userId={userId}/>}
      </Tab.Screen>
    </Tab.Navigator>
  )
}

export default function App() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ fontSize: 48 }}>🚌</Text>
        <StatusBar style="light"/>
      </View>
    )
  }

  return (
    <NavigationContainer theme={THEME as never}>
      <StatusBar style="light"/>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {session ? (
          <Stack.Screen name="Main">
            {() => <MainTabs userId={session.user.id}/>}
          </Stack.Screen>
        ) : (
          <Stack.Screen name="Login" component={LoginScreen}/>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  )
}
