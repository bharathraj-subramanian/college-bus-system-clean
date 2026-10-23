import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Pinned so the three portals can run side by side on predictable URLs.
  // strictPort makes a clash fail loudly instead of silently moving to 5176.
  server: { port: 5173, strictPort: true },
  // Do NOT exclude leaflet from optimizeDeps. It ships as UMD with no ESM
  // entry, so excluding it makes Vite serve dist/leaflet-src.js untransformed;
  // `import L from 'leaflet'` then yields undefined and the first L.Icon access
  // throws at module-eval time, blanking the whole app. Pre-bundling converts
  // it to ESM with a real default export.
  optimizeDeps: {
    include: ['leaflet', 'react-leaflet'],
  },
})
