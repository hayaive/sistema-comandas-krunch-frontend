import { useEffect, useState } from 'react'
import type { CarteleraPlantilla } from '../../data/types'
import { api } from '../../lib/api'
import { fmtEquivalente, fmtPrecio } from '../../lib/format'
import { fotoSrc } from '../../lib/api'
import { ActualizarApp } from '../../components/ActualizarApp'

/* TV · Cartelera digital (ruta /tv, sin login: es la pantalla del local).
   Cada televisor abre su perfil: /tv?tv=tv1 o /tv?tv=tv2 (sin parámetro,
   tv1). Se arma desde Admin → Pantalla TV: SECCIONES compartidas de platos
   y, por perfil, una de las 4 PLANTILLAS elegidas (grid naranja · plato
   héroe + lista · menú pizarra crema · burbujas; destacado/fotográfica
   quedan por compatibilidad), título, precios y rotación. Las pantallas rotan cada
   `segundosPorPantalla` (mínimo 3 s); al final puede ir la pantalla de
   pedidos listos. Los precios salen en $ y en Bs con la tasa vigente (si
   «Mostrar precios» está activo) y el plato apagado o agotado por stock
   lleva el sello AGOTADO (en Fotográfica y Destacado se omite). Los datos
   llegan de la API pública GET /tv?perfil=tv1|tv2 (sin token). */

interface Plato {
  id: string
  nombre: string
  precio?: number
  moneda?: 'usd' | 'bs'
  precioUsd: number
  fotoUrl: string
  disponible: boolean
  /** Agotado por stock: se trata como no disponible aunque siga encendido. */
  agotadoPorStock?: boolean
}
interface CarteleraSeccion {
  id: string
  titulo: string
  platos: Plato[]
}
/** Respuesta de GET /tv. Con la TV apagada solo trae `activa` y `nombreNegocio`. */
interface VistaTv {
  activa: boolean
  nombreNegocio: string
  plantilla?: CarteleraPlantilla
  titulo?: string
  mostrarPrecios?: boolean
  segundosPorPantalla?: number
  /** null si no se muestran precios. */
  tasaBcv?: number | null
  secciones?: CarteleraSeccion[]
  /** null si la cartelera no incluye la pantalla de pedidos listos. */
  pedidos?: { enCocina: number[]; listos: number[] } | null
}

type Slide =
  | { tipo: 'grid'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'foto'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'destacado'; seccion: CarteleraSeccion; plato: Plato }
  | { tipo: 'menu'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'heroe'; seccion: CarteleraSeccion; plato: Plato; resto: Plato[] }
  | { tipo: 'burbujas'; seccion: CarteleraSeccion; platos: Plato[] }
  | { tipo: 'pedidos' }
  | { tipo: 'vacia' }

const TEXTO_PRECIOS = 'Precios en $ y Bs · el equivalente va con la tasa del día'

export function Tv() {
  // Qué televisor es este: /tv?tv=tv2 pide el perfil tv2; cualquier otro
  // valor (o ninguno) es tv1, como la TV de siempre.
  const perfil = new URLSearchParams(window.location.search).get('tv') === 'tv2' ? 'tv2' : 'tv1'
  const [tv, setTv] = useState<VistaTv | null>(null)
  const [sinConexion, setSinConexion] = useState(false)
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    const cargar = () =>
      api
        .publico<VistaTv>(`/tv?perfil=${perfil}`)
        .then((d) => {
          setTv(d)
          setSinConexion(false)
        })
        .catch(() => setSinConexion(true)) // se queda con la última cartelera hasta reconectar
    void cargar()
    // ponytail: polling cada 8 s de GET /tv (cartelera + pedidos listos). El upgrade es SSE/websocket desde la API.
    const t = setInterval(cargar, 8000)
    return () => clearInterval(t)
  }, [perfil])

  const cart = {
    plantilla: tv?.plantilla ?? 'grid',
    titulo: tv?.titulo ?? '',
    mostrarPrecios: !!tv?.mostrarPrecios && tv?.tasaBcv != null,
    segundosPorPantalla: tv?.segundosPorPantalla ?? 9,
    secciones: tv?.secciones ?? [],
  }

  const disponible = (p: Plato) => p.disponible && !p.agotadoPorStock

  /* --- Armar las pantallas según la plantilla --- */
  const slides: Slide[] = []
  for (const sec of cart.secciones) {
    const todos = sec.platos
    if (cart.plantilla === 'grid') {
      for (let i = 0; i < todos.length; i += 6)
        slides.push({ tipo: 'grid', seccion: sec, platos: todos.slice(i, i + 6) })
    } else if (cart.plantilla === 'foto') {
      const disp = todos.filter(disponible)
      for (let i = 0; i < disp.length; i += 3)
        slides.push({ tipo: 'foto', seccion: sec, platos: disp.slice(i, i + 3) })
    } else if (cart.plantilla === 'heroe') {
      // héroe = primer plato disponible (o el primero); lista = hasta 5 más
      for (let i = 0; i < todos.length; i += 6) {
        const tanda = todos.slice(i, i + 6)
        const plato = tanda.find(disponible) ?? tanda[0]
        slides.push({ tipo: 'heroe', seccion: sec, plato, resto: tanda.filter((x) => x !== plato).slice(0, 5) })
      }
    } else if (cart.plantilla === 'burbujas') {
      for (let i = 0; i < todos.length; i += 3)
        slides.push({ tipo: 'burbujas', seccion: sec, platos: todos.slice(i, i + 3) })
    } else if (cart.plantilla === 'destacado') {
      for (const plato of todos.filter(disponible))
        slides.push({ tipo: 'destacado', seccion: sec, plato })
    } else {
      // menú: una pantalla por sección, en tandas de 10 filas
      for (let i = 0; i < todos.length; i += 10)
        slides.push({ tipo: 'menu', seccion: sec, platos: todos.slice(i, i + 10) })
    }
  }
  if (tv?.pedidos) slides.push({ tipo: 'pedidos' })
  if (slides.length === 0) slides.push({ tipo: 'vacia' })

  const segundos = Math.max(3, cart.segundosPorPantalla)
  useEffect(() => {
    const t = setInterval(() => setIdx((v) => (v + 1) % slides.length), segundos * 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length, segundos])

  if (!tv || !tv.activa) {
    return (
      <div className="krunch tv-full">
        <ActualizarApp modoTv />
        <div className="tv-off">
          <span className="logo-card">
            <img src="/logo-krunch.png" alt="Krunch" />
          </span>
          <p>
            {tv
              ? 'La pantalla está apagada desde el Admin.'
              : sinConexion
                ? 'Sin conexión con el servidor. Reintentando…'
                : 'Conectando…'}
          </p>
        </div>
      </div>
    )
  }

  const tasa = tv.tasaBcv ?? 0
  const enCocina = tv.pedidos?.enCocina ?? []
  const listos = tv.pedidos?.listos ?? []
  const actual = slides[idx % slides.length]

  const subtitulo =
    actual.tipo === 'pedidos'
      ? 'Cuando tu número salga en verde, pasa a retirar'
      : actual.tipo === 'destacado' || actual.tipo === 'vacia'
        ? TEXTO_PRECIOS
        : actual.seccion.titulo || TEXTO_PRECIOS

  return (
    <div className="krunch tv-full">
      <ActualizarApp modoTv />
      <div className={`tv tv-plantilla-${cart.plantilla}`}>
        <div className="tv-head">
          <span className="logo-card">
            <img src="/logo-krunch.png" alt="Krunch" />
          </span>
          <div>
            <h2>{cart.titulo}</h2>
            <p>{subtitulo}</p>
          </div>
          <span className="sp" />
          {tv.tasaBcv != null && (
            <span className="tv-rate">
              <small>Tasa BCV</small>
              Bs {tasa.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
            </span>
          )}
        </div>

        {actual.tipo === 'grid' && (
          <div className="tv-grid">
            {actual.platos.map((p) => (
              <article className={`tv-dish ${disponible(p) ? '' : 'agotado'}`} key={p.id}>
                {p.fotoUrl ? (
                  <img src={fotoSrc(p.fotoUrl)} alt={p.nombre} />
                ) : (
                  <span className="sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>
                )}
                <span className="nm">{p.nombre}</span>
                {cart.mostrarPrecios && (
                  <span className="pr">
                    <b>{fmtPrecio(p.precio ?? p.precioUsd, p.moneda ?? 'usd')}</b>
                    <span>≈ {fmtEquivalente(p.precio ?? p.precioUsd, p.moneda ?? 'usd', tasa)}</span>
                  </span>
                )}
                {!disponible(p) && <span className="st-agotado">Agotado</span>}
              </article>
            ))}
          </div>
        )}

        {actual.tipo === 'foto' && (
          <div className="tv-foto">
            {actual.platos.map((p) => (
              <figure className="tv-foto-panel" key={p.id}>
                {p.fotoUrl ? (
                  <img src={fotoSrc(p.fotoUrl)} alt={p.nombre} />
                ) : (
                  <span className="sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>
                )}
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
                  <b>{fmtPrecio(actual.plato.precio ?? actual.plato.precioUsd, actual.plato.moneda ?? 'usd')}</b>
                  <span>≈ {fmtEquivalente(actual.plato.precio ?? actual.plato.precioUsd, actual.plato.moneda ?? 'usd', tasa)}</span>
                </div>
              )}
            </div>
            {actual.plato.fotoUrl ? (
              <img src={fotoSrc(actual.plato.fotoUrl)} alt={actual.plato.nombre} />
            ) : (
              <span className="sin-foto" aria-hidden="true">{actual.plato.nombre.charAt(0)}</span>
            )}
          </div>
        )}

        {actual.tipo === 'menu' && (
          <div className="tv-menu">
            {actual.platos.map((p) => (
              <div className={`tv-menu-row ${disponible(p) ? '' : 'agotado'}`} key={p.id}>
                <span className="nm">{p.nombre}</span>
                <span className="dots" />
                {disponible(p) ? (
                  cart.mostrarPrecios && (
                    <span className="pr">
                      <b>{fmtPrecio(p.precio ?? p.precioUsd, p.moneda ?? 'usd')}</b>
                      <span>≈ {fmtEquivalente(p.precio ?? p.precioUsd, p.moneda ?? 'usd', tasa)}</span>
                    </span>
                  )
                ) : (
                  <span className="st-agotado">Agotado</span>
                )}
              </div>
            ))}
          </div>
        )}

        {actual.tipo === 'heroe' && (
          <div className="tv-heroe">
            <figure className={`tv-heroe-foto ${disponible(actual.plato) ? '' : 'agotado'}`}>
              {actual.plato.fotoUrl ? <img src={fotoSrc(actual.plato.fotoUrl)} alt={actual.plato.nombre} /> : <span className="sin-foto" aria-hidden="true">{actual.plato.nombre.charAt(0)}</span>}
              <figcaption>
                <span className="badge">{actual.seccion.titulo || 'Destacado'}</span>
                <h3>{actual.plato.nombre}</h3>
                {cart.mostrarPrecios && <span className="pr"><b>{fmtPrecio(actual.plato.precio ?? actual.plato.precioUsd, actual.plato.moneda ?? 'usd')}</b><span>≈ {fmtEquivalente(actual.plato.precio ?? actual.plato.precioUsd, actual.plato.moneda ?? 'usd', tasa)}</span></span>}
                {!disponible(actual.plato) && <span className="st-agotado">Agotado</span>}
              </figcaption>
            </figure>
            <div className="tv-heroe-lista">
              {actual.resto.map((p) => (
                <div className={`tv-menu-row ${disponible(p) ? '' : 'agotado'}`} key={p.id}>
                  <span className="nm">{p.nombre}</span><span className="dots" />
                  {disponible(p) ? cart.mostrarPrecios && <span className="pr"><b>{fmtPrecio(p.precio ?? p.precioUsd, p.moneda ?? 'usd')}</b><span>≈ {fmtEquivalente(p.precio ?? p.precioUsd, p.moneda ?? 'usd', tasa)}</span></span> : <span className="st-agotado">Agotado</span>}
                </div>
              ))}
              {actual.resto.length === 0 && <p className="cfg-note">Sin más platos en esta sección.</p>}
            </div>
          </div>
        )}

        {actual.tipo === 'burbujas' && (
          <div className="tv-burbujas">
            {actual.platos.map((p, i) => (
              <article className={`tv-burbuja b${i} ${disponible(p) ? '' : 'agotado'}`} key={p.id}>
                <span className="foto">{p.fotoUrl ? <img src={fotoSrc(p.fotoUrl)} alt={p.nombre} /> : <span className="sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>}</span>
                <span className="nm">{p.nombre}</span>
                {disponible(p) ? cart.mostrarPrecios && <span className="pr"><b>{fmtPrecio(p.precio ?? p.precioUsd, p.moneda ?? 'usd')}</b><span>≈ {fmtEquivalente(p.precio ?? p.precioUsd, p.moneda ?? 'usd', tasa)}</span></span> : <span className="st-agotado">Agotado</span>}
              </article>
            ))}
          </div>
        )}

        {actual.tipo === 'pedidos' && (
          <div className="tv-pedidos">
            <div className="tv-col">
              <h4>En cocina</h4>
              <div className="tv-nums">
                {enCocina.map((n) => (
                  <span className="tv-num" key={n}>
                    #{n}
                  </span>
                ))}
                {enCocina.length === 0 && <p className="cfg-note">Sin pedidos en cocina.</p>}
              </div>
            </div>
            <div className="tv-col listo">
              <h4>Listos para retirar</h4>
              <div className="tv-nums">
                {listos.map((n) => (
                  <span className="tv-num" key={n}>
                    #{n}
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
            <p>Esta pantalla no muestra platos — revisa las secciones en Admin → Pantalla TV</p>
          </div>
        )}

        <p className="tv-foot">
          <b>{tv.nombreNegocio}</b> · Hecho por <b>Hayai</b>
        </p>
      </div>
    </div>
  )
}
