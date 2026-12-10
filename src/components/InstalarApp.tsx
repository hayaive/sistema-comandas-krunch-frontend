import { useEffect, useState } from 'react'
import { IconInstalar } from './icons'

/* Botón «Instalar app» (PWA instalable, §15.6): en Chromium (Android y
   escritorio) captura beforeinstallprompt y lo dispara al tocar; en iOS
   Safari ese evento no existe, así que muestra los pasos de «Añadir a
   pantalla de inicio». No aparece si la app ya está instalada
   (display-mode standalone) ni donde el navegador no ofrece instalar. */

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
  const [verPasosIos, setVerPasosIos] = useState(false)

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
  if (!evento && !esIos()) return null

  const instalar = async () => {
    if (!evento) {
      setVerPasosIos((v) => !v)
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
      {verPasosIos && (
        <span className="instalar-ios" role="note">
          En Safari: toca <b>Compartir</b> y luego <b>«Añadir a pantalla de inicio»</b>.
        </span>
      )}
    </span>
  )
}
