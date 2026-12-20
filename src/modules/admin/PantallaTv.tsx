import { useEffect, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { guardarCartelera } from '../../data/actions'
import type { Cartelera, CarteleraPlantilla, CarteleraSeccion } from '../../data/types'
import { useAccion, useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'
import { fotoSrc } from '../../lib/api'

/* ADMIN · Pantalla TV (§6.9): EDITOR DE LA CARTELERA DIGITAL, en tres
   sub-pestañas — Contenido · Diseño · Vista previa — bajo una barra fija
   con el encendido y la conexión. —
   al nivel del módulo «Publicidad» de Guaros Wok, con las ventajas de
   Krunch: precios vivos en $ y Bs con la tasa del día, pantalla de
   pedidos listos y sello AGOTADO. El contenido se arma por SECCIONES
   ordenables; el diseño es una de 4 plantillas. Cada cambio guarda la
   cartelera completa en la API (PUT /cartelera); la vista previa (iframe
   a /tv) la lee de la API pública y se refresca sola.
   Regla de sincronía: un plato está en la cartelera ⇔ plato.enTv = true;
   la API mueve el interruptor «En TV» de Platos al guardar la cartelera. */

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
      <p className="cfg-note">Así se ve la cartelera en el televisor; refleja los cambios en pocos segundos.</p>
    </div>
  )
}

export function PantallaTv() {
  const db = useDb()
  const toast = useToast()
  const { ocupado, run } = useAccion()
  const [ayuda, setAyuda] = useState(false)
  const [busca, setBusca] = useState('')
  const [filtroCat, setFiltroCat] = useState('todas')
  // Por índice: la API reasigna los ids de las secciones en cada guardado.
  const [destinoIdx, setDestinoIdx] = useState(0)
  const [vista, setVista] = useState<'contenido' | 'diseno' | 'preview'>('contenido')

  const cart = db.config.cartelera
  const secciones = cart.secciones
  const destinoI = destinoIdx < secciones.length ? destinoIdx : 0
  const destino = secciones[destinoI]
  const enCartelera = new Set(secciones.flatMap((s) => s.platoIds))
  const categorias = [...db.categorias].sort((a, b) => a.orden - b.orden)
  const catNombre = (id: string) => categorias.find((c) => c.id === id)?.nombre ?? ''

  const picker = db.platos.filter(
    (p) =>
      (filtroCat === 'todas' || p.categoriaId === filtroCat) &&
      p.nombre.toLowerCase().includes(busca.trim().toLowerCase()),
  )

  /* --- mutaciones: cada una guarda la cartelera completa en la API --- */

  const guardar = (c: Cartelera, ok?: string) => run(() => guardarCartelera(c), ok)
  /** Copia de las secciones para modificarla sin tocar el snapshot. */
  const conSecciones = (fn: (secs: CarteleraSeccion[]) => void): Cartelera => {
    const secs = secciones.map((s) => ({ ...s, platoIds: [...s.platoIds] }))
    fn(secs)
    return { ...cart, secciones: secs }
  }

  const agregarPlato = (platoId: string) => {
    if (!destino) {
      toast('Primero crea una sección en «Orden de la cartelera»')
      return
    }
    if (enCartelera.has(platoId)) return
    const nombre = db.platos.find((p) => p.id === platoId)?.nombre
    void guardar(
      conSecciones((secs) => secs[destinoI].platoIds.push(platoId)),
      `«${nombre}» agregado a la sección «${destino.titulo}»`,
    )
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
    void guardar(
      conSecciones((secs) => secs[destinoI].platoIds.push(...candidatos)),
      `${candidatos.length} plato(s) agregados a «${destino.titulo}»`,
    )
  }

  const quitarPlato = (si: number, platoId: string) =>
    void guardar(conSecciones((secs) => (secs[si].platoIds = secs[si].platoIds.filter((id) => id !== platoId))))

  const moverPlato = (si: number, indice: number, dir: -1 | 1) =>
    void guardar(
      conSecciones((secs) => {
        const ids = secs[si].platoIds
        const j = indice + dir
        if (j < 0 || j >= ids.length) return
        ;[ids[indice], ids[j]] = [ids[j], ids[indice]]
      }),
    )

  const moverSeccion = (indice: number, dir: -1 | 1) =>
    void guardar(
      conSecciones((secs) => {
        const j = indice + dir
        if (j < 0 || j >= secs.length) return
        ;[secs[indice], secs[j]] = [secs[j], secs[indice]]
      }),
    )

  const quitarSeccion = (si: number) => {
    if (destinoI === si) setDestinoIdx(0)
    void guardar(conSecciones((secs) => secs.splice(si, 1)), 'Sección eliminada de la cartelera')
  }

  const nuevaSeccion = () => {
    setDestinoIdx(secciones.length)
    // La API exige título: nace con uno editable.
    void guardar(conSecciones((secs) => secs.push({ id: `nueva-${secs.length}`, titulo: 'Nueva sección', platoIds: [] })))
  }

  const setCart = (parche: Partial<Cartelera>) => void guardar({ ...cart, ...parche })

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
              disabled={ocupado}
              onChange={(e) => {
                const on = e.target.checked
                void run(() => guardarCartelera(cart, on), on ? 'TV encendida' : 'TV apagada')
              }}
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
              Se agrega a: <b>{destino ? destino.titulo : '— crea primero una sección —'}</b>{' '}
              (toca una sección a la derecha para cambiar el destino)
            </p>
            <div className="box-scroll">
              {picker.map((p) => {
                const ya = enCartelera.has(p.id)
                return (
                  <div className="mrow" key={p.id}>
                    {p.fotoUrl ? (
                      <img className="th" src={fotoSrc(p.fotoUrl)} alt="" />
                    ) : (
                      <span className="th sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>
                    )}
                    <div className="inf">
                      <b>{p.nombre}</b>
                      <span>{catNombre(p.categoriaId)}{p.disponible ? '' : ' · no disponible'}</span>
                    </div>
                    <button
                      type="button"
                      className="pick-add"
                      disabled={ya || ocupado}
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
                  className={`sec-block ${destinoI === si ? 'sel' : ''}`}
                  onClick={() => setDestinoIdx(si)}
                >
                  <div className="sec-head">
                    <input
                      defaultValue={s.titulo}
                      key={`${s.id}-${s.titulo}`}
                      placeholder="Título de sección (ej.: Platos premium)"
                      aria-label="Título de la sección"
                      maxLength={60}
                      onBlur={(e) => {
                        const v = e.target.value.trim()
                        if (!v) e.target.value = s.titulo
                        else if (v !== s.titulo) void guardar(conSecciones((secs) => (secs[si].titulo = v)), 'Título guardado')
                      }}
                    />
                    <button type="button" className="uperm-btn" disabled={si === 0 || ocupado} onClick={() => moverSeccion(si, -1)} title="Subir sección">
                      ↑
                    </button>
                    <button
                      type="button"
                      className="uperm-btn"
                      disabled={si === secciones.length - 1 || ocupado}
                      onClick={() => moverSeccion(si, 1)}
                      title="Bajar sección"
                    >
                      ↓
                    </button>
                    <button type="button" className="uperm-btn" disabled={ocupado} onClick={() => quitarSeccion(si)}>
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
                        <button type="button" className="uperm-btn" disabled={pi === 0 || ocupado} onClick={() => moverPlato(si, pi, -1)} title="Subir">
                          ↑
                        </button>
                        <button
                          type="button"
                          className="uperm-btn"
                          disabled={pi === s.platoIds.length - 1 || ocupado}
                          onClick={() => moverPlato(si, pi, 1)}
                          title="Bajar"
                        >
                          ↓
                        </button>
                        <button type="button" className="uperm-btn" disabled={ocupado} onClick={() => quitarPlato(si, pid)} title="Quitar de la cartelera">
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
            <button type="button" className="addbtn-inline" disabled={ocupado} onClick={nuevaSeccion}>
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
                  disabled={ocupado}
                  onClick={() => setCart({ plantilla: t.id })}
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
                    defaultValue={cart.titulo}
                    key={cart.titulo}
                    maxLength={80}
                    onBlur={(e) => e.target.value !== cart.titulo && setCart({ titulo: e.target.value })}
                    placeholder="NUESTRO MENÚ"
                  />
                </label>
                <label>
                  Segundos por pantalla
                  <select
                    value={cart.segundosPorPantalla}
                    disabled={ocupado}
                    onChange={(e) => setCart({ segundosPorPantalla: Number(e.target.value) })}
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
                      disabled={ocupado}
                      onChange={(e) => setCart({ mostrarPrecios: e.target.checked })}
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
                      disabled={ocupado}
                      onChange={(e) => setCart({ incluirPedidosListos: e.target.checked })}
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
