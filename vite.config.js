import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        secure: true,
      },
      '/__dev/catalog': {
        target: 'https://kamolproject.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/__dev\/catalog/, '/api'),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyRequest) => {
            proxyRequest.removeHeader('cookie')
          })
        },
      },
      '/__dev/assets': {
        target: 'https://kamolproject.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/__dev\/assets/, '/api/files'),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyRequest) => {
            proxyRequest.removeHeader('cookie')
          })
          proxy.on('proxyRes', (proxyResponse) => {
            if (
              proxyResponse.statusCode >= 200
              && proxyResponse.statusCode < 300
              && String(proxyResponse.headers['content-type'] || '').startsWith('image/')
            ) {
              proxyResponse.headers['cache-control'] =
                'public, max-age=86400, stale-while-revalidate=604800'
            }
          })
        },
      },
    },
  },
})
