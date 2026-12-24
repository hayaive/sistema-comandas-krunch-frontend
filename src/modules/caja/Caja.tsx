import { useEffect, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { cobrarMixto, cobrarPedido, marcarListo, tienePermiso } from '../../data/actions'
import type { Pedido, Usuario } from '../../data/types'
import { AnularModal } from '../../components/AnularModal'
import { Mesero } from '../mesero/Mesero'
import { aBs, aUsd, fmtBs, fmtBsDe, fmtInput, fmtUsd, hora, parseMonto, redondea } from '../../lib/format'
import { usePrint } from '../../components/print'
import { CobroPrint, ComandaPrint, TicketCard } from '../../components/Tickets'
import { useAccion, useToast } from '../../components/Toast'

/* CAJA (§6.2–6.3): En cocina · Por cobrar. El cierre del día vive en
   Admin (corrección de Elis 2026-12-10): lo hace el admin o quien tenga
   el permiso «cierre», no el cajero de turno.
   Cada pestaña exige su permiso; sin permiso, ni aparece. */
type Sub = 'cocina' | 'ventas'

/* Monto escrito por el cajero: decimales libres, coma o punto, con o sin
   miles («1.000,50» = «1000.50» = «1.234» miles). Ver lib/format. */

export function Caja({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const { print, imprimeAqui } = usePrint()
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

  // Auditoría 2026-12-24: los modales guardan el ID y leen el pedido VIVO
  // del store (que se refresca por sondeo). Antes guardaban el objeto tal
  // cual al abrir: si otro equipo editaba/cobraba/eliminaba la comanda, el
  // modal seguía mostrando —y cobrando— la foto vieja.
  const [aCobrarId, setACobrarId] = useState<string | null>(null)
  const [aEditarId, setAEditarId] = useState<string | null>(null)
  const [aAnularId, setAAnularId] = useState<string | null>(null)
  const vivo = (id: string | null, estados: Pedido['estado'][]) =>
    id ? (db.pedidos.find((x) => x.id === id && estados.includes(x.estado)) ?? null) : null
  const aCobrar = vivo(aCobrarId, ['cobrar'])
  const aEditar = vivo(aEditarId, ['cocina'])
  const aAnular = vivo(aAnularId, ['cocina', 'cobrar'])
  // Mientras ESTE equipo cobra, el pedido pasa a «pagado» en el store antes
  // de cerrar el modal: sin esta guarda saltaría el aviso de «otro equipo».
  const cobrandoRef = useRef(false)
  const [cobradoOk, setCobradoOk] = useState<{
    pedido: Pedido
    metodo: string
    montoBs: number | null
    tasa: number
    vueltoUsd: number | null
    vueltoBs: number | null
    recibidoUsd: number
    recibidoBs: number | null
    cobradoEl: string
  } | null>(null)
  const [mixto, setMixto] = useState<{ metodoId: string; monto: string }[] | null>(null)
  const [metodoSel, setMetodoSel] = useState('')
  // Monto recibido en el cobro simple (en la moneda del método); null = precargado con el total.
  const [recibido, setRecibido] = useState<string | null>(null)
  // Alerta de excedente (Elis 2026-12-14): cobrar de más exige confirmar el vuelto.
  const [confirmarVuelto, setConfirmarVuelto] = useState<{ excedenteUsd: number; ejecutar: () => void } | null>(null)

  // Si el pedido abierto ya no está vivo (lo cobraron/eliminaron en otro
  // equipo), el modal se cierra solo con aviso en vez de cobrar un fantasma.
  useEffect(() => {
    if (aCobrarId && !aCobrar && !cobrandoRef.current) {
      setACobrarId(null)
      setMixto(null)
      setRecibido(null)
      toast('Ese pedido ya no está por cobrar (¿lo cobraron en otro equipo?)')
    }
    if (aEditarId && !aEditar) {
      setAEditarId(null)
      toast('Ese pedido ya no está en cocina (¿lo movieron en otro equipo?)')
    }
    if (aAnularId && !aAnular) setAAnularId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aCobrarId, aCobrar, aEditarId, aEditar, aAnularId, aAnular])


  // Editar = la misma pantalla del Mesero, precargada con la comanda.
  // Solo En cocina (Elis 2026-12-24): ya en Por cobrar no se edita, solo Eliminar/Cobrar.
  if (aEditar) {
    return (
      <Mesero
        usuario={usuario}
        editando={aEditar}
        onTerminar={(nuevo) => {
          setAEditarId(null)
          if (!nuevo) return
          toast(`Pedido #${nuevo.numeroDia} editado`)
          // Cocina recibe la versión corregida (como al enviar: se imprime sola)
          if (nuevo.estado === 'cocina') print(<ComandaPrint pedido={nuevo} negocio={db.config.nombreNegocio} datos={db.config.datosTicket} />)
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
        {visibles.map((s) => {
          // Conteo flotante en cada pestaña (Elis 2026-12-14): sin él, el
          // badge de Caja en la barra inferior obligaba a adivinar dónde
          // estaba el pendiente. La suma de ambos = badge de la tabbar.
          const conteo = s.id === 'cocina' ? enCocina.length : porCobrar.length
          return (
            <button key={s.id} className={activa === s.id ? 'on' : ''} onClick={() => setSub(s.id)}>
              {s.nombre}
              {conteo > 0 && <span className="bdg">{conteo}</span>}
            </button>
          )
        })}
      </div>

      {activa === 'cocina' && (
        <div className="subview on">
          <div className="khead">
            <h3>Comandas en cocina</h3>
            <span className="pill">{enCocina.length} activas</span>
            <span className="demo-note">
              Cada pedido se imprime automáticamente en la caja (equipo con la impresora). Esto es la misma comanda, en pantalla.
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
                  disabled={!imprimeAqui}
                  onClick={() => print(<ComandaPrint pedido={p} negocio={db.config.nombreNegocio} datos={db.config.datosTicket} />)}
                >
                  {imprimeAqui ? 'Reimprimir comanda' : 'Se imprime en caja'}
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="act" onClick={() => setAEditarId(p.id)}>
                    Editar
                  </button>
                  <button className="act danger" onClick={() => setAAnularId(p.id)}>Eliminar</button>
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
                    <button className="uperm-btn danger" onClick={() => setAAnularId(p.id)}>Eliminar</button>
                    <button
                  className="cobrar"
                  onClick={() => {
                    setMixto(null)
                    setRecibido(null)
                    setACobrarId(p.id)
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
                          {pg.vueltoUsd !== null && pg.vueltoUsd > 0 && (
                            <div className="vuelto-nota">
                              vuelto {fmtUsd(pg.vueltoUsd)}
                              {pg.vueltoBs ? ` (${fmtBs(pg.vueltoBs)})` : ''}
                            </div>
                          )}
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

      {aAnular && <AnularModal pedido={aAnular} usuario={usuario} onClose={() => setAAnularId(null)} />}

      {aCobrar && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setACobrarId(null)}>
          <div>
            <button
              type="button"
              className="volver-btn"
              disabled={ocupado}
              onClick={() => {
                setMixto(null)
                setRecibido(null)
                setACobrarId(null)
              }}
            >
              ← Volver a por cobrar
            </button>
            <TicketCard pedido={aCobrar} />
            {!mixto ? (
              <>
                {(() => {
                  const activos = db.metodos.filter((m) => m.activo)
                  const elegido = activos.find((m) => m.id === metodoSel) ?? activos[0]
                  const tasa = db.config.tasaBcv
                  const total = aCobrar.totalUsd
                  const enBs = elegido?.moneda === 'bs'
                  // Regla de Elis (2026-12-14): se descuenta lo pagado; si el
                  // recibido es menor que el total NO se procesa; si es mayor,
                  // se cobra con alerta del excedente (vuelto).
                  const valorTxt = recibido ?? fmtInput(enBs ? aBs(total, tasa) : total)
                  const recibidoNum = parseMonto(valorTxt)
                  const recibidoUsd = enBs ? aUsd(recibidoNum, tasa) : recibidoNum
                  const dif = redondea(recibidoUsd - total)
                  // Cortesía $0 (auditoría 2026-12-24): un pedido de total
                  // $0 se registra cobrando $0; antes el botón exigía un
                  // monto > 0 y la cortesía quedaba trabada en Por cobrar.
                  const esCortesia = total <= 0
                  const puedeCobrar =
                    !!elegido && dif >= 0 && (esCortesia ? recibidoNum >= 0 : recibidoNum > 0)
                  const ejecutarCobro = async () => {
                    if (!elegido) return
                    cobrandoRef.current = true
                    const pedido = aCobrar
                    // En Bs se envían los bolívares REALES recibidos
                    // (montoBs), no solo su conversión a $ (hallazgo 4).
                    const r = await run(() =>
                      cobrarPedido(pedido.id, elegido.id, recibidoUsd, enBs ? recibidoNum : undefined),
                    )
                    if (!r?.length) { cobrandoRef.current = false; return }
                    cobrandoRef.current = false
                    setCobradoOk({
                      pedido,
                      metodo: r[0].metodoNombre,
                      montoBs: r[0].montoBs,
                      tasa: r[0].tasaBcv,
                      vueltoUsd: r[0].vueltoUsd,
                      vueltoBs: r[0].vueltoBs,
                      recibidoUsd: r[0].montoUsd,
                      recibidoBs: r[0].montoBs,
                      cobradoEl: r[0].creadoEl,
                    })
                    setACobrarId(null)
                  }
                  return (
                    <div className="cobrar-form">
                      <label>
                        Método de pago
                        <select
                          value={elegido?.id ?? ''}
                          disabled={ocupado || !activos.length}
                          onChange={(e) => {
                            setMetodoSel(e.target.value)
                            setRecibido(null)
                          }}
                        >
                          {activos.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nombre} · {m.moneda === 'bs' ? fmtBsDe(total, tasa) : fmtUsd(total)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {enBs ? 'Monto recibido (Bs)' : 'Monto recibido ($)'}
                        <input
                          type="text"
                          inputMode="decimal"
                          pattern="[0-9., ]*"
                          aria-label={enBs ? 'Monto recibido en bolívares' : 'Monto recibido en dólares'}
                          value={valorTxt}
                          disabled={ocupado || !elegido}
                          onChange={(e) => setRecibido(e.target.value)}
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                      {esCortesia && (
                        <span className="mixto-equiv">
                          Pedido de cortesía: se registra en $0, sin pago del cliente.
                        </span>
                      )}
                      {recibidoNum > 0 && (
                        <span className="mixto-equiv">
                          {enBs ? `≈ ${fmtUsd(recibidoUsd)}` : `≈ ${fmtBsDe(recibidoNum, tasa)}`}
                        </span>
                      )}
                      <div
                        className={`cobro-estado ${dif < 0 ? 'falta' : dif > 0 ? 'excedente' : 'exacto'}`}
                        role="status"
                      >
                        {dif < 0
                          ? `Restante ${fmtUsd(-dif)} (${fmtBsDe(-dif, tasa)}) — falta para completar el total`
                          : dif > 0
                            ? `Excedente / vuelto ${fmtUsd(dif)} (${fmtBsDe(dif, tasa)})`
                            : 'Monto exacto ✓'}
                      </div>
                      <button
                        type="button"
                        className="send ready"
                        disabled={ocupado || !puedeCobrar}
                        onClick={() => {
                          if (dif > 0) {
                            setConfirmarVuelto({ excedenteUsd: dif, ejecutar: () => void ejecutarCobro() })
                          } else {
                            void ejecutarCobro()
                          }
                        }}
                      >
                        {ocupado
                          ? 'Cobrando…'
                          : esCortesia
                            ? 'Registrar cortesía $0'
                            : `Cobrar ${enBs ? fmtBsDe(total, tasa) : fmtUsd(total)}`}
                      </button>
                      {!esCortesia && (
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
                      )}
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
                onCobrar={(partes, excedenteUsd) => {
                  const ejecutar = async () => {
                    cobrandoRef.current = true
                    const pedido = aCobrar
                    const r = await run(() => cobrarMixto(pedido.id, partes))
                    if (!r?.length) { cobrandoRef.current = false; return }
                    cobrandoRef.current = false
                    const bs = r.reduce((a, x) => a + (x.montoBs ?? 0), 0)
                    const vuelto = r.reduce((a, x) => a + (x.vueltoUsd ?? 0), 0)
                    const vueltoBs = r.reduce((a, x) => a + (x.vueltoBs ?? 0), 0)
                    setCobradoOk({
                      pedido,
                      metodo: `Pago mixto (${r.map((x) => `${x.metodoNombre} ${fmtUsd(x.montoUsd)}`).join(' + ')})`,
                      montoBs: bs > 0 ? bs : null,
                      tasa: r[0].tasaBcv,
                      vueltoUsd: vuelto > 0 ? redondea(vuelto) : null,
                      vueltoBs: vueltoBs > 0 ? redondea(vueltoBs) : null,
                      recibidoUsd: redondea(r.reduce((a, x) => a + x.montoUsd, 0)),
                      recibidoBs: bs > 0 ? redondea(bs) : null,
                      cobradoEl: r[0].creadoEl,
                    })
                    setMixto(null)
                    setACobrarId(null)
                  }
                  if (excedenteUsd > 0) {
                    setConfirmarVuelto({ excedenteUsd, ejecutar: () => void ejecutar() })
                  } else {
                    void ejecutar()
                  }
                }}
              />
            )}
          </div>
        </div>
      )}

      {confirmarVuelto && (
        <div className="veil on vuelto-veil" role="alertdialog" aria-modal="true" aria-label="Excedente: entregar vuelto">
          <div className="vuelto-dialogo">
            <h3>
              Excedente de {fmtUsd(confirmarVuelto.excedenteUsd)} (
              {fmtBsDe(confirmarVuelto.excedenteUsd, db.config.tasaBcv)})
            </h3>
            <p>Entregar vuelto al cliente.</p>
            <div className="vuelto-acciones">
              <button
                type="button"
                className="uperm-btn"
                disabled={ocupado}
                onClick={() => setConfirmarVuelto(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="cobrar"
                disabled={ocupado}
                onClick={() => {
                  const ejecutar = confirmarVuelto.ejecutar
                  setConfirmarVuelto(null)
                  ejecutar()
                }}
              >
                Confirmar cobro
              </button>
            </div>
          </div>
        </div>
      )}

      {cobradoOk && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setCobradoOk(null)}>
          <div>
            <TicketCard pedido={{ ...cobradoOk.pedido, estado: 'pagado' }} />
            <p className="under">
              Cobrado con {cobradoOk.metodo} ✓ — ya está en el registro de ventas.
              {cobradoOk.vueltoUsd !== null && cobradoOk.vueltoUsd > 0 && (
                <>
                  <br />
                  Vuelto entregado: {fmtUsd(cobradoOk.vueltoUsd)} ({cobradoOk.vueltoBs !== null ? fmtBs(cobradoOk.vueltoBs) : fmtBsDe(cobradoOk.vueltoUsd, cobradoOk.tasa)})
                </>
              )}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
              <button
                className="cobrar"
                style={{ padding: '11px 18px' }}
                disabled={!imprimeAqui}
                onClick={() =>
                  print(
                    <CobroPrint
                      pedido={cobradoOk.pedido}
                      negocio={db.config.nombreNegocio}
                      datos={db.config.datosTicket}
                      metodoNombre={cobradoOk.metodo}
                      montoBs={cobradoOk.montoBs}
                      tasaBcv={cobradoOk.tasa}
                      recibidoUsd={cobradoOk.recibidoUsd}
                      recibidoBs={cobradoOk.recibidoBs}
                      vueltoUsd={cobradoOk.vueltoUsd}
                      vueltoBs={cobradoOk.vueltoBs}
                      cobradoEl={cobradoOk.cobradoEl}
                    />,
                  )
                }
              >
                {imprimeAqui ? 'Imprimir ticket del cliente' : 'Ticket: se imprime en caja'}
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
    a $ con la tasa vigente. Regla de Elis (2026-12-14): si la suma recibida
    es menor que el total no se procesa; si es mayor, se cobra y el
    excedente es el vuelto (con alerta antes de procesar). */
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
  onCobrar: (
    partes: { metodoId: string; montoUsd: number; montoBs?: number }[],
    excedenteUsd: number,
  ) => void
}) {
  const num = parseMonto
  const metodoDe = (id: string) => metodos.find((m) => m.id === id)
  const usdDe = (p: { metodoId: string; monto: string }) =>
    metodoDe(p.metodoId)?.moneda === 'bs' ? aUsd(num(p.monto), tasa) : num(p.monto)
  const suma = redondea(partes.reduce((a, p) => a + usdDe(p), 0))
  const restante = redondea(total - suma)
  const excedente = restante < 0 ? -restante : 0
  // Se envía lo recibido REAL (sin recortar al total): la API acepta
  // suma >= total y registra el vuelto.
  const listo =
    partes.length >= 2 &&
    partes.every((p) => p.metodoId && num(p.monto) > 0) &&
    restante <= 0
  const enviar = () => {
    // Cada parte en Bs lleva sus bolívares REALES (montoBs): la conversión
    // a $ sola perdía centavos al reconstruirlos la API (hallazgo 4).
    const lista = partes.map((p) => ({
      metodoId: p.metodoId,
      montoUsd: usdDe(p),
      ...(metodoDe(p.metodoId)?.moneda === 'bs' ? { montoBs: num(p.monto) } : {}),
    }))
    onCobrar(lista, excedente)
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
        // «Pagar el resto» (Elis 2026-12-14): lo que falta sin contar esta
        // fila, para autocompletarla y dejar la suma exacta.
        const faltaSinEsta = redondea(total - (suma - usdDe(p)))
        const pagarElResto = () => {
          let monto: number
          if (enBs) {
            monto = aBs(faltaSinEsta, tasa)
            // Que al convertir de vuelta no falte ni un centavo.
            while (aUsd(monto, tasa) < faltaSinEsta) monto = redondea(monto + 0.01)
          } else {
            monto = faltaSinEsta
          }
          setPartes(partes.map((x, j) => (j === i ? { ...x, monto: fmtInput(monto) } : x)))
        }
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
                pattern="[0-9., ]*"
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
            <div className="mixto-pie">
              {faltaSinEsta > 0 && (
                <button type="button" className="mixto-resto" onClick={pagarElResto}>
                  Pagar el resto ({enBs ? fmtBsDe(faltaSinEsta, tasa) : fmtUsd(faltaSinEsta)})
                </button>
              )}
              {valor > 0 && (
                <span className="mixto-equiv">
                  {enBs ? `≈ ${fmtUsd(aUsd(valor, tasa))}` : `≈ ${fmtBsDe(valor, tasa)}`}
                </span>
              )}
            </div>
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
        <span className={restante > 0 ? 'mixto-falta' : excedente > 0 ? 'mixto-excedente' : 'mixto-ok'}>
          {restante > 0
            ? `Restante ${fmtUsd(restante)} (${fmtBsDe(restante, tasa)})`
            : excedente > 0
              ? `Excedente / vuelto ${fmtUsd(excedente)} (${fmtBsDe(excedente, tasa)})`
              : 'Suma exacta ✓'}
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
