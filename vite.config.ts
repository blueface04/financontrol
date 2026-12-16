import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Escribe precache.json con todos los archivos de la versión publicada. El
 * service worker (public/sw.js) los guarda en el teléfono para que la app
 * entera, también las partes que se cargan después, abra sin internet.
 */
const precacheList = (): Plugin => ({
  name: 'financontrol-precache',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle)
      .filter(file => file.startsWith('assets/') && !file.endsWith('.map'))
      .map(file => `/${file}`)
    this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) })
  },
})

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), precacheList()],
})
