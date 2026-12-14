import { useMemo, useState } from 'react'
import { useDb } from '../../data/store'
import { cobrarMixto, cobrarPedido, marcarListo, tienePermiso } from '../../data/actions'
import type { Pedido, Usuario } from '../../data/types'
import { AnularModal } from '../../components/AnularModal'
import { Mesero } from '../mesero/Mesero'
import { fmtBs, fmtBsDe, fmtUsd, hora } from '../../lib/format'
import { usePrint } from '../../components/print'
import { CobroPrint, ComandaPrint, TicketCard } from '../../components/Tickets'
import { useAccion, useToast } from '../../components/Toast'

/* CAJA (§6.2–6.3): En cocina · Por cobrar. El cierre del día vive en
   Admin (corrección de Elis 2026-12-10): lo hace el admin o quien tenga
   el permiso «cierre», no el cajero de turno.
   Cada pestaña exige su permiso; sin permiso, ni aparece. */
type Sub = 'cocina' | 'ventas'

export function Caja({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const print = usePrint()
  const toast = useToast()
  const { ocupado, run } = useAccion()
  const subs: { id: Sub; nombre: string; permiso: 'cocina' | 'cobrar' }[] = [
    { id: 'cocina', nombre: 'En cocina', permiso: 'cocina' },
    { id: 'ventas', nombre: 'Por cobrar', permiso: 'cobrar' },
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
  const [mixto, setMixto] = useState<{ metodoId: string; monto: string }[] | null>(null)
  const [metodoSel, setMetodoSel] = useState('')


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
        <div className="none-msg">Tu usuario no tiene permisos de Caja (cocina o cobrar).</div>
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
                      {p.totalBs !== null && p.totalBs !== undefined
                        ? fmtBs(p.totalBs)
                        : fmtBsDe(p.totalUsd, db.config.tasaBcv)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button className="uperm-btn" onClick={() => setAEditar(p)}>
                      Editar
                    </button>
                    <button className="uperm-btn danger" onClick={() => setAAnular(p)}>
                      Anular
                    </button>
                    <button
                  className="cobrar"
                  onClick={() => {
                    setMixto(null)
                    setACobrar(p)
                  }}
                >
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

      {aAnular && <AnularModal pedido={aAnular} usuario={usuario} onClose={() => setAAnular(null)} />}

      {aCobrar && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setACobrar(null)}>
          <div>
            <TicketCard pedido={aCobrar} />
            {!mixto ? (
              <>
                {(() => {
                  const activos = db.metodos.filter((m) => m.activo)
                  const elegido = activos.find((m) => m.id === metodoSel) ?? activos[0]
                  return (
                    <div className="cobrar-form">
                      <label>
                        Método de pago
                        <select
                          value={elegido?.id ?? ''}
                          disabled={ocupado || !activos.length}
                          onChange={(e) => setMetodoSel(e.target.value)}
                        >
                          {activos.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nombre} · {m.moneda === 'bs' ? fmtBsDe(aCobrar.totalUsd, db.config.tasaBcv) : fmtUsd(aCobrar.totalUsd)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="send ready"
                        disabled={ocupado || !elegido}
                        onClick={async () => {
                          if (!elegido) return
                          const pedido = aCobrar
                          const r = await run(() => cobrarPedido(pedido.id, elegido.id))
                          if (!r?.length) return
                          setCobradoOk({
                            pedido,
                            metodo: r[0].metodoNombre,
                            montoBs: r[0].montoBs,
                            tasa: r[0].tasaBcv,
                          })
                          setACobrar(null)
                        }}
                      >
                        {ocupado ? 'Cobrando…' : `Cobrar ${fmtUsd(aCobrar.totalUsd)}`}
                      </button>
                      <button
                        type="button"
                        className="uperm-btn"
                        disabled={ocupado}
                        onClick={() =>
                          setMixto([
                            { metodoId: activos[0]?.id ?? '', monto: '' },
                            { metodoId: activos[1]?.id ?? activos[0]?.id ?? '', monto: '' },
                          ])
                        }
                      >
                        Pago mixto (parte y parte)
                      </button>
                    </div>
                  )
                })()}
                <p className="under">
                  {`Cliente: ${aCobrar.referencia || '—'} · Total ${fmtUsd(aCobrar.totalUsd)}`}
                </p>
              </>
            ) : (
              <PagoMixto
                total={aCobrar.totalUsd}
                metodos={db.metodos.filter((m) => m.activo)}
                partes={mixto}
                setPartes={setMixto}
                ocupado={ocupado}
                onVolver={() => setMixto(null)}
                onCobrar={async (partes) => {
                  const pedido = aCobrar
                  const r = await run(() => cobrarMixto(pedido.id, partes))
                  if (!r?.length) return
                  const bs = r.reduce((a, x) => a + (x.montoBs ?? 0), 0)
                  setCobradoOk({
                    pedido,
                    metodo: `Pago mixto (${r.map((x) => `${x.metodoNombre} ${fmtUsd(x.montoUsd)}`).join(' + ')})`,
                    montoBs: bs > 0 ? bs : null,
                    tasa: r[0].tasaBcv,
                  })
                  setMixto(null)
                  setACobrar(null)
                }}
              />
            )}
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

    </section>
  )
}

/** Pago mixto: partes por método en $ que deben sumar el total exacto.
    La última fila se completa sola con el restante si se deja vacía. */
function PagoMixto({
  total,
  metodos,
  partes,
  setPartes,
  ocupado,
  onVolver,
  onCobrar,
}: {
  total: number
  metodos: { id: string; nombre: string; moneda: 'usd' | 'bs' }[]
  partes: { metodoId: string; monto: string }[]
  setPartes: (p: { metodoId: string; monto: string }[]) => void
  ocupado: boolean
  onVolver: () => void
  onCobrar: (partes: { metodoId: string; montoUsd: number }[]) => void
}) {
  const num = (v: string) => Math.round(Number(v.replace(',', '.')) * 100) / 100 || 0
  const suma = Math.round(partes.reduce((a, p) => a + num(p.monto), 0) * 100) / 100
  const restante = Math.round((total - suma) * 100) / 100
  const listo =
    partes.length >= 2 &&
    partes.every((p) => p.metodoId && num(p.monto) > 0) &&
    restante === 0
  return (
    <div className="mixto">
      <p className="under" style={{ marginTop: 0 }}>
        Pago mixto de {fmtUsd(total)}: reparte el monto entre métodos.
      </p>
      {partes.map((p, i) => (
        <div className="mixto-fila" key={i}>
          <select
            value={p.metodoId}
            onChange={(e) =>
              setPartes(partes.map((x, j) => (j === i ? { ...x, metodoId: e.target.value } : x)))
            }
          >
            {metodos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
          <input
            type="text"
            inputMode="decimal"
            pattern="[0-9]*[.,]?[0-9]*"
            placeholder="Monto $"
            value={p.monto}
            onChange={(e) =>
              setPartes(partes.map((x, j) => (j === i ? { ...x, monto: e.target.value } : x)))
            }
          />
          {partes.length > 2 && (
            <button
              type="button"
              className="uperm-btn peligro"
              onClick={() => setPartes(partes.filter((_, j) => j !== i))}
            >
              Quitar
            </button>
          )}
        </div>
      ))}
      <div className="mixto-fila">
        <button
          type="button"
          className="uperm-btn"
          disabled={partes.length >= 6}
          onClick={() => setPartes([...partes, { metodoId: metodos[0]?.id ?? '', monto: '' }])}
        >
          + Otro método
        </button>
        <span className={restante === 0 ? 'mixto-ok' : 'mixto-falta'}>
          {restante === 0
            ? 'Suma exacta ✓'
            : restante > 0
              ? `Faltan ${fmtUsd(restante)}`
              : `Sobran ${fmtUsd(-restante)}`}
        </span>
      </div>
      <div className="mixto-fila">
        <button type="button" className="uperm-btn" disabled={ocupado} onClick={onVolver}>
          Volver
        </button>
        <button
          type="button"
          className="cobrar"
          style={{ flex: 1, padding: '11px 18px' }}
          disabled={ocupado || !listo}
          onClick={() =>
            onCobrar(partes.map((p) => ({ metodoId: p.metodoId, montoUsd: num(p.monto) })))
          }
        >
          {ocupado ? 'Cobrando…' : `Cobrar ${fmtUsd(total)} mixto`}
        </button>
      </div>
    </div>
  )
}
