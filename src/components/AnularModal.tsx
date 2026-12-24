import { useState } from 'react'
import { anularPedido } from '../data/actions'
import type { Pedido, Usuario } from '../data/types'
import { useAccion } from './Toast'

/* Anulación con motivo obligatorio (§15.2). La usan Admin → Resumen y Caja. */
export function AnularModal({
  pedido,
  usuario,
  onClose,
}: {
  pedido: Pedido
  usuario: Usuario
  onClose: () => void
}) {
  const { ocupado, run } = useAccion()
  const [motivo, setMotivo] = useState('')
  return (
    <div className="veil on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cardbox" style={{ width: 'min(420px,100%)' }}>
        <h3>Eliminar el pedido #{pedido.numeroDia}</h3>
        <p className="cfg-note" style={{ marginTop: 0 }}>
          Quedará registrado: eliminado por {usuario.nombre}, con el motivo. No sumará en el cierre.
        </p>
        <input
          className="who"
          style={{ width: '100%', background: '#fffaf2', border: '1.5px solid var(--line)', borderRadius: 12, padding: '10px 12px' }}
          placeholder="Motivo (ej.: el cliente se fue)"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          autoFocus
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button
            className="cobrar"
            style={{ background: '#c22f1d', padding: '11px 18px' }}
            disabled={!motivo.trim() || ocupado}
            onClick={async () => {
              const ok = await run(async () => {
                await anularPedido(pedido.id, motivo)
                return true
              }, `Pedido #${pedido.numeroDia} eliminado y registrado`)
              if (ok) onClose()
            }}
          >
            {ocupado ? 'Eliminando…' : 'Sí, eliminar'}
          </button>
          <button className="uperm-btn" onClick={onClose}>
            Volver
          </button>
        </div>
      </div>
    </div>
  )
}
