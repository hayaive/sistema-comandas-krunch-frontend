import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useDb } from '../data/store'
import type { Pedido } from '../data/types'
import { CobroPrint, ComandaPrint } from './Tickets'

/* Impresión automática solo en caja (Elis 2026-12-24): el teléfono que
   factura NO está conectado a la impresora, así que al enviar una comanda
   o cobrar no debe dispararse el diálogo de impresión solo. Cada equipo
   decide con un ajuste guardado en el propio equipo (localStorage,
   discreto al pie de Admin, sin botón en la cabecera),
   apagado por defecto: solo el equipo de caja, donde está la tickera, lo
   enciende una vez. Ese equipo imprime solo, al verlas por el sondeo, las
   comandas nuevas/editadas y los recibos cobrados desde cualquier equipo
   (teléfono incluido).
   La impresión MANUAL es otra cosa (aclaración de Elis 2026-12-24): los
   botones «Imprimir» siempre funcionan en cualquier equipo; quien está en
   caja puede imprimir la comanda sin problema aunque su equipo no sea el
   marcado como impresora automática. */

const CLAVE = 'krunch-impresora-en-este-equipo'

interface PrintApi {
  /** Automática (enviar/cobrar/editar): solo en el equipo de caja marcado. */
  print: (contenido: ReactNode) => void
  /** Manual (botón «Imprimir»): siempre, en cualquier equipo. */
  printManual: (contenido: ReactNode) => void
  imprimeAqui: boolean
  setImprimeAqui: (v: boolean) => void
}

const PrintCtx = createContext<PrintApi>({ print: () => {}, printManual: () => {}, imprimeAqui: false, setImprimeAqui: () => {} })
export const usePrint = () => useContext(PrintCtx)

const leerFlag = () => {
  try {
    return localStorage.getItem(CLAVE) === '1'
  } catch {
    return false
  }
}

export function PrintProvider({ children }: { children: ReactNode }) {
  const db = useDb()
  const [imprimeAqui, setImprimeAquiState] = useState<boolean>(leerFlag)
  const [cola, setCola] = useState<ReactNode[]>([])
  const job = cola[0] ?? null

  const encolar = useCallback((contenido: ReactNode) => setCola((c) => [...c, contenido]), [])

  const print = useCallback(
    (contenido: ReactNode) => {
      if (!imprimeAqui) return
      encolar(contenido)
    },
    [imprimeAqui, encolar],
  )

  const printManual = useCallback((contenido: ReactNode) => encolar(contenido), [encolar])

  const setImprimeAqui = useCallback((v: boolean) => {
    try {
      localStorage.setItem(CLAVE, v ? '1' : '0')
    } catch {
      /* sin almacenamiento: vale por esta sesión */
    }
    setImprimeAquiState(v)
  }, [])

  /* --- La caja imprime sola lo que entra de otros equipos --- */
  const vistos = useRef<{ comandas: Set<string>; recibos: Set<string>; fotos: Map<string, Pedido> } | null>(null)
  useEffect(() => {
    if (!db.listo) return
    const comandasAhora = db.pedidos.filter((p) => p.estado === 'cocina')
    const claveComanda = (p: Pedido) => `${p.id}:${p.editadoEl ?? p.creadoEl}`
    if (!vistos.current) {
      // Al abrir, lo que ya existe no se imprime: solo lo nuevo desde ahora.
      vistos.current = {
        comandas: new Set(comandasAhora.map(claveComanda)),
        recibos: new Set(db.pagos.map((p) => p.pedidoId)),
        fotos: new Map(db.pedidos.map((p) => [p.id, p])),
      }
      return
    }
    const v = vistos.current
    for (const p of db.pedidos) v.fotos.set(p.id, p)
    if (!imprimeAqui) {
      // Apagado (teléfono): se marca visto para no imprimir un aluvión si
      // alguien enciende el interruptor después.
      for (const p of comandasAhora) v.comandas.add(claveComanda(p))
      for (const pago of db.pagos) v.recibos.add(pago.pedidoId)
      return
    }
    for (const p of comandasAhora) {
      const k = claveComanda(p)
      if (!v.comandas.has(k)) {
        v.comandas.add(k)
        encolar(<ComandaPrint pedido={p} negocio={db.config.nombreNegocio} datos={db.config.datosTicket} />)
      }
    }
    const pagosPorPedido = new Map<string, typeof db.pagos>()
    for (const pago of db.pagos) {
      const arr = pagosPorPedido.get(pago.pedidoId) ?? []
      arr.push(pago)
      pagosPorPedido.set(pago.pedidoId, arr)
    }
    for (const [pedidoId, pagos] of pagosPorPedido) {
      if (v.recibos.has(pedidoId)) continue
      v.recibos.add(pedidoId)
      const pedido = v.fotos.get(pedidoId)
      if (!pedido) continue
      const montoBs = pagos.reduce((s, p) => s + (p.montoBs ?? 0), 0)
      encolar(
        <CobroPrint
          pedido={pedido}
          negocio={db.config.nombreNegocio}
          datos={db.config.datosTicket}
          metodoNombre={[...new Set(pagos.map((p) => p.metodoNombre))].join(' + ')}
          montoBs={montoBs > 0 ? montoBs : null}
          tasaBcv={pagos[0].tasaBcv}
          vueltoUsd={pagos.reduce((s, p) => s + (p.vueltoUsd ?? 0), 0) || null}
          vueltoBs={pagos.reduce((s, p) => s + (p.vueltoBs ?? 0), 0) || null}
          cobradoEl={pagos[0].creadoEl}
        />,
      )
    }
  }, [db.listo, db.pedidos, db.pagos, db.config.nombreNegocio, db.config.datosTicket, imprimeAqui, encolar])

  useEffect(() => {
    if (!job) return
    const t = setTimeout(() => {
      try {
        window.print()
      } catch {
        /* sin impresora: el registro ya quedó guardado */
      }
    }, 80)
    const clear = () => setCola((c) => c.slice(1))
    window.addEventListener('afterprint', clear)
    const fallback = setTimeout(clear, 4000)
    return () => {
      clearTimeout(t)
      clearTimeout(fallback)
      window.removeEventListener('afterprint', clear)
    }
  }, [job])

  return (
    <PrintCtx.Provider value={{ print, printManual, imprimeAqui, setImprimeAqui }}>
      {children}
      {job &&
        createPortal(
          <div id="print-root">
            <style>{`@page { size: ${db.config.ticketAnchoMm}mm auto; margin: 0; }`}</style>
            <div
              className={`print-ticket ancho-${db.config.ticketAnchoMm}`}
              style={{ width: db.config.ticketAnchoMm === 80 ? '72mm' : '48mm' }}
            >
              {job}
            </div>
          </div>,
          document.body,
        )}
    </PrintCtx.Provider>
  )
}

/** Ajuste discreto (Admin, al pie): Elis pidió quitar el botón de la
 * cabecera (2026-12-24). El ajuste vive aquí, apagado por defecto; solo
 * se enciende una vez en el equipo de caja con la tickera. Imprimir a
 * mano siempre se puede en cualquier equipo. */
export function AjusteImpresora() {
  const { imprimeAqui, setImprimeAqui } = usePrint()
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
        marginTop: 18, padding: '12px 16px', borderRadius: 14,
        border: '1px solid #f0dfc8', background: '#fffaf2', fontSize: '.86rem',
      }}
    >
      <div style={{ flex: '1 1 260px' }}>
        <b>Impresión automática en este equipo</b>
        <div style={{ color: '#8a6d4f', marginTop: 2 }}>
          {imprimeAqui
            ? 'Encendida: este equipo es la caja e imprime solo comandas y recibos.'
            : 'Apagada: este equipo no imprime solo (la automática sale en caja). Enciéndela solo en el equipo con la impresora. Imprimir a mano siempre se puede.'}
        </div>
      </div>
      <button
        type="button"
        className={`impresora-btn${imprimeAqui ? ' on' : ''}`}
        aria-pressed={imprimeAqui}
        onClick={() => setImprimeAqui(!imprimeAqui)}
      >
        <span className="imp-dot" />
        {imprimeAqui ? 'Impresora aquí' : 'Impresora en caja'}
      </button>
    </div>
  )
}
