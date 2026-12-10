import { useState } from 'react'
import { useDb } from '../../data/store'
import { update } from '../../data/repo'
import { uid } from '../../lib/format'
import { useToast } from '../../components/Toast'

/* ADMIN · Métodos de pago (§15.5): pestaña PROPIA (corrección de Elis el 2026-12-09) —
   el catálogo configurable que Caja puede cobrar. Activo = se ofrece al cobrar.
   Dos paneles: el catálogo (con scroll propio) y el alta de un método nuevo. */
export function MetodosPago() {
  const db = useDb()
  const toast = useToast()
  const [nuevoMetodo, setNuevoMetodo] = useState('')
  const [nuevoMetodoMoneda, setNuevoMetodoMoneda] = useState<'usd' | 'bs'>('bs')

  return (
    <div className="split panel w-side">
      <div className="cardbox fill">
        <h3>Métodos de pago</h3>
        <div className="box-scroll">
          {db.metodos.map((m) => (
            <div className="mrow" key={m.id}>
              <div className="inf">
                <b>{m.nombre}</b>
                <span>{m.moneda === 'bs' ? 'Se cobra en bolívares' : 'Se cobra en dólares'}</span>
              </div>
              <label className="sw">
                <input
                  type="checkbox"
                  checked={m.activo}
                  aria-label={`${m.nombre} activo`}
                  onChange={(e) => update((d) => {
                    const mm = d.metodos.find((x) => x.id === m.id)
                    if (mm) mm.activo = e.target.checked
                  })}
                />
                <i />
              </label>
            </div>
          ))}
        </div>
      </div>
      <div className="cardbox self-start">
        <h3>Agregar método</h3>
        <form
          className="newdish stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (!nuevoMetodo.trim()) return
            update((d) => {
              d.metodos.push({
                id: uid(),
                clave: nuevoMetodo.trim().toLowerCase().replace(/\s+/g, '_'),
                nombre: nuevoMetodo.trim(),
                moneda: nuevoMetodoMoneda,
                activo: true,
              })
            })
            setNuevoMetodo('')
            toast('Método de pago agregado')
          }}
        >
          <input placeholder="Nuevo método (ej.: Zelle)" value={nuevoMetodo} onChange={(e) => setNuevoMetodo(e.target.value)} />
          <select value={nuevoMetodoMoneda} onChange={(e) => setNuevoMetodoMoneda(e.target.value as 'usd' | 'bs')}>
            <option value="bs">En bolívares</option>
            <option value="usd">En dólares</option>
          </select>
          <button type="submit">Agregar</button>
        </form>
        <p className="cfg-note">Catálogo configurable (§15.5): lo que esté activo es lo que Caja puede cobrar.</p>
      </div>
    </div>
  )
}
