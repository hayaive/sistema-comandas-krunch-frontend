import { useEffect, useState } from 'react'
import { useDb } from '../../data/store'
import type { CarteleraSeccion, Plato } from '../../data/types'
import { fmtBsDe, fmtUsd } from '../../lib/format'

/* TV · Cartelera digital (ruta /tv, sin login: es la pantalla del local).
   Se arma desde Admin → Pantalla TV: SECCIONES ordenadas de platos y una
   de 4 PLANTILLAS (grid · destacado · menú con precios · fotográfica).
   Las pantallas rotan cada `segundosPorPantalla`; al final puede ir la
   pantalla de pedidos listos. Los precios salen en $ y en Bs con la tasa
   vigente (si «Mostrar precios» está activo) y el plato apagado lleva el
   sello AGOTADO (en Fotográfica y Destacado se omite). Los datos llegan
   en vivo por el repositorio: otra pestaña del mismo navegador se
   sincroniza sola. */

type Slide =
  | { tipo: 'grid'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'foto'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'destacado'; seccion: CarteleraSeccion; plato: Plato }
  | { tipo: 'menu'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'pedidos' }
  | { tipo: 'vacia' }

const TEXTO_PRECIOS = 'Precios en $ · el equivalente en Bs va con la tasa del día'

export function Tv() {
  const db = useDb()
  const [idx, setIdx] = useState(0)

  const cart = db.config.cartelera
  const porId = new Map(db.platos.map((p) => [p.id, p]))
  const resolver = (ids: string[]): Plato[] =>
    ids.map((id) => porId.get(id)).filter((p): p is Plato => !!p)

  /* --- Armar las pantallas según la plantilla --- */
  const slides: Slide[] = []
  for (const sec of cart.secciones) {
    const todos = resolver(sec.platoIds)
    if (cart.plantilla === 'grid') {
      for (let i = 0; i < todos.length; i += 6)
        slides.push({ tipo: 'grid', seccion: sec, platos: todos.slice(i, i + 6) })
    } else if (cart.plantilla === 'foto') {
      const disp = todos.filter((p) => p.disponible)
      for (let i = 0; i < disp.length; i += 3)
        slides.push({ tipo: 'foto', seccion: sec, platos: disp.slice(i, i + 3) })
    } else if (cart.plantilla === 'destacado') {
      for (const plato of todos.filter((p) => p.disponible))
        slides.push({ tipo: 'destacado', seccion: sec, plato })
    } else {
      // menú: una pantalla por sección, en tandas de 10 filas
      for (let i = 0; i < todos.length; i += 10)
        slides.push({ tipo: 'menu', seccion: sec, platos: todos.slice(i, i + 10) })
    }
  }
  if (cart.incluirPedidosListos) slides.push({ tipo: 'pedidos' })
  if (slides.length === 0) slides.push({ tipo: 'vacia' })

  const segundos = Math.max(1, cart.segundosPorPantalla)
  useEffect(() => {
    const t = setInterval(() => setIdx((v) => (v + 1) % slides.length), segundos * 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length, segundos])

  if (!db.config.tvActiva) {
    return (
      <div className="krunch tv-full">
        <div className="tv-off">
          <span className="logo-card">
            <img src="/logo-krunch.png" alt="Krunch" />
          </span>
          <p>La pantalla está apagada desde el Admin.</p>
        </div>
      </div>
    )
  }

  const tasa = db.config.tasaBcv
  const enCocina = db.pedidos.filter((p) => p.estado === 'cocina')
  const listos = db.pedidos.filter((p) => p.estado === 'cobrar')
  const actual = slides[idx % slides.length]

  const subtitulo =
    actual.tipo === 'pedidos'
      ? 'Cuando tu número salga en verde, pasa a retirar'
      : actual.tipo === 'destacado' || actual.tipo === 'vacia'
        ? TEXTO_PRECIOS
        : actual.seccion.titulo || TEXTO_PRECIOS

  return (
    <div className="krunch tv-full">
      <div className="tv">
        <div className="tv-head">
          <span className="logo-card">
            <img src="/logo-krunch.png" alt="Krunch" />
          </span>
          <div>
            <h2>{cart.titulo}</h2>
            <p>{subtitulo}</p>
          </div>
          <span className="sp" />
          <span className="tv-rate">
            <small>Tasa BCV</small>
            Bs {tasa.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {actual.tipo === 'grid' && (
          <div className="tv-grid">
            {actual.platos.map((p) => (
              <article className={`tv-dish ${p.disponible ? '' : 'agotado'}`} key={p.id}>
                <img src={p.fotoUrl} alt={p.nombre} />
                <span className="nm">{p.nombre}</span>
                {cart.mostrarPrecios && (
                  <span className="pr">
                    <b>{fmtUsd(p.precioUsd)}</b>
                    <span>{fmtBsDe(p.precioUsd, tasa)}</span>
                  </span>
                )}
                {!p.disponible && <span className="st-agotado">Agotado</span>}
              </article>
            ))}
          </div>
        )}

        {actual.tipo === 'foto' && (
          <div className="tv-foto">
            {actual.platos.map((p) => (
              <figure className="tv-foto-panel" key={p.id}>
                <img src={p.fotoUrl} alt={p.nombre} />
                <figcaption>{p.nombre}</figcaption>
              </figure>
            ))}
          </div>
        )}

        {actual.tipo === 'destacado' && (
          <div className="tv-destacado">
            <div>
              <span className="badge">{actual.seccion.titulo || 'Destacado'}</span>
              <h3>{actual.plato.nombre}</h3>
              <p>El favorito de la casa, recién salido de cocina.</p>
              {cart.mostrarPrecios && (
                <div className="precio">
                  <b>{fmtUsd(actual.plato.precioUsd)}</b>
                  <span>{fmtBsDe(actual.plato.precioUsd, tasa)}</span>
                </div>
              )}
            </div>
            <img src={actual.plato.fotoUrl} alt={actual.plato.nombre} />
          </div>
        )}

        {actual.tipo === 'menu' && (
          <div className="tv-menu">
            {actual.platos.map((p) => (
              <div className={`tv-menu-row ${p.disponible ? '' : 'agotado'}`} key={p.id}>
                <span className="nm">{p.nombre}</span>
                <span className="dots" />
                {p.disponible ? (
                  cart.mostrarPrecios && (
                    <span className="pr">
                      <b>{fmtUsd(p.precioUsd)}</b>
                      <span>{fmtBsDe(p.precioUsd, tasa)}</span>
                    </span>
                  )
                ) : (
                  <span className="st-agotado">Agotado</span>
                )}
              </div>
            ))}
          </div>
        )}

        {actual.tipo === 'pedidos' && (
          <div className="tv-pedidos">
            <div className="tv-col">
              <h4>En cocina</h4>
              <div className="tv-nums">
                {enCocina.map((p) => (
                  <span className="tv-num" key={p.id}>
                    #{p.numeroDia}
                  </span>
                ))}
                {enCocina.length === 0 && <p className="cfg-note">Sin pedidos en cocina.</p>}
              </div>
            </div>
            <div className="tv-col listo">
              <h4>Listos para retirar</h4>
              <div className="tv-nums">
                {listos.map((p) => (
                  <span className="tv-num" key={p.id}>
                    #{p.numeroDia}
                  </span>
                ))}
                {listos.length === 0 && <p className="cfg-note" style={{ color: 'rgba(255,255,255,.85)' }}>
                  Aún no hay pedidos listos.
                </p>}
              </div>
            </div>
          </div>
        )}

        {actual.tipo === 'vacia' && (
          <div className="tv-vacia">
            <p>La cartelera está vacía — agrega platos desde Admin → Pantalla TV</p>
          </div>
        )}

        <p className="tv-foot">
          <b>{db.config.nombreNegocio}</b> · Hecho por <b>Hayai</b>
        </p>
      </div>
    </div>
  )
}
