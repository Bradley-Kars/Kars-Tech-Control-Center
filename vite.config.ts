import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  // Expose the dev app over Tailscale (hostname + CGNAT IP) on port 8443.
  // Vite blocks unknown Host headers by default -> 403. Allow the tailnet names.
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    allowedHosts: [
      'kars-tech-solutions.tailf6d3b4.ts.net',
      '100.124.179.122',
      'localhost',
      '127.0.0.1',
    ],
  },
  preview: {
    host: true,
    port: 8443,
    strictPort: true,
    allowedHosts: [
      'kars-tech-solutions.tailf6d3b4.ts.net',
      '100.124.179.122',
      'localhost',
      '127.0.0.1',
    ],
  },
  envPrefix: ['VITE_'],
  build: {
    target: 'es2021',
    minify: !process.env.TAURI_DEBUG ? 'esbuild' : false,
    sourcemap: !!process.env.TAURI_DEBUG,
  },
})
