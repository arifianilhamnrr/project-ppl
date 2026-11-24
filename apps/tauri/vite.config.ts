import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Port 1420 mengikuti konvensi Tauri v2. clearScreen dimatikan agar pesan
// error Rust/Tauri tetap terlihat berdampingan dengan log Vite.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    hmr: true,
  },
})
