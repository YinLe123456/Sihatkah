import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
// GitHub Pages hosts the app at /Sihatkah/ — the base is injected at build
// time (CI sets VITE_PAGES_BASE), defaulting to '/' for local dev.
const base = process.env.VITE_PAGES_BASE ?? '/'

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
})
