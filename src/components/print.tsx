import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useDb } from '../data/store'

/* Impresión de tickets (§8): el contenido a imprimir se monta en un portal
   fuera de la app y @page toma el ancho de la tickera configurada (58/80).
   Si la impresora falla, el pedido igual queda registrado (§7.5): la
   impresión nunca bloquea el flujo. */

const PrintCtx = createContext<(contenido: ReactNode) => void>(() => {})

export const usePrint = () => useContext(PrintCtx)

export function PrintProvider({ children }: { children: ReactNode }) {
  const db = useDb()
  const [job, setJob] = useState<ReactNode>(null)

  const print = useCallback((contenido: ReactNode) => {
    setJob(contenido)
  }, [])

  useEffect(() => {
    if (!job) return
    const t = setTimeout(() => {
      try {
        window.print()
      } catch {
        /* sin impresora: el registro ya quedó guardado */
      }
    }, 80)
    const clear = () => setJob(null)
    window.addEventListener('afterprint', clear)
    const fallback = setTimeout(clear, 4000)
    return () => {
      clearTimeout(t)
      clearTimeout(fallback)
      window.removeEventListener('afterprint', clear)
    }
  }, [job])

  return (
    <PrintCtx.Provider value={print}>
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
