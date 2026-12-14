import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite runs inside the Express dev server (middleware mode), so the whole app
// is served from one origin on port 3000.
const allowedHosts = ['localhost', '127.0.0.1']
if (process.env.BASE44_SANDBOX_HOST_DOMAIN) {
  allowedHosts.push('.' + process.env.BASE44_SANDBOX_HOST_DOMAIN)
}

export default defineConfig({
  plugins: [react()],
  server: {
    middlewareMode: true,
    allowedHosts,
    watch: { usePolling: true, interval: 300 }
  },
  build: { outDir: 'dist', emptyOutDir: true }
})
