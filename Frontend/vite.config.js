import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // Lắng nghe trên mọi interface mạng (0.0.0.0)
    // Keep the browser's Host so Spring sees same-origin requests on LAN and localhost.
    proxy: {
      '^/api(?:/|$)': { target: 'http://127.0.0.1:5000', changeOrigin: false },
    },
    allowedHosts: true, // Cho phép tất cả domain tunnel (loca.lt, ngrok, pinggy, v.v.)
  },
})
