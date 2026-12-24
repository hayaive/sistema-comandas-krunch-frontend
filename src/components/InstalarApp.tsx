import { useEffect, useRef, useState } from 'react'
import { IconInstalar } from './icons'

/* Botón «Instalar app» (PWA instalable, §15.6): visible solo cuando se
   confirma que la app NO está instalada en este equipo. Elis
   2026-12-24: en v2.26.1 el botón seguía saliendo en Chrome de
   escritorio con la app instalada («Abrir en aplicación» en la barra).
   Causa: en escritorio, getInstalledRelatedApps() solo reporta la PWA
   instalada (Chrome/Edge 140+, mismo scope) si la entrada
   related_applications trae el `id` ABSOLUTO de la app; sin `id`
   resolvía vacío. El manifiesto ahora declara id absoluto
   https://krunch.hayai.com.ve/ (el mismo que ya tenía la instalación,
   derivado de start_url) en `id` y en related_applications.

   Detección por estados, sin pedir borrar datos:
   - 'verificando': al montar no se muestra nada hasta resolver.
   - 'instalada': modo app (standalone/iOS), marca guardada en el
     equipo, appinstalled, o getInstalledRelatedApps() la reporta.
   - 'no-instalada': beforeinstallprompt (señal definitiva), o
     getInstalledRelatedApps() resolvió vacío tras los rechequeos.
   Rechequeos: al montar, a los 1.5 s, al volver el foco/visibilidad,
   en pageshow y cuando otra ventana (la app instalada comparte
   almacenamiento) guarda la marca (evento storage). Si el navegador
   vuelve a ofrecer instalar, la marca se borra: fue desinstalada. */

type EventoInstalar = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type Estado = 'verificando' | 'instalada' | 'no-instalada'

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

const estadoInicial = (): Estado => {
  if (enModoApp() || marcaGuardada()) return 'instalada'
  if (eventoGuardado) return 'no-instalada'
  // iOS no tiene getInstalledRelatedApps ni beforeinstallprompt: el
  // botón lleva los pasos de Safari y solo la marca lo oculta.
  if (esIos()) return 'no-instalada'
  return 'verificando'
}

export function InstalarApp({ className = '' }: { className?: string }) {
  const [evento, setEvento] = useState<EventoInstalar | null>(eventoGuardado)
  const [estado, setEstado] = useState<Estado>(estadoInicial)
  const [verPasos, setVerPasos] = useState(false)
  const estadoRef = useRef(estado)
  estadoRef.current = estado

  useEffect(() => {
    let vivo = true
    const marcarInstalada = () => {
      guardarMarca(true)
      if (vivo) {
        setEstado('instalada')
        setEvento(null)
      }
    }
    const alPoder = (e: Event) => {
      e.preventDefault()
      if (!vivo) return
      setEstado('no-instalada')
      setEvento(e as EventoInstalar)
    }
    oyentes.add(alPoder)
    window.addEventListener('appinstalled', marcarInstalada)

    /* Consulta al navegador. La ausencia solo se confirma en el
       rechequeo de 1.5 s (el primer vacío puede ser el manifiesto
       aún sin procesar tras un despliegue); un vacío tardío nunca
       resucita el botón si ya se confirmó instalada. */
    const consultar = async (confirmarAusencia: boolean) => {
      if (enModoApp() || marcaGuardada()) {
        marcarInstalada()
        return
      }
      const nav = navigator as {
        getInstalledRelatedApps?: () => Promise<Array<{ platform?: string }>>
      }
      if (!nav.getInstalledRelatedApps) {
        if (confirmarAusencia && vivo && estadoRef.current === 'verificando') {
          setEstado('no-instalada')
        }
        return
      }
      try {
        const apps = await nav.getInstalledRelatedApps()
        if (!vivo) return
        if (apps.length > 0) marcarInstalada()
        else if (confirmarAusencia && estadoRef.current === 'verificando') {
          setEstado('no-instalada')
        }
      } catch {
        if (confirmarAusencia && vivo && estadoRef.current === 'verificando') {
          setEstado('no-instalada')
        }
      }
    }

    void consultar(false)
    const rechequeo = window.setTimeout(() => void consultar(true), 1500)
    // Red de seguridad: si la consulta se cuelga, el botón no queda
    // perdido para quien sí necesita instalar.
    const limite = window.setTimeout(() => {
      if (vivo && estadoRef.current === 'verificando') setEstado('no-instalada')
    }, 4000)

    const alVolver = () => {
      if (document.visibilityState === 'visible') void consultar(false)
    }
    const alStorage = (e: StorageEvent) => {
      if (e.key === CLAVE_INSTALADA && e.newValue === '1') marcarInstalada()
    }
    window.addEventListener('focus', alVolver)
    window.addEventListener('pageshow', alVolver)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('storage', alStorage)
    return () => {
      vivo = false
      window.clearTimeout(rechequeo)
      window.clearTimeout(limite)
      oyentes.delete(alPoder)
      window.removeEventListener('appinstalled', marcarInstalada)
      window.removeEventListener('focus', alVolver)
      window.removeEventListener('pageshow', alVolver)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('storage', alStorage)
    }
  }, [])

  if (estado !== 'no-instalada') return null

  const instalar = async () => {
    if (!evento) {
      setVerPasos((v) => !v)
      return
    }
    await evento.prompt()
    const { outcome } = await evento.userChoice
    if (outcome === 'accepted') {
      guardarMarca(true)
      setEstado('instalada')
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
