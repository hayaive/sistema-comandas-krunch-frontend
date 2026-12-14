import { useEffect, useState } from 'react'

/* Aviso de nueva versión (pedido de Elis, como en Delicias Karelys):
   revisa al abrir, cada 30 s y al volver a la app si el index publicado
   trae un bundle distinto al que está corriendo; si hay cambio, sale el
   botón «Actualizar» y el cliente no tiene que recargar a ciegas.
   La URL lleva marca de tiempo para saltar la caché del service worker. */

const bundleActual = () =>
  document.querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')?.src ?? ''

export function ActualizarApp() {
  const [hayNueva, setHayNueva] = useState(false)

  useEffect(() => {
    if (!import.meta.env.PROD) return
    let vivo = true
    const revisar = async () => {
      try {
        const r = await fetch(`/index.html?actualizar=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return
        const html = await r.text()
        const m = html.match(/\/assets\/index-[^"']+\.js/)
        if (vivo && m && !bundleActual().endsWith(m[0])) setHayNueva(true)
      } catch {
        /* sin conexión: se reintenta en el próximo ciclo */
      }
    }
    void revisar()
    const id = window.setInterval(revisar, 30_000)
    const alVolver = () => {
      if (document.visibilityState === 'visible') void revisar()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vivo = false
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [])

  if (!hayNueva) return null
  return (
    <div className="actualizar-banner" role="status">
      <span>Hay una nueva versión de Krunch</span>
      <button type="button" onClick={() => window.location.reload()}>
        Actualizar
      </button>
    </div>
  )
}
