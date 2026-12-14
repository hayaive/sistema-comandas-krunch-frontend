import { useEffect, useState } from 'react'

/* Aviso de nueva versión (pedido de Elis, como en Delicias Karelys):
   revisa al abrir, cada 30 s y al volver a la app si el index publicado
   trae un bundle distinto al que está corriendo; si hay cambio, sale un
   diálogo centrado y amable (antes era una píldora negra montada sobre
   la barra de comanda en móvil: se veía fea y estorbaba).
   «Ahora no» lo cierra por esta sesión; al reabrir la app, si sigue
   desactualizada, vuelve a avisar. «Actualizar» recarga.
   La URL lleva marca de tiempo para saltar la caché del service worker. */

const bundleActual = () =>
  document.querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')?.src ?? ''

export function ActualizarApp() {
  const [hayNueva, setHayNueva] = useState(false)
  const [descartado, setDescartado] = useState(false)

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

  useEffect(() => {
    if (!hayNueva || descartado) return
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDescartado(true)
    }
    document.addEventListener('keydown', alTecla)
    return () => document.removeEventListener('keydown', alTecla)
  }, [hayNueva, descartado])

  if (!hayNueva || descartado) return null
  return (
    <div
      className="veil on actualizar-veil"
      onClick={(e) => e.target === e.currentTarget && setDescartado(true)}
    >
      <div
        className="actualizar-dialogo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="actualizar-titulo"
      >
        <img className="actualizar-logo" src="/icon-k-192.png" alt="" />
        <h3 id="actualizar-titulo">¡Actualización disponible!</h3>
        <p>
          Hay una nueva versión de Krunch lista. Actualiza para tener lo último; toma unos
          segundos.
        </p>
        <div className="actualizar-acciones">
          <button type="button" className="actualizar-luego" onClick={() => setDescartado(true)}>
            Ahora no
          </button>
          <button
            type="button"
            className="actualizar-ahora"
            autoFocus
            onClick={() => window.location.reload()}
          >
            Actualizar
          </button>
        </div>
      </div>
    </div>
  )
}
