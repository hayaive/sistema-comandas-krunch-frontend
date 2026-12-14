import { Fragment, useEffect, useMemo, useState } from 'react'
import { api, mensajeError } from '../../lib/api'
import { useDb } from '../../data/store'
import { tienePermiso } from '../../data/actions'
import type { Pedido, Usuario } from '../../data/types'
import { fechaHora, fmtBs, fmtPrecio, fmtUsd } from '../../lib/format'
import { AnularModal } from '../../components/AnularModal'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Resumen (§6.6): SOLO cifras, en dos sub-pestañas — Resumen del
   día · Histórico de ventas con filtro por fechas y el detalle completo
   de cada venta (Elis 2026-12-14: cobros y anulaciones separados no
   tenían sentido). El Historial de cierres vive en Cierre del día. */

interface VentaHistorial {
  id: string
  jornadaNumero: number
  numeroDia: number
  estado: string
  referencia: string
  totalUsd: number
  totalBs?: number | null
  tasaBcv?: number | null
  creadoEl: string
  cobradoEl: string | null
  anuladoEl: string | null
  motivoAnulacion: string | null
  tomadoPor: { nombre: string }
  anuladoPor: { nombre: string } | null
  items: { nombrePlato: string; moneda?: 'usd' | 'bs'; precio?: number; precioUsd: number; precioBs?: number | null; cantidad: number }[]
  pagos: { numero: number; metodo: string; montoUsd: number; montoBs: number | null; tasaBcv: number | null; cobradoPor: string; creadoEl: string }[]
}

const diaCaracas = (offsetDias = 0) => {
  const d = new Date(Date.now() + offsetDias * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(d)
}
export function Resumen({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const puedeCifras = tienePermiso(usuario, 'cifras')

  const [aAnular, setAAnular] = useState<Pedido | null>(null)
  const [vista, setVista] = useState<'resumen' | 'historico'>('resumen')
  const [desde, setDesde] = useState(diaCaracas())
  const [hasta, setHasta] = useState(diaCaracas())
  const [busca, setBusca] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [ventas, setVentas] = useState<VentaHistorial[]>([])
  const [cargando, setCargando] = useState(false)
  const [errorHist, setErrorHist] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)

  useEffect(() => {
    if (vista !== 'historico' || !desde || !hasta) return
    let vivo = true
    setCargando(true)
    setErrorHist('')
    const d = new Date(`${desde}T00:00:00-04:00`).toISOString()
    const h = new Date(`${hasta}T00:00:00-04:00`)
    h.setDate(h.getDate() + 1)
    api
      .get<VentaHistorial[]>(`/ventas/historial?desde=${encodeURIComponent(d)}&hasta=${encodeURIComponent(h.toISOString())}`)
      .then((v) => { if (vivo) setVentas(v) })
      .catch((e) => { if (vivo) setErrorHist(mensajeError(e)) })
      .finally(() => { if (vivo) setCargando(false) })
    return () => { vivo = false }
  }, [vista, desde, hasta])

  const ventasFiltradas = ventas.filter((v) => {
    const q = busca.trim().toLowerCase()
    const texto = `#${v.numeroDia} jornada ${v.jornadaNumero} ${v.referencia} ${v.tomadoPor.nombre} ${v.items.map((i) => i.nombrePlato).join(' ')} ${v.pagos.map((pg) => `${pg.metodo} ${pg.cobradoPor} #${pg.numero}`).join(' ')}`.toLowerCase()
    return (!q || texto.includes(q)) && (!estadoFiltro || v.estado === estadoFiltro)
  })
  const totalHistorico = ventasFiltradas
    .filter((v) => v.estado === 'pagado')
    .reduce((s2, v) => s2 + v.totalUsd, 0)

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

  return (
    <>
      {puedeCifras && (
        <>
          <SubTabs
            label="Secciones del resumen"
            value={vista}
            onChange={setVista}
            tabs={[
              { id: 'resumen', nombre: 'Resumen del día' },
              { id: 'historico', nombre: 'Histórico de ventas' },
            ]}
          />

          {vista === 'resumen' && (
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

          {vista === 'historico' && (
            <div className="cardbox fill panel">
              <h3>Histórico de ventas</h3>
              <div className="adm-tools">
                <label>Desde <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></label>
                <label>Hasta <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></label>
                <button type="button" className="uperm-btn" onClick={() => { setDesde(diaCaracas()); setHasta(diaCaracas()) }}>Hoy</button>
                <button type="button" className="uperm-btn" onClick={() => { setDesde(diaCaracas(-6)); setHasta(diaCaracas()) }}>7 días</button>
                <button type="button" className="uperm-btn" onClick={() => { setDesde(diaCaracas(-29)); setHasta(diaCaracas()) }}>30 días</button>
                <input type="search" placeholder="Buscar por n.º, cliente, plato, método…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                <select value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)} aria-label="Filtrar por estado">
                  <option value="">Todos los estados</option>
                  <option value="pagado">Pagado</option>
                  <option value="anulado">Anulado</option>
                  <option value="cobrar">Por cobrar</option>
                  <option value="cocina">En cocina</option>
                </select>
              </div>
              <p className="cfg-note">
                {cargando ? 'Cargando…' : errorHist || `${ventasFiltradas.length} venta(s) · total pagado ${fmtUsd(totalHistorico)} · toca una fila para ver el detalle completo.`}
              </p>
              <div className="box-scroll">
                <table>
                  <thead>
                    <tr>
                      <th># Pedido</th>
                      <th>Fecha y hora</th>
                      <th>Cliente</th>
                      <th>Detalle</th>
                      <th>Estado</th>
                      <th className="r">Total</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {ventasFiltradas.map((v) => (
                      <Fragment key={v.id}>
                        <tr onClick={() => setAbierta(abierta === v.id ? null : v.id)} style={{ cursor: 'pointer' }}>
                          <td>#{v.numeroDia} <small>(jornada {v.jornadaNumero})</small></td>
                          <td>{fechaHora(v.creadoEl)}</td>
                          <td>{v.referencia}</td>
                          <td>{v.items.map((it) => `${it.cantidad}× ${it.nombrePlato}`).join(', ')}</td>
                          <td>
                            {v.estado === 'anulado' ? (
                              <span className="chip">Anulado por {v.anuladoPor?.nombre}: {v.motivoAnulacion}</span>
                            ) : (
                              <span className="chip">{v.estado === 'cocina' ? 'En cocina' : v.estado === 'cobrar' ? 'Por cobrar' : 'Pagado'}</span>
                            )}
                          </td>
                          <td className="r">
                            <b>{fmtUsd(v.totalUsd)}</b>
                            {v.totalBs !== null && v.totalBs !== undefined && (
                              <><br /><small>{fmtBs(v.totalBs)}{v.tasaBcv ? ` · tasa ${v.tasaBcv}` : ''}</small></>
                            )}
                          </td>
                          <td className="r">{abierta === v.id ? '▾' : '▸'}</td>
                        </tr>
                        {abierta === v.id && (
                          <tr>
                            <td colSpan={7}>
                              <b>Tomó:</b> {v.tomadoPor.nombre}
                              {v.cobradoEl && <> · <b>Cobrado:</b> {fechaHora(v.cobradoEl)}</>}
                              {v.anuladoEl && <> · <b>Anulado:</b> {fechaHora(v.anuladoEl)}</>}
                              <br />
                              {v.items.map((it, k) => (
                                <span key={k}>
                                  {it.cantidad}× {it.nombrePlato} — {fmtPrecio(it.precio ?? it.precioUsd, it.moneda ?? 'usd')} c/u
                                  {' '}(≈ {it.moneda === 'bs' ? fmtUsd(it.precioUsd) : it.precioBs !== null && it.precioBs !== undefined ? fmtBs(it.precioBs) : '—'})
                                  <br />
                                </span>
                              ))}
                              {v.pagos.map((pg) => (
                                <span key={pg.numero}>
                                  Cobro #{pg.numero}: {pg.metodo} {fmtUsd(pg.montoUsd)}
                                  {pg.montoBs !== null && <> ({fmtBs(pg.montoBs)} a tasa {pg.tasaBcv})</>}
                                  {' '}· cobró {pg.cobradoPor} · {fechaHora(pg.creadoEl)}<br />
                                </span>
                              ))}
                              {v.estado !== 'anulado' && (
                                <button
                                  className="uperm-btn"
                                  onClick={() => {
                                    const ped = db.pedidos.find((pp) => pp.id === v.id)
                                    if (ped) setAAnular(ped)
                                  }}
                                >
                                  Anular pedido
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                    {!cargando && ventasFiltradas.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ color: 'var(--mut)' }}>
                          Sin ventas en ese rango de fechas.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </>
      )}

      {aAnular && <AnularModal pedido={aAnular} usuario={usuario} onClose={() => setAAnular(null)} />}
    </>
  )
}
