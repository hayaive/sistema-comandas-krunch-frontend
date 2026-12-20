import { useState } from 'react'
import { useDb } from '../data/store'
import { guardarTasa, sincronizarTasa } from '../data/actions'
import { ApiError } from '../lib/api'
import { fmtBs, hora, parseDecimal } from '../lib/format'
import type { TasaHistorial } from '../data/types'
import { useAccion } from './Toast'

/* Cambio rápido de la tasa BCV desde el chip del encabezado (permiso `tasa`).
   La tasa también se sincroniza sola con el BCV en el servidor. */

/** Quién fijó la tasa, para el historial: «BCV automático», el nombre del usuario o «Valor inicial». */
export const autorTasa = (t: Pick<TasaHistorial, 'origen' | 'cambiadoPor'>): string =>
  t.origen === 'bcv' ? 'BCV automático' : t.origen === 'semilla' ? 'Valor inicial' : (t.cambiadoPor ?? 'Manual')

/** «BCV automático · 12:00» o «Manual · nombre · hora». */
export const origenTasa = (t: TasaHistorial): string =>
  `${t.origen === 'manual' ? `Manual · ${t.cambiadoPor ?? '—'}` : autorTasa(t)} · ${hora(t.creadoEl)}`

/** Guarda contra el dedazo (auditoría 2026-12-20): un salto mayor al 10 %
    frente a la vigente exige confirmar, porque contamina todos los
    equivalentes en Bs. La tasa BCV real no se mueve así de un día a otro. */
export function confirmarSaltoTasa(vigente: number, nueva: number): boolean {
  if (!(vigente > 0) || !(nueva > 0)) return true
  const cambio = (nueva - vigente) / vigente
  if (Math.abs(cambio) <= 0.1) return true
  const pct = `${cambio > 0 ? '+' : ''}${(cambio * 100).toFixed(1).replace('.', ',')} %`
  return window.confirm(
    `La tasa pasaría de ${fmtBs(vigente)} a ${fmtBs(nueva)} por $1 (${pct}).\n` +
      'Es un salto grande: revisa que no sea un dedazo antes de guardar.',
  )
}

// Se oculta el botón si la API todavía no tiene el endpoint de sincronizar.
let sincronizarDisponible = true

export function TasaModal({ onClose }: { onClose: () => void }) {
  const db = useDb()
  const { ocupado, run } = useAccion()
  const [valor, setValor] = useState(String(db.config.tasaBcv))
  const [error, setError] = useState('')
  const [puedeSincronizar, setPuedeSincronizar] = useState(sincronizarDisponible)

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    const nueva = parseDecimal(valor)
    if (!Number.isFinite(nueva) || nueva <= 0) {
      setError('Escribe una tasa mayor que 0 (ej.: 124,50)')
      return
    }
    if (!confirmarSaltoTasa(db.config.tasaBcv, nueva)) return
    setError('')
    const cambiada = await run(
      () => guardarTasa(nueva),
      (c) => (c ? `Tasa BCV actualizada a ${fmtBs(nueva)}` : 'Esa ya es la tasa vigente'),
    )
    if (cambiada !== undefined) onClose()
  }

  const sincronizar = () =>
    run(
      async () => {
        try {
          return await sincronizarTasa()
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) {
            sincronizarDisponible = false
            setPuedeSincronizar(false)
            throw new Error('La sincronización con el BCV aún no está disponible en el servidor')
          }
          throw e
        }
      },
      (cambiada) => (cambiada ? 'Tasa actualizada desde el BCV' : 'La tasa ya estaba al día con el BCV'),
    )

  return (
    <div className="veil on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="cardbox" style={{ width: 'min(380px,100%)' }} onSubmit={guardar}>
        <h3>Tasa BCV</h3>
        <p className="cfg-note" style={{ marginTop: 0 }}>
          Vigente: <b>{fmtBs(db.config.tasaBcv)}</b>
          {db.tasaVigente && <> · {origenTasa(db.tasaVigente)}</>}
        </p>
        <label className="rate-edit" style={{ marginTop: 10 }}>
          Nueva tasa (Bs por $1)
          <input
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? 'tasa-error' : undefined}
            autoFocus
          />
        </label>
        {error && (
          <p id="tasa-error" className="login-error" role="alert">
            {error}
          </p>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button type="submit" className="cobrar" style={{ padding: '11px 18px' }} disabled={ocupado}>
            {ocupado ? 'Guardando…' : 'Guardar tasa'}
          </button>
          {puedeSincronizar && (
            <button type="button" className="uperm-btn" onClick={() => void sincronizar()} disabled={ocupado}>
              Actualizar desde BCV
            </button>
          )}
          <button type="button" className="uperm-btn" onClick={onClose}>
            Cancelar
          </button>
        </div>
        <p className="cfg-note">Cada cambio queda en el histórico, y cada cobro guarda la tasa con la que se hizo.</p>
      </form>
    </div>
  )
}
