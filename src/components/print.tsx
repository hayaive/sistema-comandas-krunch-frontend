import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useDb } from '../data/store'
import type { Pedido } from '../data/types'
import { CobroPrint, ComandaPrint } from './Tickets'

/* Impresión automática solo en caja (Elis 2026-12-24): el teléfono que
   factura NO está conectado a la impresora, así que al enviar una comanda
   o cobrar no debe dispararse el diálogo de impresión solo. Cada equipo
   No hay ajuste visible en ningún lado (Elis 2026-12-25: fuera la
   tarjeta de Admin también): la automática queda apagada por defecto y
   solo un equipo de caja ya marcado en localStorage la conserva. Ese equipo imprime solo, al verlas por el sondeo, las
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
}

const PrintCtx = createContext<PrintApi>({ print: () => {}, printManual: () => {} })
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
  const [imprimeAqui] = useState<boolean>(leerFlag)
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
      // el equipo quedara marcado después.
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
    <PrintCtx.Provider value={{ print, printManual }}>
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
