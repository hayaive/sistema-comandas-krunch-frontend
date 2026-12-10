import { useEffect, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { update } from '../../data/repo'
import type { CarteleraPlantilla } from '../../data/types'
import { uid } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Pantalla TV (§6.9): EDITOR DE LA CARTELERA DIGITAL, en tres
   sub-pestañas — Contenido · Diseño · Vista previa — bajo una barra fija
   con el encendido y la conexión. —
   al nivel del módulo «Publicidad» de Guaros Wok, con las ventajas de
   Krunch: precios vivos en $ y Bs con la tasa del día, pantalla de
   pedidos listos y sello AGOTADO. El contenido se arma por SECCIONES
   ordenables; el diseño es una de 4 plantillas. La vista previa (iframe
   a /tv) se actualiza sola con cada cambio gracias a la sincronización
   del repositorio entre documentos del mismo navegador.
   Regla de sincronía: un plato está en la cartelera ⇔ plato.enTv = true;
   agregar/quitar aquí mueve también el interruptor «En TV» de Platos. */

const PLANTILLAS: { id: CarteleraPlantilla; nombre: string; desc: string }[] = [
  { id: 'grid', nombre: 'Grid', desc: '6 fotos grandes por pantalla.' },
  { id: 'destacado', nombre: 'Destacado', desc: 'Un plato a pantalla completa que rota.' },
  { id: 'menu', nombre: 'Menú con precios', desc: 'Carta por secciones, con precios en $ y Bs.' },
  { id: 'foto', nombre: 'Fotográfica', desc: '3 fotos a pantalla completa.' },
]

const SEGUNDOS = [5, 9, 12, 15]

/* La cartelera se diseña para una TV: se muestra el iframe a 1280×720 reales
   y se escala (transform) para que quepa entero en el panel, sin scroll. */
const TV_W = 1280
const TV_H = 720

function VistaPrevia() {
  const cajaRef = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(0.5)
  useEffect(() => {
    const el = cajaRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setEscala(Math.max(0.1, Math.min(width / TV_W, height / TV_H)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="cardbox fill panel">
      <div className="tv-stage" ref={cajaRef}>
        <div className="tv-preview" style={{ width: TV_W * escala, height: TV_H * escala }}>
          <iframe
            src="/tv"
            title="Vista previa de la TV"
            style={{ width: TV_W, height: TV_H, transform: `scale(${escala})`, transformOrigin: '0 0' }}
          />
        </div>
      </div>
      <p className="cfg-note">Así se ve la cartelera en el televisor; refleja cada cambio al instante.</p>
    </div>
  )
}

export function PantallaTv() {
  const db = useDb()
  const toast = useToast()
  const [ayuda, setAyuda] = useState(false)
  const [busca, setBusca] = useState('')
  const [filtroCat, setFiltroCat] = useState('todas')
  const [destinoId, setDestinoId] = useState<string | null>(null)
  const [vista, setVista] = useState<'contenido' | 'diseno' | 'preview'>('contenido')

  const cart = db.config.cartelera
  const secciones = cart.secciones
  const destino = secciones.find((s) => s.id === destinoId) ?? secciones[0]
  const enCartelera = new Set(secciones.flatMap((s) => s.platoIds))
  const categorias = [...db.categorias].sort((a, b) => a.orden - b.orden)
  const catNombre = (id: string) => categorias.find((c) => c.id === id)?.nombre ?? ''

  const picker = db.platos.filter(
    (p) =>
      (filtroCat === 'todas' || p.categoriaId === filtroCat) &&
      p.nombre.toLowerCase().includes(busca.trim().toLowerCase()),
  )

  /* --- mutaciones (todas vía update(), con la sincronía de enTv) --- */

  const agregarPlato = (platoId: string) => {
    if (!destino) {
      toast('Primero crea una sección en «Orden de la cartelera»')
      return
    }
    const nombre = db.platos.find((p) => p.id === platoId)?.nombre
    update((d) => {
      const c = d.config.cartelera
      if (c.secciones.some((s) => s.platoIds.includes(platoId))) return
      const sec = c.secciones.find((s) => s.id === destino.id) ?? c.secciones[0]
      if (!sec) return
      sec.platoIds.push(platoId)
      const plato = d.platos.find((p) => p.id === platoId)
      if (plato) plato.enTv = true
    })
    toast(`«${nombre}» agregado a la sección «${destino.titulo || 'sin título'}»`)
  }

  const agregarCategoria = () => {
    if (!destino) {
      toast('Primero crea una sección en «Orden de la cartelera»')
      return
    }
    const candidatos = db.platos
      .filter((p) => (filtroCat === 'todas' || p.categoriaId === filtroCat) && !enCartelera.has(p.id))
      .map((p) => p.id)
    if (candidatos.length === 0) {
      toast('No hay platos nuevos para agregar de esa selección')
      return
    }
    update((d) => {
      const c = d.config.cartelera
      const sec = c.secciones.find((s) => s.id === destino.id) ?? c.secciones[0]
      if (!sec) return
      for (const id of candidatos) {
        if (c.secciones.some((s) => s.platoIds.includes(id))) continue
        sec.platoIds.push(id)
        const plato = d.platos.find((p) => p.id === id)
        if (plato) plato.enTv = true
      }
    })
    toast(`${candidatos.length} plato(s) agregados a «${destino.titulo || 'sin título'}»`)
  }

  const quitarPlato = (seccionId: string, platoId: string) => {
    update((d) => {
      const c = d.config.cartelera
      const sec = c.secciones.find((s) => s.id === seccionId)
      if (sec) sec.platoIds = sec.platoIds.filter((id) => id !== platoId)
      if (!c.secciones.some((s) => s.platoIds.includes(platoId))) {
        const plato = d.platos.find((p) => p.id === platoId)
        if (plato) plato.enTv = false
      }
    })
  }

  const moverPlato = (seccionId: string, indice: number, dir: -1 | 1) => {
    update((d) => {
      const sec = d.config.cartelera.secciones.find((s) => s.id === seccionId)
      if (!sec) return
      const j = indice + dir
      if (j < 0 || j >= sec.platoIds.length) return
      const tmp = sec.platoIds[indice]
      sec.platoIds[indice] = sec.platoIds[j]
      sec.platoIds[j] = tmp
    })
  }

  const moverSeccion = (indice: number, dir: -1 | 1) => {
    update((d) => {
      const secs = d.config.cartelera.secciones
      const j = indice + dir
      if (j < 0 || j >= secs.length) return
      const tmp = secs[indice]
      secs[indice] = secs[j]
      secs[j] = tmp
    })
  }

  const quitarSeccion = (seccionId: string) => {
    update((d) => {
      const c = d.config.cartelera
      const sec = c.secciones.find((s) => s.id === seccionId)
      const ids = sec ? [...sec.platoIds] : []
      c.secciones = c.secciones.filter((s) => s.id !== seccionId)
      for (const id of ids) {
        if (!c.secciones.some((s) => s.platoIds.includes(id))) {
          const plato = d.platos.find((p) => p.id === id)
          if (plato) plato.enTv = false
        }
      }
    })
    if (destinoId === seccionId) setDestinoId(null)
    toast('Sección eliminada de la cartelera')
  }

  const nuevaSeccion = () => {
    const id = uid()
    update((d) => {
      d.config.cartelera.secciones.push({ id, titulo: '', platoIds: [] })
    })
    setDestinoId(id)
  }

  const setCart = (fn: (c: typeof cart) => void) =>
    update((d) => fn(d.config.cartelera))

  return (
    <>
      {/* ---------- Encendido y conexión (siempre visible) ---------- */}
      <div className="cardbox tv-bar">
        <label className="cfg-check tv-onoff">
          <span>TV encendida (vista /tv)</span>
          <span className="sw">
            <input
              type="checkbox"
              checked={db.config.tvActiva}
              onChange={(e) => update((d) => { d.config.tvActiva = e.target.checked })}
            />
            <i />
          </span>
        </label>
        <span className="sp" />
        <a className="uperm-btn" href="/tv" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
          Ver TV ↗
        </a>
        <button type="button" className="uperm-btn" aria-expanded={ayuda} onClick={() => setAyuda((a) => !a)}>
          ¿Cómo conectar?
        </button>
        {ayuda && (
          <p className="cfg-note tv-ayuda">
            Abre la dirección <b>/tv</b> en el navegador del televisor (la misma dirección de este sistema, con{' '}
            <b>/tv</b> al final). La pantalla se actualiza sola cada vez que cambias algo aquí — contenido, precios o
            diseño — sin recargarla.
          </p>
        )}
      </div>

      <SubTabs
        label="Secciones de la pantalla TV"
        value={vista}
        onChange={setVista}
        tabs={[
          { id: 'contenido', nombre: 'Contenido', badge: enCartelera.size },
          { id: 'diseno', nombre: 'Diseño' },
          { id: 'preview', nombre: 'Vista previa' },
        ]}
      />

      {vista === 'contenido' && (
        <div className="split panel">
          {/* ---------- Agregar al contenido ---------- */}
          <div className="cardbox fill">
            <h3>Agregar al contenido</h3>
            <div className="pick-tools">
              <input
                type="search"
                placeholder="Buscar producto…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
              <select value={filtroCat} onChange={(e) => setFiltroCat(e.target.value)} aria-label="Filtrar por categoría">
                <option value="todas">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              <button type="button" className="uperm-btn" onClick={agregarCategoria}>
                + Categoría completa
              </button>
            </div>
            <p className="cfg-note" style={{ margin: '0 0 8px' }}>
              Se agrega a: <b>{destino ? (destino.titulo || 'Sección sin título') : '— crea primero una sección —'}</b>{' '}
              (toca una sección a la derecha para cambiar el destino)
            </p>
            <div className="box-scroll">
              {picker.map((p) => {
                const ya = enCartelera.has(p.id)
                return (
                  <div className="mrow" key={p.id}>
                    <img className="th" src={p.fotoUrl} alt="" />
                    <div className="inf">
                      <b>{p.nombre}</b>
                      <span>{catNombre(p.categoriaId)}{p.disponible ? '' : ' · no disponible'}</span>
                    </div>
                    <button
                      type="button"
                      className="pick-add"
                      disabled={ya}
                      onClick={() => agregarPlato(p.id)}
                      title={ya ? 'Ya está en la cartelera' : 'Agregar a la cartelera'}
                      aria-label={ya ? `${p.nombre} ya está en la cartelera` : `Agregar ${p.nombre} a la cartelera`}
                    >
                      {ya ? '✓' : '+'}
                    </button>
                  </div>
                )
              })}
              {picker.length === 0 && <p className="cfg-note">Ningún plato coincide con la búsqueda.</p>}
            </div>
          </div>

          {/* ---------- Orden de la cartelera ---------- */}
          <div className="cardbox fill">
            <h3>Orden de la cartelera</h3>
            <div className="box-scroll">
              {secciones.map((s, si) => (
                <div
                  key={s.id}
                  className={`sec-block ${destino?.id === s.id ? 'sel' : ''}`}
                  onClick={() => setDestinoId(s.id)}
                >
                  <div className="sec-head">
                    <input
                      value={s.titulo}
                      placeholder="Título de sección (ej.: Platos premium)"
                      aria-label="Título de la sección"
                      onChange={(e) =>
                        setCart((c) => {
                          const sec = c.secciones.find((x) => x.id === s.id)
                          if (sec) sec.titulo = e.target.value
                        })
                      }
                    />
                    <button type="button" className="uperm-btn" disabled={si === 0} onClick={() => moverSeccion(si, -1)} title="Subir sección">
                      ↑
                    </button>
                    <button
                      type="button"
                      className="uperm-btn"
                      disabled={si === secciones.length - 1}
                      onClick={() => moverSeccion(si, 1)}
                      title="Bajar sección"
                    >
                      ↓
                    </button>
                    <button type="button" className="uperm-btn" onClick={() => quitarSeccion(s.id)}>
                      Quitar sección
                    </button>
                  </div>
                  {s.platoIds.map((pid, pi) => {
                    const plato = db.platos.find((p) => p.id === pid)
                    if (!plato) return null
                    return (
                      <div className="sec-dish" key={pid}>
                        <span className="nm">
                          {plato.nombre}
                          {!plato.disponible && <span style={{ color: 'var(--mut)' }}> · no disponible</span>}
                        </span>
                        <button type="button" className="uperm-btn" disabled={pi === 0} onClick={() => moverPlato(s.id, pi, -1)} title="Subir">
                          ↑
                        </button>
                        <button
                          type="button"
                          className="uperm-btn"
                          disabled={pi === s.platoIds.length - 1}
                          onClick={() => moverPlato(s.id, pi, 1)}
                          title="Bajar"
                        >
                          ↓
                        </button>
                        <button type="button" className="uperm-btn" onClick={() => quitarPlato(s.id, pid)} title="Quitar de la cartelera">
                          ×
                        </button>
                      </div>
                    )
                  })}
                  {s.platoIds.length === 0 && (
                    <p className="cfg-note">Sección vacía: agrégale platos desde «Agregar al contenido».</p>
                  )}
                </div>
              ))}
              {secciones.length === 0 && (
                <p className="cfg-note">La cartelera no tiene secciones: crea la primera con el botón de abajo.</p>
              )}
            </div>
            <button type="button" className="addbtn-inline" onClick={nuevaSeccion}>
              + Nueva sección
            </button>
          </div>
        </div>
      )}

      {vista === 'diseno' && (
        <div className="split panel">
          <div className="cardbox fill">
            <h3>Plantilla</h3>
            <div className="box-scroll tpl-grid">
              {PLANTILLAS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tpl-opt ${cart.plantilla === t.id ? 'on' : ''}`}
                  aria-pressed={cart.plantilla === t.id}
                  onClick={() => setCart((c) => { c.plantilla = t.id })}
                >
                  <b>{t.nombre}</b>
                  <span>{t.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="cardbox fill">
            <h3>Ajustes de la cartelera</h3>
            <div className="box-scroll">
              <div className="cfg-grid" style={{ gridTemplateColumns: '1fr', marginTop: 0 }}>
                <label>
                  Título de la cartelera
                  <input
                    value={cart.titulo}
                    onChange={(e) => setCart((c) => { c.titulo = e.target.value })}
                    placeholder="NUESTRO MENÚ"
                  />
                </label>
                <label>
                  Segundos por pantalla
                  <select
                    value={cart.segundosPorPantalla}
                    onChange={(e) => setCart((c) => { c.segundosPorPantalla = Number(e.target.value) })}
                  >
                    {SEGUNDOS.map((s) => (
                      <option key={s} value={s}>
                        {s} s
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cfg-check">
                  <span>Mostrar precios</span>
                  <span className="sw">
                    <input
                      type="checkbox"
                      checked={cart.mostrarPrecios}
                      onChange={(e) => setCart((c) => { c.mostrarPrecios = e.target.checked })}
                    />
                    <i />
                  </span>
                </label>
                <label className="cfg-check">
                  <span>Incluir pantalla de pedidos listos</span>
                  <span className="sw">
                    <input
                      type="checkbox"
                      checked={cart.incluirPedidosListos}
                      onChange={(e) => setCart((c) => { c.incluirPedidosListos = e.target.checked })}
                    />
                    <i />
                  </span>
                </label>
              </div>
              <p className="cfg-note">
                Los precios salen en $ y en Bs con la tasa BCV vigente, y un plato apagado se muestra con el sello
                «Agotado» (en Fotográfica y Destacado se omite). La rotación cambia de pantalla cada{' '}
                {cart.segundosPorPantalla} s.
              </p>
            </div>
          </div>
        </div>
      )}

      {vista === 'preview' && <VistaPrevia />}
    </>
  )
}
