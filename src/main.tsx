import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// PWA instalable (§15.6): registra el service worker solo en producción.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // ?v=<versión> salta la caché HTTP de 4 h del sw.js en cada publicación.
    navigator.serviceWorker.register(`/sw.js?v=${__APP_VERSION__}`)
      .then((reg) => reg.update())
      .catch(() => {
        /* sin SW la app funciona igual en el navegador */
      })
    // Cuando entra un service worker nuevo, recargar una vez para que
    // la limpieza de caché surta efecto sin que el cliente haga nada.
    let recargando = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (recargando) return
      recargando = true
      window.location.reload()
    })
  })
}
