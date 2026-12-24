// @ts-expect-error sin @types/node en el proyecto; en runtime (Node) existe
import { readFileSync, writeFileSync } from 'node:fs'
// @ts-expect-error sin @types/node en el proyecto; en runtime (Node) existe
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import pkg from './package.json' with { type: 'json' }

/** La caché del service worker lleva la versión de la app: al publicar una
    versión nueva, el SW estrena caché y borra la anterior al activarse,
    sin que el cliente borre nada a mano (auditoría 2026-12-20). */
const swVersionado = (): Plugin => ({
  name: 'krunch-sw-versionado',
  apply: 'build',
  closeBundle() {
    const ruta = resolve('dist/sw.js')
    const salida = readFileSync(ruta, 'utf8').replaceAll('__APP_VERSION__', pkg.version)
    // Auditoría 2026-12-24: producción sirvió el marcador sin sustituir.
    // Si vuelve a pasar, el build FALLA aquí en vez de desplegarlo.
    if (salida.includes('__APP_VERSION__')) {
      throw new Error('dist/sw.js quedó con __APP_VERSION__ sin sustituir')
    }
    writeFileSync(ruta, salida)
  },
})

// Los datos viven en la API (VITE_API_URL); este servidor solo sirve la SPA.
// La vista /tv es una ruta del mismo SPA: el servidor de desarrollo y los
// despliegues estáticos (Vercel/Netlify/Railway) deben servir index.html
// para cualquier ruta (ver README, notas de despliegue).
export default defineConfig({
  plugins: [react(), tailwindcss(), swVersionado()],
  // Versión semántica de package.json, visible en el footer.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { host: '127.0.0.1', port: 5173 },
})
