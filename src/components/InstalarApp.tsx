import { useEffect, useState } from 'react'
import { IconInstalar } from './icons'

/* Botón «Instalar app» (PWA instalable, §15.6): visible mientras la app
   NO esté instalada en este equipo; si ya está instalada, el botón sobra
   (Elis 2026-12-24: seguía saliendo en el navegador con la app ya
   instalada). Señales de instalada, en orden:
   1. Se está corriendo como app (display-mode standalone / iOS).
   2. getInstalledRelatedApps() la reporta — exige que el manifiesto se
      declare a sí mismo en related_applications (platform webapp); sin
      eso Chrome devuelve vacío aunque esté instalada.
   3. Marca guardada en el equipo al abrir la app instalada o al
      instalarla (la app instalada y la pestaña comparten almacenamiento
      en Chrome). Si el navegador vuelve a ofrecer instalar
      (beforeinstallprompt), es que ya no está: la marca se borra. */

type EventoInstalar = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const CLAVE_INSTALADA = 'krunch-app-instalada'

const enModoApp = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: window-controls-overlay)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

const marcaGuardada = () => {
  try {
    return localStorage.getItem(CLAVE_INSTALADA) === '1'
  } catch {
    return false
  }
}

const guardarMarca = (instalada: boolean) => {
  try {
    if (instalada) localStorage.setItem(CLAVE_INSTALADA, '1')
    else localStorage.removeItem(CLAVE_INSTALADA)
  } catch {
    /* almacenamiento no disponible: quedan las otras señales */
  }
}

const yaInstalada = () => enModoApp() || marcaGuardada()

const esIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/* Captura temprana: beforeinstallprompt puede dispararse antes de que
   React monte el botón; se guarda a nivel de módulo desde la carga.
   Que el navegador lo ofrezca significa que la app NO está instalada
   (o fue desinstalada): se limpia cualquier marca vieja. */
let eventoGuardado: EventoInstalar | null = null
const oyentes = new Set<(e: EventoInstalar) => void>()
if (typeof window !== 'undefined') {
  if (enModoApp()) guardarMarca(true)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    guardarMarca(false)
    eventoGuardado = e as EventoInstalar
    oyentes.forEach((fn) => fn(eventoGuardado!))
  })
  window.addEventListener('appinstalled', () => guardarMarca(true))
}

export function InstalarApp({ className = '' }: { className?: string }) {
  const [evento, setEvento] = useState<EventoInstalar | null>(eventoGuardado)
  const [instalada, setInstalada] = useState(yaInstalada)
  const [verPasos, setVerPasos] = useState(false)

  useEffect(() => {
    const alPoder = (e: Event) => {
      e.preventDefault()
      setInstalada(false)
      setEvento(e as EventoInstalar)
    }
    const alInstalar = () => {
      guardarMarca(true)
      setInstalada(true)
      setEvento(null)
    }
    oyentes.add(alPoder)
    window.addEventListener('appinstalled', alInstalar)
    // Si la app ya está instalada en este equipo, el botón sobra.
    const nav = navigator as { getInstalledRelatedApps?: () => Promise<unknown[]> }
    nav.getInstalledRelatedApps?.().then((apps) => {
      if (apps.length > 0) alInstalar()
    }).catch(() => {})
    return () => {
      oyentes.delete(alPoder)
      window.removeEventListener('appinstalled', alInstalar)
    }
  }, [])

  if (instalada) return null

  const instalar = async () => {
    if (!evento) {
      setVerPasos((v) => !v)
      return
    }
    await evento.prompt()
    const { outcome } = await evento.userChoice
    if (outcome === 'accepted') {
      guardarMarca(true)
      setInstalada(true)
      setEvento(null)
    }
  }

  return (
    <span className={`instalar-app ${className}`}>
      <button type="button" className="instalar-btn" onClick={instalar} title="Instalar Krunch como app en este equipo">
        <IconInstalar size={17} />
        <span className="instalar-txt">Instalar app</span>
      </button>
      {verPasos && (
        <span className="instalar-ios" role="note">
          {esIos() ? (
            <>En Safari: toca <b>Compartir</b> y luego <b>«Añadir a pantalla de inicio»</b>.</>
          ) : (
            <>En el menú del navegador (⋮) elige <b>«Instalar app»</b> o <b>«Añadir a pantalla de inicio»</b>.</>
          )}
        </span>
      )}
    </span>
  )
}
