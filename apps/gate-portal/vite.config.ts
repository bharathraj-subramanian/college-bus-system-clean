import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Pinned so the three portals can run side by side on predictable URLs.
  server: { port: 5175, strictPort: true },
  // This portal renders no map, but keep the config consistent with the others:
  // excluding leaflet breaks any file that imports it. See admin-portal.
})
