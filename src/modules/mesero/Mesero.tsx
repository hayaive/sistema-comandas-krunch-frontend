import { useEffect, useMemo, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { enviarPedido, type CartLinea } from '../../data/actions'
import type { Plato, Usuario } from '../../data/types'
import { fmtBsDe, fmtUsd } from '../../lib/format'
import { usePrint } from '../../components/print'
import { ComandaPrint, TicketCard } from '../../components/Tickets'
import { useToast } from '../../components/Toast'
import { IconArrow, IconFlame, IconPlus, IconSearch } from '../../components/icons'

/* MESERO · Toma de pedidos (§6.1). Sin cifras del negocio (§7.8):
   el héroe solo muestra pedidos en curso, nunca ventas. */

interface Linea extends CartLinea {
  key: string
}

function useCountUp(valor: number): number {
  const [shown, setShown] = useState(valor)
  const prev = useRef(valor)
  useEffect(() => {
    const from = prev.current
    const to = valor
    prev.current = valor
    if (from === to) return
    const t0 = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 320)
      setShown(from + (to - from) * k)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [valor])
  return shown
}

/** El plato «vuela» a la comanda (§10: movimiento parte del producto). */
function vuelaAlCarrito(img: HTMLImageElement | null) {
  if (!img) return
  const origen = img.getBoundingClientRect()
  const destino = (document.querySelector('.cart') ?? document.querySelector('.cartbar'))?.getBoundingClientRect()
  if (!destino) return
  const clon = document.createElement('div')
  clon.className = 'flytile'
  clon.style.left = `${origen.left}px`
  clon.style.top = `${origen.top}px`
  clon.style.width = `${origen.width}px`
  clon.style.height = `${origen.height}px`
  clon.innerHTML = `<img src="${img.src}" alt="">`
  document.body.appendChild(clon)
  clon.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      {
        transform: `translate(${destino.left + destino.width / 2 - (origen.left + origen.width / 2)}px, ${destino.top - origen.top}px) scale(.18)`,
        opacity: 0.6,
      },
    ],
    { duration: 480, easing: 'cubic-bezier(.3,.7,.3,1)' },
  ).onfinish = () => clon.remove()
}

export function Mesero({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const print = usePrint()
  const toast = useToast()
  const [catActiva, setCatActiva] = useState<string>('todo')
  const [busca, setBusca] = useState('')
  const [lineas, setLineas] = useState<Linea[]>([])
  const [referencia, setReferencia] = useState('')
  const [notaGeneral, setNotaGeneral] = useState('')
  const [hojaAbierta, setHojaAbierta] = useState(false)
  const [confirmado, setConfirmado] = useState<string | null>(null)
  const cartRef = useRef<HTMLElement>(null)

  const tasa = db.config.tasaBcv
  const categorias = [...db.categorias].sort((a, b) => a.orden - b.orden)
  const disponibles = db.platos.filter((p) => p.disponible)
  const fotoCategoria = (catId: string) =>
    disponibles.find((p) => p.categoriaId === catId)?.fotoUrl ?? db.platos.find((p) => p.categoriaId === catId)?.fotoUrl

  const visibles = disponibles.filter(
    (p) =>
      (catActiva === 'todo' || p.categoriaId === catActiva) &&
      p.nombre.toLowerCase().includes(busca.trim().toLowerCase()),
  )

  const total = lineas.reduce((s, l) => {
    const p = db.platos.find((x) => x.id === l.platoId)
    return s + (p ? p.precioUsd * l.cantidad : 0)
  }, 0)
  const totalAnimado = useCountUp(total)
  const numItems = lineas.reduce((s, l) => s + l.cantidad, 0)

  const enCocina = db.pedidos.filter((p) => p.jornada === db.config.jornadaActual && p.estado === 'cocina').length
  const porCobrar = db.pedidos.filter((p) => p.jornada === db.config.jornadaActual && p.estado === 'cobrar').length

  const agregar = (plato: Plato, ev: React.MouseEvent) => {
    const card = (ev.currentTarget as HTMLElement).closest('.dish')
    vuelaAlCarrito(card?.querySelector('img') ?? null)
    setLineas((ls) => {
      const i = ls.findIndex((l) => l.platoId === plato.id && l.nota === '')
      if (i >= 0) {
        const copia = [...ls]
        copia[i] = { ...copia[i], cantidad: copia[i].cantidad + 1 }
        return copia
      }
      return [...ls, { key: `${plato.id}-${Date.now()}`, platoId: plato.id, cantidad: 1, nota: '' }]
    })
    cartRef.current?.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }],
      { duration: 300 },
    )
  }

  const cambiarCantidad = (key: string, delta: number) =>
    setLineas((ls) =>
      ls
        .map((l) => (l.key === key ? { ...l, cantidad: l.cantidad + delta } : l))
        .filter((l) => l.cantidad > 0),
    )

  const enviar = () => {
    if (!lineas.length) return
    const pedido = enviarPedido(db, usuario, lineas, referencia, notaGeneral)
    print(<ComandaPrint pedido={pedido} negocio={db.config.nombreNegocio} />)
    setConfirmado(pedido.id)
    setLineas([])
    setReferencia('')
    setNotaGeneral('')
    setHojaAbierta(false)
  }

  const pedidoConfirmado = confirmado ? db.pedidos.find((p) => p.id === confirmado) : null

  const comanda = (
    <>
      <h3>
        Comanda actual
        <button className="x-sheet" aria-label="Cerrar" onClick={() => setHojaAbierta(false)}>
          ×
        </button>
      </h3>
      <input
        className="who"
        placeholder="Nombre o N.º de pedido (ej.: Mesa 2 · Ana)"
        value={referencia}
        onChange={(e) => setReferencia(e.target.value)}
      />
      <div className="cart-items">
        {lineas.length === 0 && <p className="empty-cart">Toca un plato para agregarlo.</p>}
        {lineas.map((l) => {
          const p = db.platos.find((x) => x.id === l.platoId)!
          return (
            <div className="citem" key={l.key}>
              <img className="th" src={p.fotoUrl} alt="" />
              <div className="nm">
                {p.nombre}
                <small>{fmtUsd(p.precioUsd)} c/u</small>
              </div>
              <span className="qty">
                <button onClick={() => cambiarCantidad(l.key, -1)} aria-label="Quitar uno">−</button>
                <b>{l.cantidad}</b>
                <button onClick={() => cambiarCantidad(l.key, 1)} aria-label="Agregar uno">+</button>
              </span>
              <span className="amt">{fmtUsd(p.precioUsd * l.cantidad)}</span>
              <input
                className="nota-linea"
                placeholder="Nota (ej.: sin cebolla)"
                aria-label={`Nota para ${p.nombre}`}
                value={l.nota}
                onChange={(e) =>
                  setLineas((ls) => ls.map((x) => (x.key === l.key ? { ...x, nota: e.target.value } : x)))
                }
              />
            </div>
          )
        })}
      </div>
      {lineas.length > 0 && (
        <input
          className="who"
          placeholder="Nota general del pedido (opcional)"
          value={notaGeneral}
          onChange={(e) => setNotaGeneral(e.target.value)}
        />
      )}
      <div className="tot">
        <div className="row">
          <span>Subtotal</span>
          <span>{fmtUsd(total)}</span>
        </div>
        <div className="row grand">
          <span>Total</span>
          <b>{fmtUsd(totalAnimado)}</b>
        </div>
        <div className="row">
          <span>En bolívares (BCV)</span>
          <span>{fmtBsDe(total, tasa)}</span>
        </div>
      </div>
      <button className={`send ${lineas.length ? 'ready' : ''}`} disabled={!lineas.length} onClick={enviar}>
        Enviar comanda a cocina <IconArrow />
      </button>
    </>
  )

  return (
    <section className="view on">
      <div className="hero">
        <div>
          <h2>¿Qué va a pedir?</h2>
          <p>
            Toca los platos, arma la comanda y envíala: sale impresa en cocina al instante.
          </p>
        </div>
        <img className="himg" src="/platos/plato-pepito.jpg" alt="" />
        <div className="stats">
          <div className="stat">
            <b>{enCocina}</b>
            <span>En cocina</span>
          </div>
          <div className="stat">
            <b>{porCobrar}</b>
            <span>Por cobrar</span>
          </div>
        </div>
      </div>

      <div className="pos">
        <div className="pos-main">
          <div className="pos-tools">
            <label className="search">
              <IconSearch />
              <input
                placeholder="Buscar un plato… (ej.: pepito)"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </label>
            <div className="cats">
              <button className={`cat ${catActiva === 'todo' ? 'on' : ''}`} onClick={() => setCatActiva('todo')}>
                <span className="bub">
                  <IconFlame />
                </span>
                Todo
              </button>
              {categorias.map((c) => (
                <button
                  key={c.id}
                  className={`cat ${catActiva === c.id ? 'on' : ''}`}
                  onClick={() => setCatActiva(c.id)}
                >
                  <span className="bub">
                    {fotoCategoria(c.id) ? <img src={fotoCategoria(c.id)} alt="" /> : <IconFlame />}
                  </span>
                  {c.nombre}
                </button>
              ))}
            </div>
          </div>
          <div className="grid">
            {visibles.map((p, i) => (
              <button
                key={p.id}
                className="dish"
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                onClick={(e) => agregar(p, e)}
              >
                <span className="ph">
                  <img src={p.fotoUrl} alt={p.nombre} />
                  <span className="add">
                    <IconPlus />
                  </span>
                </span>
                <span className="nm">{p.nombre}</span>
                <span className="cat-l">{categorias.find((c) => c.id === p.categoriaId)?.nombre}</span>
                <span className="pr">
                  <b>{fmtUsd(p.precioUsd)}</b>
                  <span>{fmtBsDe(p.precioUsd, tasa)}</span>
                </span>
              </button>
            ))}
            {visibles.length === 0 && (
              <div className="noresults">Ningún plato coincide con la búsqueda.</div>
            )}
          </div>
        </div>

        <aside className={`cart ${hojaAbierta ? 'open' : ''}`} ref={cartRef} id="comanda">
          {comanda}
        </aside>
      </div>

      <button className={`cartbar ${hojaAbierta ? 'hide' : ''}`} onClick={() => setHojaAbierta(true)}>
        <span className="cb-t">
          <b>{fmtUsd(total)}</b>
          <span>{numItems ? `${numItems} producto${numItems > 1 ? 's' : ''}` : 'Sin productos todavía'}</span>
        </span>
        <span className="cb-go">Ver comanda</span>
      </button>

      {pedidoConfirmado && (
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setConfirmado(null)}>
          <div>
            <TicketCard pedido={pedidoConfirmado} />
            <p className="under">Comanda impresa en cocina ✓</p>
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <button
                className="cobrar"
                style={{ padding: '11px 22px', fontSize: '.95rem' }}
                onClick={() => {
                  setConfirmado(null)
                  toast(`Pedido #${pedidoConfirmado.numeroDia} enviado a cocina`)
                }}
              >
                Nueva comanda
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
