import { useState } from 'react'
import { useDb } from '../../data/store'
import { update } from '../../data/repo'
import { guardarTasa } from '../../data/actions'
import type { Usuario } from '../../data/types'
import { fechaHora, fmtBs } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Tasa BCV (§6.7), en sub-pestañas: Tasa vigente · Histórico ·
   Negocio y ticket. Pestaña PROPIA (corrección de Elis el 2026-12-09) —
   la tasa vigente, su cambio y el HISTÓRICO INMUTABLE viven aquí,
   no enterrados dentro del Resumen. */
export function TasaBcv({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const toast = useToast()
  const [tasaInput, setTasaInput] = useState(String(db.config.tasaBcv))
  const [vista, setVista] = useState<'vigente' | 'historico' | 'negocio'>('vigente')

  const guardarTasaClick = () => {
    const nueva = parseFloat(tasaInput.replace(',', '.'))
    if (!nueva || nueva <= 0) {
      toast('Escribe una tasa válida')
      return
    }
    guardarTasa(nueva, usuario)
    toast(`Tasa BCV actualizada a ${fmtBs(nueva)} — quedó en el histórico`)
  }

  return (
    <>
      <SubTabs
        label="Secciones de la tasa"
        value={vista}
        onChange={setVista}
        tabs={[
          { id: 'vigente', nombre: 'Tasa vigente' },
          { id: 'historico', nombre: 'Histórico', badge: db.tasaHistorial.length },
          { id: 'negocio', nombre: 'Negocio y ticket' },
        ]}
      />

      {vista === 'vigente' && (
        <div className="split fit">
          <div className="kpi hl tasa-big">
            <small>Tasa vigente por $1</small>
            <b>{fmtBs(db.config.tasaBcv)}</b>
            <span>Con esta tasa se calculan los precios en bolívares de todos los módulos y de la TV.</span>
          </div>
          <div className="cardbox">
            <h3>Cambiar la tasa</h3>
            <label className="rate-edit">
              Nueva tasa
              <span>
                Bs{' '}
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={tasaInput}
                  onChange={(e) => setTasaInput(e.target.value)}
                />{' '}
                por $1
              </span>
            </label>
            <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="cobrar" style={{ padding: '10px 18px' }} onClick={guardarTasaClick}>
                Guardar tasa
              </button>
            </div>
            <p className="cfg-note">
              Cada cambio queda en el histórico, firmado con tu nombre, y cada cobro guarda la tasa con la que se
              hizo.
            </p>
          </div>
        </div>
      )}

      {vista === 'historico' && (
        <div className="cardbox fill panel">
          <h3>Historial de la tasa BCV</h3>
          <div className="box-scroll">
            <table>
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th className="r">Tasa anterior</th>
                  <th className="r">Tasa nueva</th>
                  <th>Quién la cambió</th>
                </tr>
              </thead>
              <tbody>
                {[...db.tasaHistorial].reverse().map((h) => (
                  <tr key={h.id}>
                    <td>{fechaHora(h.creadoEl)}</td>
                    <td className="r">{h.tasaAnterior.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</td>
                    <td className="r">
                      <b>{h.tasaNueva.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</b>
                    </td>
                    <td>{h.cambiadoPor}</td>
                  </tr>
                ))}
                {db.tasaHistorial.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--mut)' }}>
                      Sin cambios registrados todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="cfg-note">Este historial no se edita ni se borra: es la pista de auditoría de la tasa (§6.7).</p>
        </div>
      )}

      {vista === 'negocio' && (
        <div className="cardbox">
          <h3>Configuración del negocio</h3>
          <div className="cfg-grid">
            <label>
              Nombre del negocio
              <input
                value={db.config.nombreNegocio}
                onChange={(e) => update((d) => { d.config.nombreNegocio = e.target.value })}
              />
            </label>
            <label>
              Datos que encabezan el ticket
              <input
                value={db.config.datosTicket}
                onChange={(e) => update((d) => { d.config.datosTicket = e.target.value })}
              />
            </label>
            <label>
              Ancho de la tickera
              <select
                value={db.config.ticketAnchoMm}
                onChange={(e) =>
                  update((d) => { d.config.ticketAnchoMm = Number(e.target.value) as 58 | 80 })
                }
              >
                <option value={58}>58 mm</option>
                <option value={80}>80 mm</option>
              </select>
            </label>
          </div>
          <p className="cfg-note">El nombre y los datos salen en el encabezado de cada ticket impreso.</p>
        </div>
      )}
    </>
  )
}
