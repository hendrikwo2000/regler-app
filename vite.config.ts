import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    // Wir laden nur eigene Dateien, deshalb reicht ein Bundle ohne Aufteilung.
    chunkSizeWarningLimit: 800,
  },
})
