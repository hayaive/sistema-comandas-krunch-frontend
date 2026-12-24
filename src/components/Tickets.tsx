import type { Cierre, Pedido } from '../data/types'
import { fmtBs, fmtPrecio, fmtUsd, hora } from '../lib/format'
import { LOGO_TICKET } from '../data/logoTicket'

/* Tickets (§8). Dos familias:
   - TicketCard: la tarjeta en pantalla del tablero de cocina (clases del
     prototipo aprobado: .ticket con borde dentado).
   - Los *Print: el papel térmico, monoespaciado, para la tickera. */

export function TicketCard({
  pedido,
  children,
}: {
  pedido: Pedido
  children?: React.ReactNode
}) {
  return (
    <article className="ticket enter">
      <div className="th">
        <b>KRUNCH · #{pedido.numeroDia}</b>
        <span className={`st ${pedido.estado === 'cobrar' || pedido.estado === 'pagado' ? 'listo' : ''}`}>
          {pedido.estado === 'cobrar'
            ? 'Listo'
            : pedido.estado === 'pagado'
              ? 'Pagado'
              : pedido.estado === 'anulado'
                ? 'Eliminado'
                : 'En cocina'}
        </span>
      </div>
      {pedido.referencia && (
        <p style={{ margin: '0 0 8px', fontSize: '1.02rem', fontWeight: 800 }}>
          Cliente: {pedido.referencia}
        </p>
      )}
      <ul>
        {pedido.items.map((i) => (
          <li key={i.id}>
            <span>
              {i.cantidad} × {i.nombrePlato}
              {i.nota ? <small style={{ display: 'block', opacity: 0.75 }}>↳ {i.nota}</small> : null}
            </span>
            <span>{fmtPrecio((i.precio ?? i.precioUsd) * i.cantidad, i.moneda ?? 'usd')}</span>
          </li>
        ))}
      </ul>
      {pedido.notaGeneral && (
        <p style={{ fontSize: '.8rem', margin: '0 0 8px' }}>Nota: {pedido.notaGeneral}</p>
      )}
      <div className="tt">
        <span>TOTAL</span>
        <span>{fmtUsd(pedido.totalUsd)}</span>
      </div>
      {pedido.totalBs !== null && pedido.totalBs !== undefined && (
        <div className="tt">
          <span>EN BOLÍVARES{pedido.tasaBcv ? ` (tasa ${pedido.tasaBcv})` : ''}</span>
          <span>{fmtBs(pedido.totalBs)}</span>
        </div>
      )}
      <div className="tm">
        <span>
          Pedido #{pedido.numeroDia} · {pedido.tomadoPorNombre}
        </span>
        <span>
          {pedido.editadoEl ? `Editado ${hora(pedido.editadoEl)} · ` : ''}
          {hora(pedido.creadoEl)}
        </span>
      </div>
      <p className="madeby">Hecho por Hayai</p>
      {children}
    </article>
  )
}

/* ---------------- Papel térmico ---------------- */

function CabeceraPrint({
  negocio,
  subtitulo,
  datos,
}: {
  negocio: string
  subtitulo: string
  /** Datos del negocio configurados en Admin (RIF, dirección…), si los hay. */
  datos?: string
}) {
  return (
    <div className="pt-head">
      <img className="pt-logo" src={LOGO_TICKET} alt={negocio} />
      <span style={{ letterSpacing: 0, textTransform: 'none' }}>Lunchería</span>
      {datos?.trim() && datos.trim().toLowerCase() !== 'puesto de comida' && datos.trim().toLowerCase() !== 'lunchería' ? (
        <span style={{ letterSpacing: 0, textTransform: 'none' }}>{datos.trim()}</span>
      ) : null}
      <span>{subtitulo}</span>
    </div>
  )
}

function LineasPedido({ pedido }: { pedido: Pedido }) {
  return (
    <>
      {pedido.items.map((i) => (
        <div key={i.id}>
          <div className="pt-row">
            <span>
              {i.cantidad} x {i.nombrePlato}
            </span>
            <span>{fmtPrecio((i.precio ?? i.precioUsd) * i.cantidad, i.moneda ?? 'usd')}</span>
          </div>
          {i.nota && <div className="pt-nota">↳ {i.nota}</div>}
        </div>
      ))}
      {pedido.notaGeneral && <div className="pt-nota">Nota: {pedido.notaGeneral}</div>}
    </>
  )
}

export function ComandaPrint({
  pedido,
  negocio,
  datos,
}: {
  pedido: Pedido
  negocio: string
  datos?: string
}) {
  return (
    <div>
      <CabeceraPrint negocio={negocio} subtitulo="RECIBO" datos={datos} />
      {pedido.referencia && <div className="pt-total">CLIENTE: {pedido.referencia.toUpperCase()}</div>}
      <div className="pt-sep" />
      <LineasPedido pedido={pedido} />
      <div className="pt-sep" />
      <div className="pt-row pt-total">
        <span>TOTAL</span>
        <span>{fmtUsd(pedido.totalUsd)}</span>
      </div>
      {pedido.totalBs !== null && pedido.totalBs !== undefined && (
        <div className="pt-row">
          <span>En bolívares{pedido.tasaBcv ? ` (tasa ${pedido.tasaBcv})` : ''}</span>
          <span>{fmtBs(pedido.totalBs)}</span>
        </div>
      )}
      <div className="pt-foot">
        Pedido #{pedido.numeroDia} · {pedido.tomadoPorNombre} · {hora(pedido.creadoEl)}
        {pedido.editadoEl ? ` · EDITADO ${hora(pedido.editadoEl)}` : ''}
      </div>
      <div className="pt-firma">Hecho por Hayai</div>
    </div>
  )
}

export function CobroPrint({
  pedido,
  negocio,
  datos,
  metodoNombre,
  montoBs,
  tasaBcv,
  recibidoUsd,
  recibidoBs,
  vueltoUsd,
  vueltoBs,
  cobradoEl,
}: {
  pedido: Pedido
  negocio: string
  datos?: string
  metodoNombre: string
  montoBs: number | null
  tasaBcv: number
  /** Lo que entregó el cliente (antes el ticket no lo mostraba). */
  recibidoUsd?: number | null
  recibidoBs?: number | null
  vueltoUsd?: number | null
  vueltoBs?: number | null
  /** Hora del COBRO (antes salía la de creación del pedido). */
  cobradoEl?: string | null
}) {
  return (
    <div>
      <CabeceraPrint negocio={negocio} subtitulo="TICKET DE COBRO" datos={datos} />
      {pedido.referencia && <div className="pt-total">CLIENTE: {pedido.referencia.toUpperCase()}</div>}
      <div className="pt-sep" />
      <LineasPedido pedido={pedido} />
      <div className="pt-sep" />
      <div className="pt-row pt-total">
        <span>TOTAL</span>
        <span>{fmtUsd(pedido.totalUsd)}</span>
      </div>
      <div className="pt-row">
        <span>Método</span>
        <span>{metodoNombre}</span>
      </div>
      {recibidoUsd !== null && recibidoUsd !== undefined && (
        <div className="pt-row">
          <span>Recibido</span>
          <span>
            {fmtUsd(recibidoUsd)}
            {recibidoBs ? ` (${fmtBs(recibidoBs)})` : ''}
          </span>
        </div>
      )}
      {vueltoUsd !== null && vueltoUsd !== undefined && vueltoUsd > 0 && (
        <div className="pt-row pt-total">
          <span>VUELTO</span>
          <span>
            {fmtUsd(vueltoUsd)}
            {vueltoBs ? ` (${fmtBs(vueltoBs)})` : ''}
          </span>
        </div>
      )}
      {montoBs !== null && (
        <>
          <div className="pt-row">
            <span>En bolívares</span>
            <span>{fmtBs(montoBs)}</span>
          </div>
          <div className="pt-row">
            <span>Tasa BCV</span>
            <span>{fmtBs(tasaBcv).replace('Bs ', '')} Bs/$</span>
          </div>
        </>
      )}
      <div className="pt-foot">
        Pedido #{pedido.numeroDia} · Cobrado {hora(cobradoEl ?? pedido.cobradoEl ?? pedido.creadoEl)}
      </div>
      <div className="pt-firma">Hecho por Hayai · ¡Gracias por su compra!</div>
    </div>
  )
}

export function CierrePrint({
  cierre,
  negocio,
  datos,
}: {
  cierre: Cierre
  negocio: string
  datos?: string
}) {
  return (
    <div>
      <CabeceraPrint negocio={negocio} subtitulo={`CIERRE DEL DÍA · ${cierre.fecha}`} datos={datos} />
      <div className="pt-sep" />
      <div className="pt-row pt-total">
        <span>TOTAL VENDIDO</span>
        <span>{fmtUsd(cierre.totalUsd)}</span>
      </div>
      <div className="pt-row">
        <span>Pedidos cobrados</span>
        <span>{cierre.numPedidos}</span>
      </div>
      <div className="pt-row">
        <span>Ticket promedio</span>
        <span>{fmtUsd(cierre.ticketPromedio)}</span>
      </div>
      <div className="pt-sep" />
      <div style={{ fontWeight: 700, marginBottom: 2 }}>DESGLOSE POR MÉTODO</div>
      {cierre.desgloseMetodos.map((d) => (
        <div className="pt-row" key={d.metodo}>
          <span>
            {d.metodo} ({d.cantidad})
          </span>
          {/* Nunca negativo en papel, aunque un cierre viejo lo traiga. */}
          <span>{fmtUsd(Math.max(0, d.montoUsd))}</span>
        </div>
      ))}
      <div className="pt-foot">Cerrado por {cierre.cerradoPor}</div>
      <div className="pt-firma">Hecho por Hayai</div>
    </div>
  )
}
