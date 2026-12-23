import { useEffect, useState } from 'react'
import { useDb } from '../../data/store'
import { guardarNegocio, guardarTasa } from '../../data/actions'
import type { Usuario } from '../../data/types'
import { fechaHora, fmtBs, parseDecimal } from '../../lib/format'
import { useAccion, useToast } from '../../components/Toast'
import { autorTasa, confirmarSaltoTasa, origenTasa } from '../../components/TasaModal'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Tasa BCV (§6.7), en sub-pestañas: Tasa vigente · Histórico ·
   Negocio y ticket. Pestaña PROPIA (corrección de Elis el 2026-12-09) —
   la tasa vigente, su cambio y el HISTÓRICO INMUTABLE viven aquí,
   no enterrados dentro del Resumen. */
export function TasaBcv({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const toast = useToast()
  const { ocupado, run } = useAccion()
  const [tasaInput, setTasaInput] = useState(String(db.config.tasaBcv))
  const [vista, setVista] = useState<'vigente' | 'historico' | 'negocio'>('vigente')

  // Si la tasa cambia en otro equipo (o la sincroniza el BCV), el campo
  // sigue a la vigente para no re-guardar un valor viejo sin darse cuenta.
  useEffect(() => {
    setTasaInput(String(db.config.tasaBcv))
  }, [db.config.tasaBcv])

  const guardarTasaClick = () => {
    const nueva = parseDecimal(tasaInput)
    if (!Number.isFinite(nueva) || nueva <= 0) {
      toast('Escribe una tasa mayor que 0')
      return
    }
    if (!confirmarSaltoTasa(db.config.tasaBcv, nueva)) return
    void run(
      () => guardarTasa(nueva),
      (c) => (c ? `Tasa BCV actualizada a ${fmtBs(nueva)} — quedó en el histórico` : 'Esa ya es la tasa vigente'),
    )
  }

  /** Guarda un dato del negocio al salir del campo (no en cada tecla). */
  const guardarCampo = (campo: 'nombreNegocio' | 'datosTicket', valor: string) => {
    if (valor === db.config[campo]) return
    void run(() => guardarNegocio({ [campo]: valor }), 'Configuración guardada')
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
            {db.tasaVigente && <span>{origenTasa(db.tasaVigente)}</span>}
            <span>Con esta tasa se calculan los precios en bolívares de todos los módulos y de la TV.</span>
          </div>
          <div className="cardbox">
            <h3>Cambiar la tasa</h3>
            <label className="rate-edit">
              Nueva tasa
              <span>
                Bs{' '}
                <input
                  inputMode="decimal"
                  value={tasaInput}
                  onChange={(e) => setTasaInput(e.target.value)}
                />{' '}
                por $1
              </span>
            </label>
            <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="cobrar" style={{ padding: '10px 18px' }} onClick={guardarTasaClick} disabled={ocupado}>
                {ocupado ? 'Guardando…' : 'Guardar tasa'}
              </button>
            </div>
            <p className="cfg-note">
              Cada cambio queda en el histórico, firmado con tu nombre, y cada cobro guarda la tasa con la que se
              hizo. El servidor además la sincroniza sola con el BCV.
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
                  <th>#</th>
                  <th>Fecha y hora</th>
                  <th className="r">Tasa anterior</th>
                  <th className="r">Tasa nueva</th>
                  <th>Quién la cambió</th>
                </tr>
              </thead>
              <tbody>
                {db.tasaHistorial.map((h) => (
                  <tr key={h.id}>
                    <td>#{h.numero}</td>
                    <td>{fechaHora(h.creadoEl)}</td>
                    <td className="r">
                      {h.tasaAnterior === null ? '—' : h.tasaAnterior.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="r">
                      <b>{h.tasaNueva.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</b>
                    </td>
                    <td>
                      {h.origen === 'manual' ? autorTasa(h) : <span className="chip">{autorTasa(h)}</span>}
                    </td>
                  </tr>
                ))}
                {db.tasaHistorial.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--mut)' }}>
                      Sin cambios registrados todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="cfg-note">
            Este historial no se edita ni se borra: es la pista de auditoría de la tasa (§6.7).
            {db.tasaHistorial.length >= 100 ? ' Se muestran los últimos 100 cambios.' : ''}
          </p>
        </div>
      )}

      {vista === 'negocio' && (
        <div className="cardbox">
          <h3>Configuración del negocio</h3>
          <div className="cfg-grid">
            <label>
              Nombre del negocio
              <input
                defaultValue={db.config.nombreNegocio}
                key={`n-${db.config.nombreNegocio}`}
                maxLength={80}
                onBlur={(e) => e.target.value.trim() && guardarCampo('nombreNegocio', e.target.value.trim())}
              />
            </label>
            <label>
              Datos que encabezan el ticket
              <input
                defaultValue={db.config.datosTicket}
                key={`d-${db.config.datosTicket}`}
                maxLength={500}
                onBlur={(e) => guardarCampo('datosTicket', e.target.value)}
              />
            </label>
            <label>
              Ancho de la tickera
              <select
                value={db.config.ticketAnchoMm}
                disabled={ocupado}
                onChange={(e) => {
                  const ticketAnchoMm = Number(e.target.value) as 58 | 80
                  void run(() => guardarNegocio({ ticketAnchoMm }), 'Ancho de la tickera guardado')
                }}
              >
                <option value={58}>58 mm</option>
                <option value={80}>80 mm</option>
              </select>
            </label>
          </div>
          <p className="cfg-note">El nombre y los datos salen en el encabezado de cada ticket impreso.</p>
          {db.config.ticketAnchoMm === 58 && (
            <p className="cfg-note">Tickera 58 mm: en Chrome elige esa impresora, papel 58 mm, márgenes «Ninguno» y escala 100 %.</p>
          )}
        </div>
      )}
    </>
  )
}
