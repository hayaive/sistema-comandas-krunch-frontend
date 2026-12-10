import { useState } from 'react'
import { anularPedido } from '../data/actions'
import type { Pedido, Usuario } from '../data/types'
import { useToast } from './Toast'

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
  const toast = useToast()
  const [motivo, setMotivo] = useState('')
  return (
    <div className="veil on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cardbox" style={{ width: 'min(420px,100%)' }}>
        <h3>Anular el pedido #{pedido.numeroDia}</h3>
        <p className="cfg-note" style={{ marginTop: 0 }}>
          Quedará registrado: anulado por {usuario.nombre}, con el motivo. No sumará en el cierre.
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
            disabled={!motivo.trim()}
            onClick={() => {
              anularPedido(pedido.id, motivo, usuario)
              toast(`Pedido #${pedido.numeroDia} anulado y registrado`)
              onClose()
            }}
          >
            Sí, anular
          </button>
          <button className="uperm-btn" onClick={onClose}>
            Volver
          </button>
        </div>
      </div>
    </div>
  )
}
