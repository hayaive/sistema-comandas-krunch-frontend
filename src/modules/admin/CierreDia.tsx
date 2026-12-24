import { useMemo, useState } from 'react'
import { useDb } from '../../data/store'
import { cerrarDia } from '../../data/actions'
import type { Cierre } from '../../data/types'
import { fechaHora, fmtBs, fmtBsDe, fmtUsd, hora, resumenNeto } from '../../lib/format'
import { usePrint } from '../../components/print'
import { CierrePrint } from '../../components/Tickets'
import { SubTabs } from '../../components/SubTabs'
import { confeti, useAccion } from '../../components/Toast'

/* ADMIN · Cierre del día (§6.4): vive en Admin, no en Caja (corrección de
   Elis 2026-12-10). Lo ve y lo hace quien tenga el permiso «cierre»
   — el admin, o el usuario al que se le dé ese permiso. */
export function CierreDia() {
  const db = useDb()
  const { printManual } = usePrint()
  const { ocupado, run } = useAccion()
  const [cierreObj, setCierreHecho] = useState<Cierre | null>(null)
  // Confirmación antes de cerrar (auditoría 2026-12-24): era un solo clic
  // y un día sin ventas ($0) ni siquiera se podía cerrar.
  const [confirmando, setConfirmando] = useState(false)
  const [buscaCierre, setBuscaCierre] = useState('')
  const [tab, setTab] = useState<'dia' | 'historial'>('dia')
  const cierresFiltrados = db.cierres.filter((c) => {
    const q = buscaCierre.trim().toLowerCase()
    const texto = `#${c.jornada} ${c.fecha} ${c.cerradoPor} ${c.desgloseMetodos.map((d) => d.metodo).join(' ')}`.toLowerCase()
    return !q || texto.includes(q)
  })

  // La API ya devuelve solo los cobros de la jornada abierta.
  const pagosHoy = db.pagos
  // NETO (recibido − vuelto) y pedidos ÚNICOS, igual que el cierre que
  // congela la API: antes esta pantalla sumaba bruto y contaba cada parte
  // de un mixto como un pedido (hallazgos 1 y 3 en su cara visual).
  const neto = useMemo(() => resumenNeto(pagosHoy), [pagosHoy])
  const totalDia = neto.totalUsd
  const promedio = neto.ticketPromedio
  const desglose = neto.desglose
  const maxMetodo = Math.max(1, ...desglose.map((d) => d.montoUsd))

  return (
    <>
  
    <div className="subview on cierre-view">
      <SubTabs
        label="Cierre del día"
        tabs={[
          { id: 'dia', nombre: 'Cierre del día' },
          { id: 'historial', nombre: 'Historial de cierres', badge: db.cierres.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'dia' && (
      <>
      <div className="kpis">
        <div className="kpi hl">
          <small>Total vendido (neto)</small>
          <b>{fmtUsd(totalDia)}</b>
          <span>
            {fmtBsDe(totalDia, db.config.tasaBcv)}
            {neto.vueltoUsd > 0 ? ` · vuelto devuelto ${fmtUsd(neto.vueltoUsd)}` : ''}
          </span>
        </div>
        <div className="kpi">
          <small>Pedidos cobrados</small>
          <b>{neto.numPedidos}</b>
          <span>{neto.numCobros} cobro{neto.numCobros === 1 ? '' : 's'} del día de hoy</span>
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
                {d.montoBs > 0 && <small style={{ display: 'block', color: 'var(--mut)' }}>{fmtBs(d.montoBs)}</small>}
              </span>
            </div>
          ))}
          {desglose.length === 0 && <p className="cfg-note">Sin cobros todavía: el desglose aparecerá aquí.</p>}
          {desglose.length > 0 && <p className="cfg-note">Neto por método: lo recibido menos el vuelto devuelto.</p>}
        </div>
      </div>
      <div className="cardbox cierre-accion">
        <h3>Cerrar el día</h3>
        <p className="cfg-note" style={{ marginTop: 0 }}>
          {neto.numPedidos} pedido{neto.numPedidos === 1 ? '' : 's'} · {fmtUsd(totalDia)} netos listos para el cierre.
        </p>
        <button
          className="send"
          disabled={ocupado}
          onClick={() => setConfirmando(true)}
        >
          Cerrar el día e imprimir cierre
        </button>
        <p className="cfg-note">
          Al cerrar, el día queda bloqueado en el historial del Admin y arranca una jornada nueva.
          {pagosHoy.length === 0 && ' Hoy no hubo cobros: igual se puede cerrar la jornada en $0.'}
        </p>
      </div>
      </div>
      </>
      )}
      {tab === 'historial' && (
      <div className="cardbox fill">
        <h3>Historial de cierres</h3>
        <div className="adm-tools">
          <input type="search" placeholder="Buscar por n.º de jornada, fecha o quién cerró…" value={buscaCierre} onChange={(e) => setBuscaCierre(e.target.value)} />
        </div>
        <div className="box-scroll">
          <table>
            <thead>
              <tr>
                <th># Jornada</th>
                <th>Fecha y hora del cierre</th>
                <th className="r">Total</th>
                <th className="r">Pedidos</th>
                <th className="r">Ticket prom.</th>
                <th>Cerró</th>
                <th>Por método</th>
              </tr>
            </thead>
            <tbody>
              {cierresFiltrados.map((c) => (
                <tr key={c.id}>
                  <td>#{c.jornada}</td>
                  <td>{fechaHora(c.creadoEl)}</td>
                  <td className="r"><b>{fmtUsd(c.totalUsd)}</b></td>
                  <td className="r">{c.numPedidos}</td>
                  <td className="r">{fmtUsd(c.ticketPromedio)}</td>
                  <td>{c.cerradoPor}</td>
                  <td>{c.desgloseMetodos.map((d) => `${d.metodo}: ${fmtUsd(Math.max(0, d.montoUsd))}`).join(' · ')}</td>
                </tr>
              ))}
              {cierresFiltrados.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--mut)' }}>
                    {db.cierres.length === 0 ? 'Aún no se ha cerrado ningún día.' : 'Ningún cierre coincide con la búsqueda.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="cfg-note">
          Los días cerrados se consultan, no se editan.
          {db.cierres.length >= 100 ? ' Se muestran los últimos 100 cierres.' : ''}
        </p>
      </div>
      )}
    </div>
  {confirmando && (
    <div className="veil on vuelto-veil" role="alertdialog" aria-modal="true" aria-label="Confirmar cierre del día">
      <div className="vuelto-dialogo">
        <h3>¿Cerrar el día?</h3>
        <p>
          {neto.numPedidos} pedido{neto.numPedidos === 1 ? '' : 's'} cobrado{neto.numPedidos === 1 ? '' : 's'} ·{' '}
          {fmtUsd(totalDia)} netos ({fmtBsDe(totalDia, db.config.tasaBcv)}).
          {pagosHoy.length === 0 && ' La jornada se cerrará en $0, sin ventas.'}
        </p>
        {db.pedidos.some((x) => x.estado === 'cocina' || x.estado === 'cobrar') && (
          <p>
            Ojo: todavía hay pedidos sin cobrar (en cocina o por cobrar). Al cerrar, la jornada
            nueva arranca y esos pedidos quedan fuera de este cierre.
          </p>
        )}
        <p>El día queda bloqueado en el historial y arranca una jornada nueva. No se puede deshacer.</p>
        <div className="vuelto-acciones">
          <button type="button" className="uperm-btn" disabled={ocupado} onClick={() => setConfirmando(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className="cobrar"
            disabled={ocupado}
            onClick={async () => {
              const c = await run(cerrarDia)
              if (!c) return
              setConfirmando(false)
              printManual(<CierrePrint cierre={c} negocio={db.config.nombreNegocio} datos={db.config.datosTicket} />)
              setCierreHecho(c)
              confeti()
            }}
          >
            {ocupado ? 'Cerrando…' : 'Sí, cerrar el día'}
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
    </>
  )
}
