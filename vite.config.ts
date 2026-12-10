import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import pkg from './package.json' with { type: 'json' }

// Los datos viven en la API (VITE_API_URL); este servidor solo sirve la SPA.
// La vista /tv es una ruta del mismo SPA: el servidor de desarrollo y los
// despliegues estáticos (Vercel/Netlify/Railway) deben servir index.html
// para cualquier ruta (ver README, notas de despliegue).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Versión semántica de package.json, visible en el footer.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { host: '127.0.0.1', port: 5173 },
})
