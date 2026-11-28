import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    // Uncommon dev ports so this app rarely clashes with other projects.
    // strictPort: fail loudly instead of silently moving to another port.
    port: Number(process.env.WEB_PORT ?? 35173),
    strictPort: true,
    // The API runs on :33000; the browser calls /api/* on the same origin.
    proxy: {
      '/api': {
        target: process.env.API_URL ?? 'http://localhost:33000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
})
