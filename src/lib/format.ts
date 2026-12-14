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
