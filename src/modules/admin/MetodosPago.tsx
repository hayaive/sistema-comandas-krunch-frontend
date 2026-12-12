import { useState } from 'react'
import { useDb } from '../../data/store'
import { borrarMetodo, guardarMetodo } from '../../data/actions'
import { useAccion } from '../../components/Toast'

/* ADMIN · Métodos de pago (§15.5): pestaña PROPIA (corrección de Elis el 2026-12-09) —
   el catálogo configurable que Caja puede cobrar. Activo = se ofrece al cobrar.
   Dos paneles: el catálogo (con scroll propio) y el alta de un método nuevo. */
export function MetodosPago() {
  const db = useDb()
  const { ocupado, run } = useAccion()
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
                <input
                  className="cat-name"
                  defaultValue={m.nombre}
                  key={`${m.id}-${m.nombre}`}
                  aria-label={`Nombre de ${m.nombre}`}
                  onBlur={(e) => {
                    const v = e.target.value.trim()
                    if (v && v !== m.nombre)
                      void run(() => guardarMetodo(m.id, { nombre: v }), 'Método renombrado')
                  }}
                />
                <span>{m.moneda === 'bs' ? 'Se cobra en bolívares' : 'Se cobra en dólares'}</span>
              </div>
              <button
                type="button"
                className="uperm-btn peligro"
                disabled={ocupado}
                onClick={() => {
                  if (window.confirm(`¿Eliminar el método «${m.nombre}»?`))
                    void run(() => borrarMetodo(m.id), `Método «${m.nombre}» eliminado`)
                }}
              >
                Eliminar
              </button>
              <label className="sw">
                <input
                  type="checkbox"
                  checked={m.activo}
                  aria-label={`${m.nombre} activo`}
                  disabled={ocupado}
                  onChange={(e) => {
                    const activo = e.target.checked
                    void run(() => guardarMetodo(m.id, { activo }), activo ? `${m.nombre} activo` : `${m.nombre} desactivado`)
                  }}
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
          onSubmit={async (e) => {
            e.preventDefault()
            if (!nuevoMetodo.trim()) return
            const orden = Math.max(0, ...db.metodos.map((m) => m.orden)) + 1
            const ok = await run(async () => {
              // La clave la deriva la API del nombre («Pago móvil» → «pago_movil»).
              await guardarMetodo(null, { nombre: nuevoMetodo.trim(), moneda: nuevoMetodoMoneda, orden })
              return true
            }, 'Método de pago agregado')
            if (ok) setNuevoMetodo('')
          }}
        >
          <input placeholder="Nuevo método (ej.: Zelle)" value={nuevoMetodo} onChange={(e) => setNuevoMetodo(e.target.value)} />
          <select value={nuevoMetodoMoneda} onChange={(e) => setNuevoMetodoMoneda(e.target.value as 'usd' | 'bs')}>
            <option value="bs">En bolívares</option>
            <option value="usd">En dólares</option>
          </select>
          <button type="submit" disabled={ocupado}>Agregar</button>
        </form>
        <p className="cfg-note">Catálogo configurable (§15.5): lo que esté activo es lo que Caja puede cobrar. El nombre se edita tocándolo; un método que ya tiene cobros no se elimina, se desactiva.</p>
      </div>
    </div>
  )
}
