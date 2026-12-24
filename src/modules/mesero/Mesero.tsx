import { useEffect, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { editarPedido, enviarPedido, type EditLinea } from '../../data/actions'
import type { Pedido, Plato, Usuario } from '../../data/types'
import { equivalentes, fmtBs, fmtEquivalente, fmtPrecio, fmtUsd } from '../../lib/format'
import { useAccion, useToast } from '../../components/Toast'
import { IconArrow, IconFlame, IconPlus, IconSearch } from '../../components/icons'
import { iconoCategoria } from '../../data/iconos3d'
import { fotoSrc } from '../../lib/api'
import { usePrint } from '../../components/print'
import { ComandaPrint } from '../../components/Tickets'

/* MESERO · Toma de pedidos (§6.1). Sin cifras del negocio (§7.8):
   el héroe solo muestra pedidos en curso, nunca ventas.
   Con `editando`, la misma pantalla edita una comanda desde Caja: las
   líneas existentes conservan su `itemId` (y el nombre/precio copiados al
   vender, §9); los platos nuevos toman los de hoy. */

interface Linea extends EditLinea {
  key: string
}

/* Borrador de la comanda en curso (auditoría 2026-12-20): si la app se
   actualiza o se recarga a mitad de tomar un pedido, la comanda no se
   pierde. Solo la comanda NUEVA; al enviarla, el borrador se borra. */
const CLAVE_BORRADOR = 'krunch-borrador-comanda'
interface Borrador {
  lineas: { key: string; platoId: string; cantidad: number; nota: string }[]
  referencia: string
  notaGeneral: string
}
const leerBorrador = (): Borrador | null => {
  try {
    const b = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) ?? 'null') as Borrador | null
    if (!b || !Array.isArray(b.lineas)) return null
    const lineas = b.lineas.filter(
      (l) => l && typeof l.platoId === 'string' && l.cantidad > 0,
    )
    if (!lineas.length && !b.referencia?.trim()) return null
    return { lineas, referencia: b.referencia ?? '', notaGeneral: b.notaGeneral ?? '' }
  } catch {
    return null
  }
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

export function Mesero({
  editando,
  onTerminar,
}: {
  usuario: Usuario
  /** Pedido a editar (desde Caja). Sin él, se toma un pedido nuevo. */
  editando?: Pedido
  /** Al guardar (con el pedido que devolvió la API) o cancelar (null). */
  onTerminar?: (p: Pedido | null) => void
}) {
  const db = useDb()
  const { print } = usePrint()
  const toast = useToast()
  const { ocupado, run } = useAccion()
  const [catActiva, setCatActiva] = useState<string>('todo')
  const [busca, setBusca] = useState('')
  // Sin `editando`, se retoma el borrador guardado (recarga/actualización).
  const [borradorInicial] = useState<Borrador | null>(() => (editando ? null : leerBorrador()))
  const [lineas, setLineas] = useState<Linea[]>(() =>
    editando
      ? editando.items.map((i) => ({ key: i.id, itemId: i.id, platoId: i.platoId, cantidad: i.cantidad, nota: i.nota }))
      : (borradorInicial?.lineas ?? []).map((l) => ({ ...l })),
  )
  const [referencia, setReferencia] = useState(editando?.referencia ?? borradorInicial?.referencia ?? '')
  const [notaGeneral, setNotaGeneral] = useState(editando?.notaGeneral ?? borradorInicial?.notaGeneral ?? '')
  const [hojaAbierta, setHojaAbierta] = useState(false)
  const cartRef = useRef<HTMLElement>(null)
  const avisoBorrador = useRef(false)

  useEffect(() => {
    if (borradorInicial?.lineas.length && !avisoBorrador.current) {
      avisoBorrador.current = true
      toast('Comanda en curso recuperada: sigue donde ibas.')
    }
  }, [borradorInicial, toast])

  // Guardar el borrador en cada cambio (solo comanda nueva).
  useEffect(() => {
    if (editando) return
    try {
      if (!lineas.length && !referencia.trim() && !notaGeneral.trim()) {
        localStorage.removeItem(CLAVE_BORRADOR)
      } else {
        const b: Borrador = {
          lineas: lineas
            .filter((l) => l.platoId)
            .map((l) => ({ key: l.key, platoId: l.platoId!, cantidad: l.cantidad, nota: l.nota })),
          referencia,
          notaGeneral,
        }
        localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b))
      }
    } catch {
      /* sin localStorage: la comanda vive solo en pantalla, como antes */
    }
  }, [editando, lineas, referencia, notaGeneral])

  const tasa = db.config.tasaBcv
  const categorias = [...db.categorias].sort((a, b) => a.orden - b.orden)
  const disponibles = db.platos.filter((p) => p.disponible)
  // Foto de la burbuja: la del primer plato CON foto, ya resuelta contra la
  // API (la subida vive en /platos/:id/foto: sin fotoSrc salía rota, y un
  // plato sin foto dejaba un <img src=""> roto). Sin foto, va el icono.
  const fotoCategoria = (catId: string) => {
    const plato =
      disponibles.find((p) => p.categoriaId === catId && p.fotoUrl) ??
      db.platos.find((p) => p.categoriaId === catId && p.fotoUrl)
    return plato ? fotoSrc(plato.fotoUrl) : undefined
  }

  // El agotado por stock se VE (deshabilitado, con su sello) para que el
  // mesero no lo busque ni lo prometa; el apagado a mano sigue oculto,
  // salvo que además esté agotado por stock.
  const visibles = db.platos.filter(
    (p) =>
      (p.disponible || p.agotadoPorStock) &&
      (catActiva === 'todo' || p.categoriaId === catActiva) &&
      p.nombre.toLowerCase().includes(busca.trim().toLowerCase()),
  )

  // Nombre, precio y foto de cada línea: el copiado si ya existía en el pedido, el de hoy si es nueva.
  const datos = (l: Linea) => {
    const previo = editando?.items.find((i) => i.id === l.itemId)
    const plato = db.platos.find((x) => x.id === l.platoId)
    const moneda = previo?.moneda ?? plato?.moneda ?? 'usd'
    const precio = previo?.precio ?? plato?.precio ?? plato?.precioUsd ?? 0
    const eq = previo
      ? { precioUsd: previo.precioUsd, precioBs: previo.precioBs ?? equivalentes(precio, moneda, tasa).precioBs }
      : equivalentes(precio, moneda, tasa)
    return {
      nombre: previo?.nombrePlato ?? plato?.nombre ?? '—',
      moneda,
      precio,
      precioUsd: eq.precioUsd,
      precioBs: eq.precioBs,
      foto: fotoSrc(plato?.fotoUrl ?? ''),
    }
  }
  const total = lineas.reduce((s, l) => s + datos(l).precioUsd * l.cantidad, 0)
  const totalBs = lineas.reduce((s, l) => s + datos(l).precioBs * l.cantidad, 0)
  const totalAnimado = useCountUp(total)
  const numItems = lineas.reduce((s, l) => s + l.cantidad, 0)

  const enCocina = db.vivos?.cocina ?? '—'
  const porCobrar = db.vivos?.cobrar ?? '—'

  /** Unidades NUEVAS de ese plato frente a lo ya vendido: en edición, lo
      que el pedido ya tenía descontó su stock al venderse, así que manda
      la diferencia neta (quitar 2 y agregar 3 solo exige 1 en stock;
      subir una línea existente de 1 a 3 exige 2). Sin edición, todo es nuevo. */
  const enComandaNueva = (platoId: string) => {
    const enComanda = lineas
      .filter((l) => l.platoId === platoId)
      .reduce((sum, l) => sum + l.cantidad, 0)
    const yaVendido = (editando?.items ?? [])
      .filter((i) => i.platoId === platoId)
      .reduce((sum, i) => sum + i.cantidad, 0)
    return Math.max(0, enComanda - yaVendido)
  }

  const agregar = (plato: Plato, ev: React.MouseEvent) => {
    if (plato.agotadoPorStock) {
      toast(`«${plato.nombre}» está agotado`)
      return
    }
    if (plato.stockCantidad != null && enComandaNueva(plato.id) >= plato.stockCantidad) {
      toast(`Solo quedan ${plato.stockCantidad} de «${plato.nombre}»`)
      return
    }
    const card = (ev.currentTarget as HTMLElement).closest('.dish')
    vuelaAlCarrito(card?.querySelector('img') ?? null)
    setLineas((ls) => {
      const i = ls.findIndex((l) => l.platoId === plato.id && l.nota === '' && !l.itemId)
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

  const cambiarCantidad = (key: string, delta: number) => {
    if (delta > 0) {
      const linea = lineas.find((l) => l.key === key)
      const plato = linea ? db.platos.find((p) => p.id === linea.platoId) : undefined
      if (plato?.stockCantidad != null && enComandaNueva(plato.id) >= plato.stockCantidad) {
        toast(`Solo quedan ${plato.stockCantidad} de «${plato.nombre}»`)
        return
      }
    }
    setLineas((ls) =>
      ls
        .map((l) => (l.key === key ? { ...l, cantidad: l.cantidad + delta } : l))
        .filter((l) => l.cantidad > 0),
    )
  }

  const enviar = async () => {
    if (!lineas.length) return
    for (const platoId of new Set(lineas.map((l) => l.platoId).filter(Boolean))) {
      const plato = db.platos.find((p) => p.id === platoId)
      if (!plato || plato.stockCantidad == null) continue
      // Agotado solo bloquea si la comanda pide unidades nuevas de ese plato:
      // editar sin tocarlo (o quitando) sigue permitido.
      if (enComandaNueva(plato.id) > plato.stockCantidad) {
        toast(
          plato.agotadoPorStock
            ? `«${plato.nombre}» se agotó: quítalo de la comanda`
            : `Solo quedan ${plato.stockCantidad} de «${plato.nombre}»: ajusta la cantidad`,
        )
        return
      }
    }
    if (editando) {
      const nuevo = await run(() => editarPedido(editando.id, lineas, referencia, notaGeneral))
      if (nuevo) onTerminar?.(nuevo)
      return
    }
    const pedido = await run(
      () => enviarPedido(lineas.map((l) => ({ platoId: l.platoId!, cantidad: l.cantidad, nota: l.nota })), referencia, notaGeneral),
      (p) => `Comanda #${p.numeroDia} enviada con éxito a la cocina`,
    )
    if (!pedido) return
    // Enviar = imprimir (§5.3): la comanda nueva sale en la tickera de
    // cocina al instante, como promete la pantalla. Antes solo se
    // imprimía al editar o reimprimir desde Caja (hallazgo 6).
    print(<ComandaPrint pedido={pedido} negocio={db.config.nombreNegocio} datos={db.config.datosTicket} />)
    try {
      localStorage.removeItem(CLAVE_BORRADOR)
    } catch {
      /* el efecto de borrador lo limpia al quedar vacía la comanda */
    }
    setLineas([])
    setReferencia('')
    setNotaGeneral('')
    setHojaAbierta(false)
  }

  const comanda = (
    <>
      <h3>
        {editando ? `Pedido #${editando.numeroDia}` : 'Comanda actual'}
        <button className="x-sheet" aria-label="Cerrar" onClick={() => setHojaAbierta(false)}>
          ×
        </button>
      </h3>
      <input
        className="who"
        placeholder="Nombre del cliente (obligatorio)"
        value={referencia}
        onChange={(e) => setReferencia(e.target.value)}
      />
      <div className="cart-items">
        {lineas.length === 0 && <p className="empty-cart">Toca un plato para agregarlo.</p>}
        {lineas.map((l) => {
          const p = datos(l)
          return (
            <div className="citem" key={l.key}>
              {p.foto ? (
                <img className="th" src={p.foto} alt="" />
              ) : (
                <span className="th sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>
              )}
              <div className="nm">
                {p.nombre}
                <small>{fmtPrecio(p.precio, p.moneda)} c/u · ≈ {fmtEquivalente(p.precio, p.moneda, tasa)}</small>
              </div>
              <span className="qty">
                <button onClick={() => cambiarCantidad(l.key, -1)} aria-label="Quitar uno">−</button>
                <b>{l.cantidad}</b>
                <button onClick={() => cambiarCantidad(l.key, 1)} aria-label="Agregar uno">+</button>
              </span>
              <span className="amt">{fmtPrecio(p.precio * l.cantidad, p.moneda)}</span>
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
          <span>{fmtBs(totalBs)}</span>
        </div>
      </div>
      {lineas.length > 0 && !referencia.trim() && (
        <p className="cfg-note" style={{ textAlign: 'center', fontWeight: 700 }}>
          Escribe el nombre del cliente para enviar la comanda.
        </p>
      )}
      <button
        className={`send ${lineas.length && referencia.trim() ? 'ready' : ''}`}
        disabled={!lineas.length || !referencia.trim() || ocupado}
        onClick={() => void enviar()}
      >
        {editando
          ? ocupado ? 'Guardando…' : 'Guardar cambios'
          : ocupado ? 'Enviando…' : <>Enviar comanda a cocina <IconArrow /></>}
      </button>
      {editando && (
        <button type="button" className="uperm-btn" style={{ width: '100%', marginTop: 8 }} onClick={() => onTerminar?.(null)}>
          Cancelar
        </button>
      )}
    </>
  )

  return (
    <section className="view on">
      <div className="hero">
        {editando ? (
          <div>
            <button type="button" className="volver-btn" onClick={() => onTerminar?.(null)}>
              ← Volver
            </button>
            <h2>Editar el pedido #{editando.numeroDia}</h2>
            <p>Ajusta la comanda y guarda los cambios: cocina recibe la versión corregida.</p>
          </div>
        ) : (
          <div>
            <h2>¿Qué va a pedir?</h2>
            <p>
              Toca los platos, arma la comanda y envíala: sale impresa en cocina al instante.
            </p>
          </div>
        )}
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
                  <img src={iconoCategoria('combo')?.src} alt="" />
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
                    {iconoCategoria(c.icono) ? (
                      <img src={iconoCategoria(c.icono)?.src} alt="" />
                    ) : fotoCategoria(c.id) ? (
                      <img src={fotoCategoria(c.id)} alt="" />
                    ) : (
                      <IconFlame />
                    )}
                  </span>
                  {c.nombre}
                </button>
              ))}
            </div>
          </div>
          <div className="grid">
            {visibles.map((p, i) => {
              const agotado = p.agotadoPorStock
              const quedan =
                !agotado && p.stockCantidad != null && p.stockCantidad <= 5 ? p.stockCantidad : null
              return (
                <button
                  key={p.id}
                  className={`dish ${agotado ? 'agotado-stock' : ''}`}
                  style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                  disabled={agotado}
                  aria-label={agotado ? `${p.nombre}, agotado` : undefined}
                  title={agotado ? `${p.nombre} está agotado` : undefined}
                  onClick={(e) => agregar(p, e)}
                >
                  <span className="ph">
                    {p.fotoUrl ? (
                      <img src={fotoSrc(p.fotoUrl)} alt={p.nombre} />
                    ) : (
                      <span className="sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>
                    )}
                    {agotado ? (
                      <span className="dish-stock agotado">Agotado</span>
                    ) : quedan != null ? (
                      <span className="dish-stock quedan">
                        {quedan === 1 ? 'Queda 1' : `Quedan ${quedan}`}
                      </span>
                    ) : null}
                    {!agotado && (
                      <span className="add">
                        <IconPlus />
                      </span>
                    )}
                  </span>
                  <span className="nm">{p.nombre}</span>
                  <span className="cat-l">{categorias.find((c) => c.id === p.categoriaId)?.nombre}</span>
                  <span className="pr">
                    <b>{fmtPrecio(p.precio ?? p.precioUsd, p.moneda ?? 'usd')}</b>
                    <span>≈ {fmtEquivalente(p.precio ?? p.precioUsd, p.moneda ?? 'usd', tasa)}</span>
                  </span>
                </button>
              )
            })}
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

    </section>
  )
}
