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
