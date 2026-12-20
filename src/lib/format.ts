/* Formato de montos y horas (§7.3): $ con 2 decimales estilo demo
   ($0.00) y Bs en formato venezolano (Bs 1.234,56). */

export const fmtUsd = (n: number): string =>
  '$' + n.toFixed(2)

export const fmtBs = (n: number): string =>
  'Bs ' + n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Equivalente en Bs de un monto en $ con la tasa dada. */
export const aBs = (usd: number, tasa: number): number =>
  Math.round(usd * tasa * 100) / 100

export const fmtBsDe = (usd: number, tasa: number): string => fmtBs(aBs(usd, tasa))

export const hora = (iso: string): string =>
  new Date(iso).toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' })

export const fechaHora = (iso: string): string =>
  new Date(iso).toLocaleString('es-VE', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })

export const ahoraIso = (): string => new Date().toISOString()

export const uid = (): string =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36)

/** Moneda en que se fija el precio de un plato (Elis 2026-12-14). */
export type MonedaPrecio = 'usd' | 'bs'

/** Equivalente en $ de un monto en Bs: Bs 1.000 a tasa 939 = $1.06. */
export const aUsd = (bs: number, tasa: number): number =>
  tasa > 0 ? Math.round((bs / tasa) * 100) / 100 : 0

/** Precio en su moneda primero y equivalente después, con la tasa dada. */
export const fmtPrecio = (precio: number, moneda: MonedaPrecio): string =>
  moneda === 'bs' ? fmtBs(precio) : fmtUsd(precio)

export const fmtEquivalente = (precio: number, moneda: MonedaPrecio, tasa: number): string =>
  moneda === 'bs' ? fmtUsd(aUsd(precio, tasa)) : fmtBsDe(precio, tasa)

/** Equivalentes en $ y Bs de un precio según su moneda y la tasa vigente. */
export const equivalentes = (precio: number, moneda: MonedaPrecio, tasa: number) =>
  moneda === 'bs'
    ? { precioUsd: aUsd(precio, tasa), precioBs: precio }
    : { precioUsd: precio, precioBs: aBs(precio, tasa) }

/* ------------------- decimales libres (coma o punto) -------------------
   Elis escribe montos como le salga: «6.1», «6,1», «1.000,50», «1.234».
   Reglas (auditoría 2026-12-20: «1.234» se leía 1,23 y «1.000,50» daba NaN):
   - Con coma Y punto, el último separador es el decimal y el otro miles.
   - Solo coma: decimal («6,1» = 6.1), salvo varias comas de miles.
   - Solo punto: si agrupa de tres en tres («1.234», «12.345.678») es
     separador de miles; si no, decimal («6.1», «10.25», «0.500»). */
export function parseDecimal(v: string): number {
  let s = v.replace(/[\s ]/g, '')
  if (!s) return NaN
  const signo = s.startsWith('-') ? -1 : 1
  s = s.replace(/^[+-]/, '')
  if (!/^[\d.,]+$/.test(s)) return NaN
  const hayComa = s.includes(',')
  const hayPunto = s.includes('.')
  if (hayComa && hayPunto) {
    const decimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.'
    const miles = decimal === ',' ? '.' : ','
    s = s.split(miles).join('').replace(decimal, '.')
  } else if (hayComa) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  } else if (hayPunto && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN
  return signo * Number(s)
}

/** Monto escrito a mano, redondeado a centavos; 0 si no se entiende. */
export const parseMonto = (v: string): number => {
  const n = parseDecimal(v)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

/** Monto para precargar un campo editable (coma decimal, 2 decimales). */
export const fmtInput = (n: number): string => n.toFixed(2).replace('.', ',')

export const redondea = (n: number): number => Math.round(n * 100) / 100

/* ------------------------- neto de cobros -------------------------
   Lo recibido menos el vuelto devuelto: el vuelto NO es venta
   (auditoría 2026-12-20, hallazgos 1 y 3). Resumen y Cierre suman
   NETO, igual que el cierre que calcula la API. */
export interface PagoNeto {
  pedidoId: string
  metodoNombre: string
  montoUsd: number
  montoBs: number | null
  vueltoUsd: number | null
  vueltoBs: number | null
}

export interface DesgloseNeto {
  metodo: string
  cantidad: number
  montoUsd: number
  montoBs: number
}

export interface ResumenNeto {
  /** Vendido neto en $ (recibido − vuelto). */
  totalUsd: number
  /** Vuelto total devuelto en $. */
  vueltoUsd: number
  /** Pedidos únicos cobrados (un mixto cuenta una vez). */
  numPedidos: number
  numCobros: number
  ticketPromedio: number
  /** Por método, neto y nunca negativo. */
  desglose: DesgloseNeto[]
}

export function resumenNeto(pagos: PagoNeto[]): ResumenNeto {
  const map = new Map<string, { cantidad: number; usdCent: number; bsCent: number }>()
  let totalCent = 0
  let vueltoCent = 0
  const pedidos = new Set<string>()
  for (const p of pagos) {
    pedidos.add(p.pedidoId)
    const vuelto = Math.round((p.vueltoUsd ?? 0) * 100)
    const neto = Math.round(p.montoUsd * 100) - vuelto
    totalCent += neto
    vueltoCent += vuelto
    const e = map.get(p.metodoNombre) ?? { cantidad: 0, usdCent: 0, bsCent: 0 }
    e.cantidad += 1
    e.usdCent += neto
    e.bsCent += Math.round((p.montoBs ?? 0) * 100) - Math.round((p.vueltoBs ?? 0) * 100)
    map.set(p.metodoNombre, e)
  }
  const totalUsd = totalCent / 100
  return {
    totalUsd,
    vueltoUsd: vueltoCent / 100,
    numPedidos: pedidos.size,
    numCobros: pagos.length,
    ticketPromedio: pedidos.size ? redondea(totalUsd / pedidos.size) : 0,
    // Nunca negativo en pantalla: si el vuelto superó la última parte
    // (datos viejos), el método se muestra en 0, no en rojo.
    desglose: [...map.entries()]
      .map(([metodo, v]) => ({
        metodo,
        cantidad: v.cantidad,
        montoUsd: Math.max(0, v.usdCent) / 100,
        montoBs: Math.max(0, v.bsCent) / 100,
      }))
      .sort((a, b) => b.montoUsd - a.montoUsd),
  }
}
