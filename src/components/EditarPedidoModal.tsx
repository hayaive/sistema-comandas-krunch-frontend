import { useState } from 'react'
import { editarPedido, type EditLinea } from '../data/actions'
import type { DB, Pedido, Usuario } from '../data/types'
import { fmtUsd } from '../lib/format'

/* Edición de una comanda en cocina o por cobrar. Las líneas existentes
   conservan nombre y precio copiados (§9); los platos nuevos copian los de hoy. */
export function EditarPedidoModal({
  db,
  pedido,
  usuario,
  onClose,
  onGuardado,
}: {
  db: DB
  pedido: Pedido
  usuario: Usuario
  onClose: () => void
  onGuardado: (p: Pedido) => void
}) {
  const [lineas, setLineas] = useState<EditLinea[]>(
    pedido.items.map((i) => ({ itemId: i.id, platoId: i.platoId, cantidad: i.cantidad, nota: i.nota })),
  )
  const [referencia, setReferencia] = useState(pedido.referencia)
  const [notaGeneral, setNotaGeneral] = useState(pedido.notaGeneral)

  // Nombre y precio de cada línea: el copiado si ya existía, el actual si es nueva.
  const datos = (l: EditLinea) => {
    const previo = pedido.items.find((i) => i.id === l.itemId)
    const plato = db.platos.find((p) => p.id === l.platoId)
    return { nombre: previo?.nombrePlato ?? plato?.nombre ?? '—', precio: previo?.precioUsd ?? plato?.precioUsd ?? 0 }
  }
  const total = lineas.reduce((s, l) => s + datos(l).precio * l.cantidad, 0)
  const cambiar = (i: number, parche: Partial<EditLinea>) =>
    setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, ...parche } : l)))
  const agregar = (platoId: string) =>
    setLineas((ls) => {
      const i = ls.findIndex((l) => !l.itemId && l.platoId === platoId)
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, cantidad: l.cantidad + 1 } : l))
      return [...ls, { platoId, cantidad: 1, nota: '' }]
    })
  const disponibles = db.platos.filter((p) => p.disponible).sort((a, b) => a.orden - b.orden)
  const campo = { width: '100%', background: '#fffaf2', border: '1.5px solid var(--line)', borderRadius: 12, padding: '9px 12px', font: 'inherit', fontSize: '.9rem' }

  return (
    <div className="veil on" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cardbox" style={{ width: 'min(520px,100%)', maxHeight: '92vh', overflowY: 'auto' }}>
        <h3>Editar el pedido #{pedido.numeroDia}</h3>

        {lineas.map((l, i) => {
          const d = datos(l)
          return (
            <div key={l.itemId ?? `n${i}`} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between' }}>
                <b style={{ fontSize: '.92rem' }}>
                  {d.nombre} <span className="chip">{fmtUsd(d.precio)}</span>
                </b>
                <span className="qty">
                  <button aria-label={`Menos ${d.nombre}`} onClick={() => cambiar(i, { cantidad: Math.max(1, l.cantidad - 1) })}>
                    −
                  </button>
                  <b>{l.cantidad}</b>
                  <button aria-label={`Más ${d.nombre}`} onClick={() => cambiar(i, { cantidad: l.cantidad + 1 })}>
                    +
                  </button>
                </span>
                <button
                  className="uperm-btn"
                  aria-label={`Quitar ${d.nombre}`}
                  onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))}
                >
                  Quitar
                </button>
              </div>
              <input
                style={{ ...campo, marginTop: 6 }}
                placeholder="Nota del plato (ej.: sin cebolla)"
                value={l.nota}
                onChange={(e) => cambiar(i, { nota: e.target.value })}
              />
            </div>
          )
        })}
        {lineas.length === 0 && (
          <p className="cfg-note">Sin platos. Agrega alguno, o cancela y usa Anular para anular el pedido.</p>
        )}

        <select
          style={{ ...campo, marginTop: 6 }}
          value=""
          onChange={(e) => e.target.value && agregar(e.target.value)}
          aria-label="Agregar plato"
        >
          <option value="">+ Agregar plato…</option>
          {disponibles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre} · {fmtUsd(p.precioUsd)}
            </option>
          ))}
        </select>

        <input
          style={{ ...campo, marginTop: 10 }}
          placeholder="Referencia (ej.: Mesa 2 · Ana)"
          value={referencia}
          onChange={(e) => setReferencia(e.target.value)}
        />
        <input
          style={{ ...campo, marginTop: 8 }}
          placeholder="Nota general"
          value={notaGeneral}
          onChange={(e) => setNotaGeneral(e.target.value)}
        />

        <p style={{ fontWeight: 800, margin: '12px 0 0', display: 'flex', justifyContent: 'space-between' }}>
          <span>Total</span>
          <span>{fmtUsd(total)}</span>
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button
            className="cobrar"
            style={{ padding: '11px 18px' }}
            disabled={lineas.length === 0}
            onClick={() => {
              const nuevo = editarPedido(db, pedido.id, lineas, referencia, notaGeneral, usuario)
              if (nuevo) onGuardado(nuevo)
              onClose()
            }}
          >
            Guardar cambios
          </button>
          <button className="uperm-btn" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
