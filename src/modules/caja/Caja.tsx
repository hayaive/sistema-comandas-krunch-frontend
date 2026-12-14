import { useMemo, useState } from 'react'
import { useDb } from '../../data/store'
import { cobrarMixto, cobrarPedido, marcarListo, tienePermiso } from '../../data/actions'
import type { Pedido, Usuario } from '../../data/types'
import { AnularModal } from '../../components/AnularModal'
import { Mesero } from '../mesero/Mesero'
import { aUsd, fmtBs, fmtBsDe, fmtUsd, hora } from '../../lib/format'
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
                        {ocupado ? 'Cobrando…' : `Cobrar ${elegido?.moneda === 'bs' ? fmtBsDe(aCobrar.totalUsd, db.config.tasaBcv) : fmtUsd(aCobrar.totalUsd)}`}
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
                tasa={db.config.tasaBcv}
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

/** Pago mixto: cada parte se escribe en la moneda de su método
    (Bs si el método es en bolívares, $ si es en dólares) y se convierte
    a $ con la tasa vigente para sumar el total exacto que valida la API. */
function PagoMixto({
  total,
  tasa,
  metodos,
  partes,
  setPartes,
  ocupado,
  onVolver,
  onCobrar,
}: {
  total: number
  tasa: number
  metodos: { id: string; nombre: string; moneda: 'usd' | 'bs' }[]
  partes: { metodoId: string; monto: string }[]
  setPartes: (p: { metodoId: string; monto: string }[]) => void
  ocupado: boolean
  onVolver: () => void
  onCobrar: (partes: { metodoId: string; montoUsd: number }[]) => void
}) {
  const num = (v: string) => Math.round(Number(v.replace(',', '.')) * 100) / 100 || 0
  const metodoDe = (id: string) => metodos.find((m) => m.id === id)
  const usdDe = (p: { metodoId: string; monto: string }) =>
    metodoDe(p.metodoId)?.moneda === 'bs' ? aUsd(num(p.monto), tasa) : num(p.monto)
  const suma = Math.round(partes.reduce((a, p) => a + usdDe(p), 0) * 100) / 100
  const restante = Math.round((total - suma) * 100) / 100
  // Al convertir Bs→$ puede faltar/sobrar 1 centavo por redondeo: se acepta
  // y se ajusta la última parte para que la API reciba la suma exacta.
  const listo =
    partes.length >= 2 &&
    partes.every((p) => p.metodoId && num(p.monto) > 0) &&
    Math.abs(restante) <= 0.01
  const enviar = () => {
    const lista = partes.map((p) => ({ metodoId: p.metodoId, montoUsd: usdDe(p) }))
    if (restante !== 0 && lista.length) {
      const ult = lista[lista.length - 1]
      ult.montoUsd = Math.round((ult.montoUsd + restante) * 100) / 100
    }
    onCobrar(lista)
  }
  return (
    <div className="mixto">
      <p className="under mixto-titulo">
        Pago mixto de {fmtUsd(total)} ({fmtBsDe(total, tasa)}): reparte el monto entre métodos,
        cada uno en su moneda.
      </p>
      {partes.map((p, i) => {
        const m = metodoDe(p.metodoId)
        const enBs = m?.moneda === 'bs'
        const valor = num(p.monto)
        return (
          <div className="mixto-parte" key={i}>
            <div className="mixto-fila">
              <select
                value={p.metodoId}
                aria-label="Método de pago"
                onChange={(e) =>
                  setPartes(
                    partes.map((x, j) =>
                      j === i ? { metodoId: e.target.value, monto: '' } : x,
                    ),
                  )
                }
              >
                {metodos.map((mm) => (
                  <option key={mm.id} value={mm.id}>
                    {mm.nombre}
                  </option>
                ))}
              </select>
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                placeholder={enBs ? 'Monto Bs' : 'Monto $'}
                aria-label={enBs ? 'Monto en bolívares' : 'Monto en dólares'}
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
            {valor > 0 && (
              <span className="mixto-equiv">
                {enBs ? `≈ ${fmtUsd(aUsd(valor, tasa))}` : `≈ ${fmtBsDe(valor, tasa)}`}
              </span>
            )}
          </div>
        )
      })}
      <div className="mixto-fila mixto-resumen">
        <button
          type="button"
          className="uperm-btn"
          disabled={partes.length >= 6}
          onClick={() => setPartes([...partes, { metodoId: metodos[0]?.id ?? '', monto: '' }])}
        >
          + Otro método
        </button>
        <span className={Math.abs(restante) <= 0.01 ? 'mixto-ok' : 'mixto-falta'}>
          {restante === 0
            ? 'Suma exacta ✓'
            : Math.abs(restante) <= 0.01
              ? 'Suma exacta ✓ (ajuste de 1 centavo por conversión)'
              : restante > 0
                ? `Faltan ${fmtUsd(restante)} (${fmtBsDe(restante, tasa)})`
                : `Sobran ${fmtUsd(-restante)} (${fmtBsDe(-restante, tasa)})`}
        </span>
      </div>
      <div className="mixto-fila mixto-acciones">
        <button type="button" className="uperm-btn" disabled={ocupado} onClick={onVolver}>
          Volver
        </button>
        <button
          type="button"
          className="cobrar"
          disabled={ocupado || !listo}
          onClick={enviar}
        >
          {ocupado ? 'Cobrando…' : `Cobrar ${fmtUsd(total)} mixto`}
        </button>
      </div>
    </div>
  )
}
