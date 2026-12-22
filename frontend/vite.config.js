import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    proxy: {
      '^/api(?:/|$)': {
        // Server-only configuration: never expose this target via VITE_* or define.
        target: process.env.API_PROXY_TARGET || loadEnv(mode, process.cwd(), 'API_PROXY_').API_PROXY_TARGET || 'http://127.0.0.1:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api(?=\/|$)/, '') || '/',
      },
    },
  },
}))
