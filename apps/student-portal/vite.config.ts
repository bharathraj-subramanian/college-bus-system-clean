import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  // Pinned so the three portals can run side by side on predictable URLs.
  server: { port: 5174, strictPort: true },
  // See admin-portal/vite.config.ts — excluding leaflet serves it as raw UMD
  // and `import L from 'leaflet'` resolves to undefined, blanking the page.
  optimizeDeps: { include: ['leaflet', 'react-leaflet'] },
})
