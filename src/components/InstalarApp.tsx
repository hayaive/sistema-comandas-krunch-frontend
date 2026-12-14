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

export function InstalarApp({ className = '' }: { className?: string }) {
  const [evento, setEvento] = useState<EventoInstalar | null>(null)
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
    window.addEventListener('beforeinstallprompt', alPoder)
    window.addEventListener('appinstalled', alInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', alPoder)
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
