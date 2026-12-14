import { useMemo, useState } from 'react'
import { useDb } from '../../data/store'
import { tienePermiso } from '../../data/actions'
import type { Pedido, Usuario } from '../../data/types'
import { fechaHora, fmtBs, fmtUsd } from '../../lib/format'
import { AnularModal } from '../../components/AnularModal'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Resumen (§6.6): SOLO cifras, en sub-pestañas — Ventas del día ·
   Cobros · Pedidos y anulaciones, con filtros de búsqueda (Elis 2026-12-14).
   El Historial de cierres vive en el módulo Cierre del día. */
export function Resumen({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const puedeCifras = tienePermiso(usuario, 'cifras')

  const [aAnular, setAAnular] = useState<Pedido | null>(null)
  const [vista, setVista] = useState<'ventas' | 'cobros' | 'anulaciones'>('ventas')
  const [buscaCobro, setBuscaCobro] = useState('')
  const [metodoFiltro, setMetodoFiltro] = useState('')
  const [buscaPedido, setBuscaPedido] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')

  // La API devuelve pedidos y cobros de la jornada abierta (con `cifras`, todos los pedidos).
  const pagosHoy = db.pagos
  const pedidosHoy = db.pedidos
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
  const metodos = [...new Set(pagosHoy.map((p) => p.metodoNombre))]
  const cobrosFiltrados = pagosHoy.filter((pg) => {
    const ped = db.pedidos.find((p) => p.id === pg.pedidoId)
    const q = buscaCobro.trim().toLowerCase()
    const texto = `#${pg.numero} #${pg.numeroDia} ${ped?.referencia ?? ''} ${pg.metodoNombre} ${pg.cobradoPor}`.toLowerCase()
    return (!q || texto.includes(q)) && (!metodoFiltro || pg.metodoNombre === metodoFiltro)
  })
  const pedidosFiltrados = pedidosHoy.filter((p) => {
    const q = buscaPedido.trim().toLowerCase()
    const texto = `#${p.numeroDia} ${p.referencia} ${p.tomadoPorNombre} ${p.items.map((i) => i.nombrePlato).join(' ')}`.toLowerCase()
    return (!q || texto.includes(q)) && (!estadoFiltro || p.estado === estadoFiltro)
  })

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
              <div className="adm-tools">
                <input type="search" placeholder="Buscar por n.º, cliente, método o quién cobró…" value={buscaCobro} onChange={(e) => setBuscaCobro(e.target.value)} />
                <select value={metodoFiltro} onChange={(e) => setMetodoFiltro(e.target.value)} aria-label="Filtrar por método">
                  <option value="">Todos los métodos</option>
                  {metodos.map((m) => (<option key={m} value={m}>{m}</option>))}
                </select>
              </div>
              <div className="box-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Fecha y hora</th>
                      <th>Pedido</th>
                      <th>Cliente</th>
                      <th>Ítems</th>
                      <th>Método</th>
                      <th>Cobró</th>
                      <th className="r">$</th>
                      <th className="r">Bs (tasa del cobro)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cobrosFiltrados.map((pg) => {
                      const ped = db.pedidos.find((p) => p.id === pg.pedidoId)
                      return (
                        <tr key={pg.id}>
                          <td>#{pg.numero}</td>
                          <td>{fechaHora(pg.creadoEl)}</td>
                          <td>#{pg.numeroDia}</td>
                          <td>{ped?.referencia ?? '—'}</td>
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
                    {cobrosFiltrados.length === 0 && (
                      <tr>
                        <td colSpan={9} style={{ color: 'var(--mut)' }}>
                          {pagosHoy.length === 0 ? 'Todavía no hay cobros en esta jornada.' : 'Ningún cobro coincide con el filtro.'}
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
              <div className="adm-tools">
                <input type="search" placeholder="Buscar por n.º, cliente, plato o quién lo tomó…" value={buscaPedido} onChange={(e) => setBuscaPedido(e.target.value)} />
                <select value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)} aria-label="Filtrar por estado">
                  <option value="">Todos los estados</option>
                  <option value="cocina">En cocina</option>
                  <option value="cobrar">Por cobrar</option>
                  <option value="pagado">Pagado</option>
                  <option value="anulado">Anulado</option>
                </select>
              </div>
              <div className="box-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Fecha y hora</th>
                      <th>Cliente</th>
                      <th>Tomó</th>
                      <th>Estado</th>
                      <th className="r">Total</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pedidosFiltrados.map((p) => (
                      <tr key={p.id}>
                        <td>#{p.numeroDia}</td>
                        <td>{fechaHora(p.creadoEl)}</td>
                        <td>{p.referencia}</td>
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
                            <button className="uperm-btn" onClick={() => setAAnular(p)}>
                              Anular
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {pedidosFiltrados.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ color: 'var(--mut)' }}>
                          {pedidosHoy.length === 0 ? 'Sin pedidos en esta jornada.' : 'Ningún pedido coincide con el filtro.'}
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

        </>
      )}

      {aAnular && <AnularModal pedido={aAnular} usuario={usuario} onClose={() => setAAnular(null)} />}
    </>
  )
}
