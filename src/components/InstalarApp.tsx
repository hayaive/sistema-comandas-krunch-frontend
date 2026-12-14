import { useEffect, useState } from 'react'
import { IconInstalar } from './icons'

/* Botón «Instalar app» (PWA instalable, §15.6): SIEMPRE visible mientras
   la app no esté instalada (Elis 2026-12-14: antes dependía de que el
   navegador disparara beforeinstallprompt y aparecía a veces sí, a veces
   no). Si el navegador ofrece el instalador, lo dispara; si no, muestra
   los pasos manuales según la plataforma. */

type EventoInstalar = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const yaInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

const esIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/* Captura temprana: beforeinstallprompt puede dispararse antes de que
   React monte el botón; se guarda a nivel de módulo desde la carga. */
let eventoGuardado: EventoInstalar | null = null
const oyentes = new Set<(e: EventoInstalar) => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    eventoGuardado = e as EventoInstalar
    oyentes.forEach((fn) => fn(eventoGuardado!))
  })
}

export function InstalarApp({ className = '' }: { className?: string }) {
  const [evento, setEvento] = useState<EventoInstalar | null>(eventoGuardado)
  const [instalada, setInstalada] = useState(yaInstalada)
  const [verPasos, setVerPasos] = useState(false)

  useEffect(() => {
    const alPoder = (e: Event) => {
      e.preventDefault()
      setEvento(e as EventoInstalar)
    }
    const alInstalar = () => {
      setInstalada(true)
      setEvento(null)
    }
    oyentes.add(alPoder)
    window.addEventListener('appinstalled', alInstalar)
    // Si la app ya está instalada en este equipo, el botón sobra.
    const nav = navigator as { getInstalledRelatedApps?: () => Promise<unknown[]> }
    nav.getInstalledRelatedApps?.().then((apps) => {
      if (apps.length > 0) setInstalada(true)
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
    if (outcome === 'accepted') setEvento(null)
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
