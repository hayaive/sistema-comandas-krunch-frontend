import { useMemo, useState } from 'react'
import { useDb } from '../../data/store'
import { cerrarDia, cobrarPedido, marcarListo, tienePermiso } from '../../data/actions'
import type { Cierre, Pedido, Usuario } from '../../data/types'
import { AnularModal } from '../../components/AnularModal'
import { Mesero } from '../mesero/Mesero'
import { fmtBs, fmtBsDe, fmtUsd, hora } from '../../lib/format'
import { usePrint } from '../../components/print'
import { CierrePrint, CobroPrint, ComandaPrint, TicketCard } from '../../components/Tickets'
import { confeti, useAccion, useToast } from '../../components/Toast'

/* CAJA (§6.2–6.4): En cocina · Por cobrar · Cierre del día.
   Cada pestaña exige su permiso; sin permiso, ni aparece. */
type Sub = 'cocina' | 'ventas' | 'cierre'

export function Caja({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const print = usePrint()
  const toast = useToast()
  const { ocupado, run } = useAccion()
  const subs: { id: Sub; nombre: string; permiso: 'cocina' | 'cobrar' | 'cierre' }[] = [
    { id: 'cocina', nombre: 'En cocina', permiso: 'cocina' },
    { id: 'ventas', nombre: 'Por cobrar', permiso: 'cobrar' },
    { id: 'cierre', nombre: 'Cierre del día', permiso: 'cierre' },
  ]
  const visibles = subs.filter((s) => tienePermiso(usuario, s.permiso))
  const [sub, setSub] = useState<Sub>(visibles[0]?.id ?? 'cocina')
  const activa = visibles.some((s) => s.id === sub) ? sub : visibles[0]?.id

  const enCocina = db.pedidos.filter((p) => p.estado === 'cocina')
  const porCobrar = db.pedidos.filter((p) => p.estado === 'cobrar')
  // La API ya devuelve solo los cobros de la jornada abierta.
  const pagosHoy = db.pagos

  const [aCobrar, setACobrar] = useState<Pedido | null>(null)
  const [aEditar, setAEditar] = useState<Pedido | null>(null)
  const [aAnular, setAAnular] = useState<Pedido | null>(null)
  const [cobradoOk, setCobradoOk] = useState<{ pedido: Pedido; metodo: string; montoBs: number | null; tasa: number } | null>(null)
  const [cierreObj, setCierreHecho] = useState<Cierre | null>(null)

  const totalDia = pagosHoy.reduce((s, p) => s + p.montoUsd, 0)
  const promedio = pagosHoy.length ? totalDia / pagosHoy.length : 0
  const desglose = useMemo(() => {
    const map = new Map<string, { montoUsd: number; montoBs: number; cantidad: number }>()
    for (const pg of pagosHoy) {
      const e = map.get(pg.metodoNombre) ?? { montoUsd: 0, montoBs: 0, cantidad: 0 }
      e.montoUsd += pg.montoUsd
      e.montoBs += pg.montoBs ?? 0
      e.cantidad += 1
      map.set(pg.metodoNombre, e)
    }
    return [...map.entries()].map(([metodo, v]) => ({ metodo, ...v }))
  }, [pagosHoy])
  const maxMetodo = Math.max(1, ...desglose.map((d) => d.montoUsd))

  // Editar = la misma pantalla del Mesero, precargada con la comanda.
  if (aEditar) {
    return (
      <Mesero
        usuario={usuario}
        editando={aEditar}
        onTerminar={(nuevo) => {
          setAEditar(null)
          if (!nuevo) return
          toast(`Pedido #${nuevo.numeroDia} editado`)
          // Cocina recibe la versión corregida (como al enviar: se imprime sola)
          if (nuevo.estado === 'cocina') print(<ComandaPrint pedido={nuevo} negocio={db.config.nombreNegocio} />)
        }}
      />
    )
  }

  if (!visibles.length) {
    return (
      <section className="view on">
        <div className="none-msg">Tu usuario no tiene permisos de Caja (cocina, cobrar o cierre).</div>
      </section>
    )
  }

  return (
    <section className="view on">
      <div className="subnav">
        {visibles.map((s) => (
          <button key={s.id} className={activa === s.id ? 'on' : ''} onClick={() => setSub(s.id)}>
            {s.nombre}
          </button>
        ))}
      </div>

      {activa === 'cocina' && (
        <div className="subview on">
          <div className="khead">
            <h3>Comandas en cocina</h3>
            <span className="pill">{enCocina.length} activas</span>
            <span className="demo-note">
              Cada pedido se imprime automáticamente en la tickera de cocina. Esto es la misma comanda, en pantalla.
            </span>
          </div>
          <div className="kgrid">
            {enCocina.map((p) => (
              <TicketCard key={p.id} pedido={p}>
                <button
                  className="act go"
                  disabled={ocupado}
                  onClick={() => void run(() => marcarListo(p.id), `Pedido #${p.numeroDia} listo — pasó a caja`)}
                >
                  Marcar listo → pasar a caja
                </button>
                <button
                  className="act"
                  onClick={() => print(<ComandaPrint pedido={p} negocio={db.config.nombreNegocio} />)}
                >
                  Reimprimir comanda
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="act" onClick={() => setAEditar(p)}>
                    Editar
                  </button>
                  <button className="act danger" onClick={() => setAAnular(p)}>
                    Anular
                  </button>
                </div>
              </TicketCard>
            ))}
            {enCocina.length === 0 && <div className="none-msg">No hay comandas en cocina.</div>}
          </div>
        </div>
      )}

      {activa === 'ventas' && (
        <div className="subview on">
          <div className="cols2">
            <div className="cardbox fill">
              <h3>
                Por cobrar <span className="chip">{porCobrar.length}</span>
              </h3>
              <div className="box-scroll">
              {porCobrar.map((p) => (
                <div className="mrow" key={p.id}>
                  <div className="inf">
                    <b>
                      Pedido #{p.numeroDia} · {fmtUsd(p.totalUsd)}
                    </b>
                    <span>
                      {p.referencia || 'Mostrador'} · {p.tomadoPorNombre} · {hora(p.creadoEl)} ·{' '}
                      {fmtBsDe(p.totalUsd, db.config.tasaBcv)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button className="uperm-btn" onClick={() => setAEditar(p)}>
                      Editar
                    </button>
                    <button className="uperm-btn danger" onClick={() => setAAnular(p)}>
                      Anular
                    </button>
                    <button className="cobrar" onClick={() => setACobrar(p)}>
                      Cobrar
                    </button>
                  </div>
                </div>
              ))}
              {porCobrar.length === 0 && <p className="cfg-note">Nada por cobrar por ahora.</p>}
              </div>
            </div>
            <div className="cardbox fill">
              <h3>
                Registro de ventas de hoy <span className="chip">{pagosHoy.length}</span>
              </h3>
              <div className="box-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Pedido</th>
                    <th>Método</th>
                    <th className="r">$</th>
                    <th className="r">Bs</th>
                  </tr>
                </thead>
                <tbody>
                  {pagosHoy.map((pg) => {
                    return (
                      <tr key={pg.id}>
                        <td>{hora(pg.creadoEl)}</td>
                        <td>Pedido #{pg.numeroDia}</td>
                        <td>
                          <span className="chip">{pg.metodoNombre}</span>
                        </td>
                        <td className="r">{fmtUsd(pg.montoUsd)}</td>
                        <td className="r">{pg.montoBs !== null ? fmtBs(pg.montoBs) : '—'}</td>
                      </tr>
                    )
                  })}
                  {pagosHoy.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ color: 'var(--mut)' }}>
                        Todavía no hay cobros hoy.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {activa === 'cierre' && (
        <div className="subview on">
          <div className="kpis">
            <div className="kpi hl">
              <small>Total vendido</small>
              <b>{fmtUsd(totalDia)}</b>
              <span>{fmtBsDe(totalDia, db.config.tasaBcv)}</span>
            </div>
            <div className="kpi">
              <small>Pedidos cobrados</small>
              <b>{pagosHoy.length}</b>
              <span>del día de hoy</span>
            </div>
            <div className="kpi">
              <small>Ticket promedio</small>
              <b>{fmtUsd(promedio)}</b>
              <span>por pedido</span>
            </div>
            <div className="kpi">
              <small>Tasa BCV usada</small>
              <b>{db.config.tasaBcv.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</b>
              <span>Bs por dólar</span>
            </div>
          </div>
          <div className="cierre-grid">
          <div className="cardbox fill">
            <h3>Desglose por método de pago</h3>
            <div className="box-scroll">
              {desglose.map((d) => (
                <div className="bar-row" key={d.metodo}>
                  <span>
                    {d.metodo} ({d.cantidad})
                  </span>
                  <span className="bar">
                    <i style={{ width: `${(d.montoUsd / maxMetodo) * 100}%` }} />
                  </span>
                  <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {fmtUsd(d.montoUsd)}
                  </span>
                </div>
              ))}
              {desglose.length === 0 && <p className="cfg-note">Sin cobros todavía: el desglose aparecerá aquí.</p>}
            </div>
          </div>
          <div className="cardbox cierre-accion">
            <h3>Cerrar el día</h3>
            <p className="cfg-note" style={{ marginTop: 0 }}>
              {pagosHoy.length} cobro{pagosHoy.length === 1 ? '' : 's'} · {fmtUsd(totalDia)} listos para el cierre.
            </p>
            <button
              className="send"
              disabled={pagosHoy.length === 0 || ocupado}
              onClick={async () => {
                const c = await run(cerrarDia)
                if (!c) return
                print(<CierrePrint cierre={c} negocio={db.config.nombreNegocio} />)
                setCierreHecho(c)
                confeti()
              }}
            >
              {ocupado ? 'Cerrando…' : 'Cerrar el día e imprimir cierre'}
            </button>
            <p className="cfg-note">
              Al cerrar, el día queda bloqueado en el historial del Admin y arranca una jornada nueva.
            </p>
          </div>
          </div>
        </div>
      )}

      {aAnular && <AnularModal pedido={aAnular} usuario={usuario} onClose={() => setAAnular(null)} />}

      {aCobrar && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setACobrar(null)}>
          <div>
            <TicketCard pedido={aCobrar} />
            <div className="paym">
              {db.metodos
                .filter((m) => m.activo)
                .map((m) => (
                  <button
                    key={m.id}
                    disabled={ocupado}
                    onClick={async () => {
                      const pedido = aCobrar
                      const r = await run(() => cobrarPedido(pedido.id, m.id))
                      if (!r) return
                      setCobradoOk({ pedido, metodo: r.metodoNombre, montoBs: r.montoBs, tasa: r.tasaBcv })
                      setACobrar(null)
                    }}
                  >
                    <span>{m.nombre}</span>
                    <b>{m.moneda === 'bs' ? fmtBsDe(aCobrar.totalUsd, db.config.tasaBcv) : fmtUsd(aCobrar.totalUsd)}</b>
                  </button>
                ))}
            </div>
            <p className="under">
              {ocupado ? 'Cobrando…' : `Elige el método de pago para cobrar ${fmtUsd(aCobrar.totalUsd)}`}
            </p>
          </div>
        </div>
      )}

      {cobradoOk && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setCobradoOk(null)}>
          <div>
            <TicketCard pedido={{ ...cobradoOk.pedido, estado: 'pagado' }} />
            <p className="under">
              Cobrado con {cobradoOk.metodo} ✓ — ya está en el registro de ventas.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
              <button
                className="cobrar"
                style={{ padding: '11px 18px' }}
                onClick={() =>
                  print(
                    <CobroPrint
                      pedido={cobradoOk.pedido}
                      negocio={db.config.nombreNegocio}
                      metodoNombre={cobradoOk.metodo}
                      montoBs={cobradoOk.montoBs}
                      tasaBcv={cobradoOk.tasa}
                    />,
                  )
                }
              >
                Imprimir ticket del cliente
              </button>
              <button
                className="cobrar"
                style={{ padding: '11px 18px', background: 'var(--ink)' }}
                onClick={() => setCobradoOk(null)}
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {cierreObj && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setCierreHecho(null)}>
          <div>
            <article className="ticket enter">
              <div className="th">
                <b>CIERRE DEL DÍA</b>
                <span className="st listo">{cierreObj.fecha}</span>
              </div>
              <ul>
                <li>
                  <span>Total vendido</span>
                  <span>{fmtUsd(cierreObj.totalUsd)}</span>
                </li>
                <li>
                  <span>Pedidos cobrados</span>
                  <span>{cierreObj.numPedidos}</span>
                </li>
                <li>
                  <span>Ticket promedio</span>
                  <span>{fmtUsd(cierreObj.ticketPromedio)}</span>
                </li>
              </ul>
              <div className="tm">
                <span>Cerrado por {cierreObj.cerradoPor}</span>
                <span>{hora(cierreObj.creadoEl)}</span>
              </div>
              <p className="madeby">Hecho por Hayai</p>
            </article>
            <p className="under">Ticket de cierre impreso ✓ El día quedó en el historial.</p>
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <button className="cobrar" style={{ padding: '11px 22px' }} onClick={() => setCierreHecho(null)}>
                Empezar la nueva jornada
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
