import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        // Live Cloudflare Worker (so localhost works without a local worker)
        target: 'https://kamolproject.hayotovabubakir.workers.dev',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
