import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' keeps asset paths relative, so it works under any repo name on GitHub Pages
export default defineConfig({
  base: './',
  plugins: [react()],
})
