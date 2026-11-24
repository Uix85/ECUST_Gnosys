import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [vue()],
  base: command === 'build' ? '/ui-assets/' : '/',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    cors: { origin: /^http:\/\/127\.0\.0\.1:\d+$/ },
  },
  build: {
    manifest: true,
    rollupOptions: {
      input: fileURLToPath(new URL('./src/app/main.ts', import.meta.url)),
    },
  },
}))
