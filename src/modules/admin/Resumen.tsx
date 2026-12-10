import { useMemo, useState } from 'react'
import { useDb } from '../../data/store'
import { anularPedido, tienePermiso } from '../../data/actions'
import type { Pedido, Usuario } from '../../data/types'
import { fmtBs, fmtUsd, hora } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Resumen (§6.6): SOLO cifras, en sub-pestañas — Ventas del día ·
   Cobros · Pedidos y anulaciones · Historial de cierres. La tasa BCV, la TV y los
   métodos de pago viven en sus propias pestañas (TasaBcv, PantallaTv,
   MetodosPago) desde la corrección de Elis del 2026-12-09. */
export function Resumen({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const toast = useToast()
  const puedeCifras = tienePermiso(usuario, 'cifras')
  const jornada = db.config.jornadaActual

  const [aAnular, setAAnular] = useState<Pedido | null>(null)
  const [motivo, setMotivo] = useState('')
  const [vista, setVista] = useState<'ventas' | 'cobros' | 'anulaciones' | 'cierres'>('ventas')

  const pagosHoy = db.pagos.filter((pg) => db.pedidos.find((p) => p.id === pg.pedidoId)?.jornada === jornada)
  const pedidosHoy = db.pedidos.filter((p) => p.jornada === jornada)
  const vendidoHoy = pagosHoy.reduce((s, p) => s + p.montoUsd, 0)
  const enCocina = pedidosHoy.filter((p) => p.estado === 'cocina').length
  const porCobrarUsd = pedidosHoy
    .filter((p) => p.estado === 'cobrar')
    .reduce((s, p) => s + p.totalUsd, 0)
  const desglose = useMemo(() => {
    const map = new Map<string, { montoUsd: number; cantidad: number }>()
    for (const pg of pagosHoy) {
      const e = map.get(pg.metodoNombre) ?? { montoUsd: 0, cantidad: 0 }
      e.montoUsd += pg.montoUsd
      e.cantidad += 1
      map.set(pg.metodoNombre, e)
    }
    return [...map.entries()].map(([metodo, v]) => ({ metodo, ...v }))
  }, [pagosHoy])
  const maxMetodo = Math.max(1, ...desglose.map((d) => d.montoUsd))

  return (
    <>
      {puedeCifras && (
        <>
          <SubTabs
            label="Secciones del resumen"
            value={vista}
            onChange={setVista}
            tabs={[
              { id: 'ventas', nombre: 'Ventas del día' },
              { id: 'cobros', nombre: 'Cobros', badge: pagosHoy.length },
              { id: 'anulaciones', nombre: 'Pedidos y anulaciones', badge: pedidosHoy.length },
              { id: 'cierres', nombre: 'Historial de cierres', badge: db.cierres.length },
            ]}
          />

          {vista === 'ventas' && (
            <div className="panel">
              <div className="kpis">
                <div className="kpi hl">
                  <small>Vendido hoy</small>
                  <b>{fmtUsd(vendidoHoy)}</b>
                  <span>{pagosHoy.length} cobro{pagosHoy.length === 1 ? '' : 's'}</span>
                </div>
                <div className="kpi">
                  <small>Ticket promedio</small>
                  <b>{fmtUsd(pagosHoy.length ? vendidoHoy / pagosHoy.length : 0)}</b>
                  <span>por pedido cobrado</span>
                </div>
                <div className="kpi">
                  <small>En cocina</small>
                  <b>{enCocina}</b>
                  <span>pedidos en preparación</span>
                </div>
                <div className="kpi">
                  <small>Por cobrar</small>
                  <b>{fmtUsd(porCobrarUsd)}</b>
                  <span>listos en caja</span>
                </div>
              </div>
              <div className="split fit">
                <div className="cardbox fill">
                  <h3>Ventas por método de pago</h3>
                  <div className="box-scroll">
                    {desglose.map((d) => (
                      <div className="bar-row" key={d.metodo}>
                        <span>
                          {d.metodo} ({d.cantidad})
                        </span>
                        <span className="bar">
                          <i style={{ width: `${(d.montoUsd / maxMetodo) * 100}%` }} />
                        </span>
                        <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtUsd(d.montoUsd)}</span>
                      </div>
                    ))}
                    {desglose.length === 0 && <p className="cfg-note">Todavía no hay cobros en esta jornada.</p>}
                  </div>
                </div>
                <div className="cardbox fill">
                  <h3>Pedidos de la jornada</h3>
                  <div className="rstats rstats-4">
                    <div className="rstat">
                      <b>{pedidosHoy.length}</b>
                      <span>Total</span>
                    </div>
                    <div className="rstat">
                      <b>{pedidosHoy.filter((p) => p.estado === 'pagado').length}</b>
                      <span>Pagados</span>
                    </div>
                    <div className="rstat">
                      <b>{pedidosHoy.filter((p) => p.estado === 'cobrar').length}</b>
                      <span>Por cobrar</span>
                    </div>
                    <div className="rstat">
                      <b>{pedidosHoy.filter((p) => p.estado === 'anulado').length}</b>
                      <span>Anulados</span>
                    </div>
                  </div>
                  <p className="cfg-note">Cifras del negocio: visibles solo aquí, con el permiso de cifras.</p>
                </div>
              </div>
            </div>
          )}

          {vista === 'cobros' && (
            <div className="cardbox fill panel">
              <h3>Registro de ventas de hoy</h3>
              <div className="box-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Hora</th>
                      <th>Pedido</th>
                      <th>Ítems</th>
                      <th>Método</th>
                      <th>Cobró</th>
                      <th className="r">$</th>
                      <th className="r">Bs (tasa del cobro)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagosHoy.map((pg) => {
                      const ped = db.pedidos.find((p) => p.id === pg.pedidoId)
                      return (
                        <tr key={pg.id}>
                          <td>{hora(pg.creadoEl)}</td>
                          <td>#{ped?.numeroDia ?? '—'}</td>
                          <td>{ped?.items.reduce((s, i) => s + i.cantidad, 0) ?? 0}</td>
                          <td>
                            <span className="chip">{pg.metodoNombre}</span>
                          </td>
                          <td>{pg.cobradoPor}</td>
                          <td className="r">{fmtUsd(pg.montoUsd)}</td>
                          <td className="r">{pg.montoBs !== null ? `${fmtBs(pg.montoBs)} · ${pg.tasaBcv}` : '—'}</td>
                        </tr>
                      )
                    })}
                    {pagosHoy.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ color: 'var(--mut)' }}>
                          Todavía no hay cobros en esta jornada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {vista === 'anulaciones' && (
            <div className="cardbox fill panel">
              <h3>Pedidos de hoy (y anulaciones)</h3>
              <div className="box-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Hora</th>
                      <th>Tomó</th>
                      <th>Estado</th>
                      <th className="r">Total</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pedidosHoy.map((p) => (
                      <tr key={p.id}>
                        <td>#{p.numeroDia}</td>
                        <td>{hora(p.creadoEl)}</td>
                        <td>{p.tomadoPorNombre}</td>
                        <td>
                          {p.estado === 'anulado' ? (
                            <span className="chip" title={p.motivoAnulacion ?? ''}>
                              Anulado por {p.anuladoPor}: {p.motivoAnulacion}
                            </span>
                          ) : (
                            <span className="chip">
                              {p.estado === 'cocina' ? 'En cocina' : p.estado === 'cobrar' ? 'Por cobrar' : 'Pagado'}
                            </span>
                          )}
                        </td>
                        <td className="r">{fmtUsd(p.totalUsd)}</td>
                        <td className="r">
                          {p.estado !== 'anulado' && (
                            <button className="uperm-btn" onClick={() => { setAAnular(p); setMotivo('') }}>
                              Anular
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {pedidosHoy.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ color: 'var(--mut)' }}>
                          Sin pedidos en esta jornada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="cfg-note">
                Anular exige motivo y queda registrado con tu nombre; el pedido anulado no suma en el cierre (§15.2).
              </p>
            </div>
          )}

          {vista === 'cierres' && (
            <div className="cardbox fill panel">
              <h3>Historial de días cerrados</h3>
              <div className="box-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th className="r">Total</th>
                      <th className="r">Pedidos</th>
                      <th className="r">Ticket prom.</th>
                      <th>Cerró</th>
                      <th>Por método</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...db.cierres].reverse().map((c) => (
                      <tr key={c.id}>
                        <td>{c.fecha}</td>
                        <td className="r">
                          <b>{fmtUsd(c.totalUsd)}</b>
                        </td>
                        <td className="r">{c.numPedidos}</td>
                        <td className="r">{fmtUsd(c.ticketPromedio)}</td>
                        <td>{c.cerradoPor}</td>
                        <td>{c.desgloseMetodos.map((d) => `${d.metodo}: ${fmtUsd(d.montoUsd)}`).join(' · ')}</td>
                      </tr>
                    ))}
                    {db.cierres.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ color: 'var(--mut)' }}>
                          Aún no se ha cerrado ningún día.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="cfg-note">Los días cerrados se consultan, no se editan (§7.6).</p>
            </div>
          )}
        </>
      )}

      {aAnular && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setAAnular(null)}>
          <div className="cardbox" style={{ width: 'min(420px,100%)' }}>
            <h3>Anular el pedido #{aAnular.numeroDia}</h3>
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
                  anularPedido(aAnular.id, motivo, usuario)
                  toast(`Pedido #${aAnular.numeroDia} anulado y registrado`)
                  setAAnular(null)
                }}
              >
                Sí, anular
              </button>
              <button className="uperm-btn" onClick={() => setAAnular(null)}>
                Volver
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
