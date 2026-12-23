// vitest.config.js
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    css: true,
    // Los tests del cliente prueban el modo con servidor; la API local se prueba aparte.
    env: { VITE_USE_API: '1' },
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
})
