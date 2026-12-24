import { useEffect, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { guardarCartelera } from '../../data/actions'
import type { Cartelera, CarteleraPerfil, CarteleraPerfilId, CarteleraPlantilla, CarteleraSeccion } from '../../data/types'
import { carteleraConPerfiles, perfilesDe, SEGUNDOS_MINIMOS } from '../../data/cartelera'
import { useAccion, useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'
import { fotoSrc } from '../../lib/api'

/* ADMIN · Pantalla TV (§6.9): EDITOR DE LA CARTELERA DIGITAL, en tres
   sub-pestañas — Contenido · Diseño · Vista previa — bajo una barra fija
   con el encendido, el selector de televisor y su dirección.
   Hay DOS perfiles (TV 1 y TV 2): el contenido se arma una vez y cada
   televisor tiene su diseño (plantilla, título, precios, pedidos listos
   y segundos por pantalla, mínimo 3) y elige QUÉ SECCIONES muestra
   (ej. TV 1 comidas, TV 2 bebidas; sin selección = todas).
   Cada TV abre su dirección: /tv?tv=tv1 o /tv?tv=tv2. Cada cambio guarda
   la cartelera completa en la API (PUT /cartelera, raíz = tv1); la vista
   previa (iframe a la dirección del perfil elegido) la lee de la API
   pública y se refresca sola.
   Regla de sincronía: un plato está en la cartelera ⇔ plato.enTv = true;
   la API mueve el interruptor «En TV» de Platos al guardar la cartelera. */

/* Rotación por pantalla: desde el mínimo de 3 s (antes 5/9/12/15). */
const SEGUNDOS = [3, 5, 9, 12, 15]

/* Las 4 elegidas por Elis (2026-12-24). destacado/foto quedan en el tipo
   por compatibilidad, ya no se ofrecen. */
const PLANTILLAS: { id: CarteleraPlantilla; nombre: string; desc: string }[] = [
  { id: 'grid', nombre: 'Grid naranja', desc: '6 fotos grandes por pantalla sobre fondo naranja.' },
  { id: 'heroe', nombre: 'Plato héroe + lista', desc: 'Foto grande a la izquierda y el resto del menú a la derecha.' },
  { id: 'menu', nombre: 'Menú pizarra crema', desc: 'Carta editorial por secciones, precios en $ y Bs.' },
  { id: 'burbujas', nombre: 'Burbujas de sabor', desc: '3 platos circulares flotando, legibles a distancia.' },
]

/* La cartelera se diseña para una TV: se muestra el iframe a 1280×720 reales
   y se escala (transform) para que quepa entero en el panel, sin scroll. */
const TV_W = 1280
const TV_H = 720

function VistaPrevia({ perfilId, nombre }: { perfilId: CarteleraPerfilId; nombre: string }) {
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
            key={perfilId}
            src={`/tv?tv=${perfilId}`}
            title={`Vista previa de ${nombre}`}
            style={{ width: TV_W, height: TV_H, transform: `scale(${escala})`, transformOrigin: '0 0' }}
          />
        </div>
      </div>
      <p className="cfg-note">
        Así se ve <b>{nombre}</b> en su televisor (<b>/tv?tv={perfilId}</b>); refleja los cambios en pocos segundos.
      </p>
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
  // Por índice para el destino del picker; el id de sección es estable.
  const [destinoIdx, setDestinoIdx] = useState(0)
  const [vista, setVista] = useState<'contenido' | 'diseno' | 'preview'>('contenido')
  // Qué televisor se está diseñando / previsualizando (el contenido es común).
  const [perfilId, setPerfilId] = useState<CarteleraPerfilId>('tv1')
  const [errorSegundos, setErrorSegundos] = useState('')

  const cart = db.config.cartelera
  const perfiles = perfilesDe(cart)
  const perfil = perfiles.find((p) => p.id === perfilId) ?? perfiles[0]
  const urlTv = `${window.location.origin}/tv?tv=${perfil.id}`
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
    const borrada = secciones[si]
    const sinSeccion = conSecciones((secs) => secs.splice(si, 1))
    // La selección por televisor no debe apuntar a una sección borrada.
    void guardar(
      carteleraConPerfiles(
        sinSeccion,
        perfiles.map((pf) => ({
          ...pf,
          // null = todas se queda en todas; una lista pierde la borrada
          // (si era la única elegida queda [], ninguna: no resucita a todas).
          seccionIds: pf.seccionIds === null ? null : pf.seccionIds.filter((id) => id !== borrada?.id),
        })),
      ),
      'Sección eliminada de la cartelera',
    )
  }

  const nuevaSeccion = () => {
    setDestinoIdx(secciones.length)
    // La API exige título: nace con uno editable.
    void guardar(
      conSecciones((secs) => secs.push({ id: crypto.randomUUID(), titulo: 'Nueva sección', platoIds: [] })),
    )
  }

  /** Diseño/secciones del perfil elegido; el otro televisor no se toca. */
  const setPerfil = (parche: Partial<CarteleraPerfil>) =>
    void guardar(
      carteleraConPerfiles(
        cart,
        perfiles.map((p) => (p.id === perfil.id ? { ...p, ...parche } : p)),
      ),
    )

  /* Secciones de este televisor, contrato null/[] (auditoría 2026-12-24,
     coordinado con el backend): null = todas, [] = ninguna, [ids] = solo
     esas. Desmarcar una desde «todas» deja seleccionadas las demás;
     desmarcar la ÚLTIMA deja ninguna (antes [] se leía «todas» y la TV
     volvía a mostrar todo); marcarlas todas vuelve a null, para que una
     sección nueva salga sola. */
  const muestraTodas = perfil.seccionIds === null
  const muestraNinguna = perfil.seccionIds !== null && perfil.seccionIds.length === 0
  const seccionVisible = (id: string) => muestraTodas || (perfil.seccionIds?.includes(id) ?? false)
  const alternarSeccion = (id: string, visible: boolean) => {
    const actuales = muestraTodas ? secciones.map((s) => s.id) : (perfil.seccionIds ?? [])
    const siguientes = visible
      ? [...new Set([...actuales, id])]
      : actuales.filter((x) => x !== id)
    setPerfil({
      seccionIds: siguientes.length === secciones.length ? null : siguientes,
    })
  }

  const copiarUrl = async () => {
    try {
      await navigator.clipboard.writeText(urlTv)
      toast(`Dirección de ${perfil.nombre} copiada: ${urlTv}`)
    } catch {
      toast(`Copia la dirección de ${perfil.nombre} a mano: ${urlTv}`)
    }
  }

  return (
    <>
      {/* ---------- Encendido, televisor y su dirección (siempre visible) ---------- */}
      <div className="cardbox tv-bar">
        <label className="cfg-check tv-onoff">
          <span>TV encendida</span>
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
        <div className="tv-selector" role="group" aria-label="Televisor que se está configurando">
          {perfiles.map((p) => (
            <button
              key={p.id}
              type="button"
              className={perfil.id === p.id ? 'on' : ''}
              aria-pressed={perfil.id === p.id}
              title={`Configurar ${p.nombre} (/tv?tv=${p.id})`}
              onClick={() => {
                setPerfilId(p.id)
                setErrorSegundos('')
              }}
            >
              {p.nombre}
            </button>
          ))}
        </div>
        <label className="tv-url">
          <span>Dirección de {perfil.nombre}</span>
          <input readOnly value={urlTv} aria-label={`Dirección de ${perfil.nombre}`} onFocus={(e) => e.target.select()} />
        </label>
        <button type="button" className="uperm-btn" onClick={() => void copiarUrl()}>
          Copiar dirección
        </button>
        <a
          className="uperm-btn"
          href={`/tv?tv=${perfil.id}`}
          target="_blank"
          rel="noreferrer"
          style={{ textDecoration: 'none' }}
        >
          Ver {perfil.nombre} ↗
        </a>
        <button type="button" className="uperm-btn" aria-expanded={ayuda} onClick={() => setAyuda((a) => !a)}>
          ¿Cómo conectar?
        </button>
        {ayuda && (
          <p className="cfg-note tv-ayuda">
            En el navegador de cada televisor abre su dirección: <b>/tv?tv=tv1</b> en el primero y{' '}
            <b>/tv?tv=tv2</b> en el segundo (la misma dirección de este sistema). El contenido se arma una vez y
            cada televisor elige <b>qué secciones muestra</b> (ej. bebidas en una y comidas en la otra), además de
            su plantilla, título, precios y rotación, en «Diseño». Cada pantalla se actualiza sola al cambiar algo
            aquí, sin recargarla.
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
            <p className="cfg-note tv-compartido">
              Aquí armas el contenido una sola vez. En la pestaña «Diseño» eliges <b>qué secciones muestra cada
              televisor</b> (ej. {perfiles[0].nombre} las comidas y {perfiles[1].nombre} las bebidas) y su diseño.
            </p>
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
                      <span>
                        {catNombre(p.categoriaId)}
                        {!p.disponible ? ' · no disponible' : p.agotadoPorStock ? ' · agotado por stock' : ''}
                      </span>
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
                          {!plato.disponible ? (
                            <span style={{ color: 'var(--mut)' }}> · no disponible</span>
                          ) : plato.agotadoPorStock ? (
                            <span style={{ color: 'var(--mut)' }}> · agotado por stock</span>
                          ) : null}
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
        <div className="split panel tv-diseno">
          <div className="cardbox fill">
            <h3>Plantilla · {perfil.nombre}</h3>
            <p className="cfg-note tv-compartido">
              Este diseño es solo de <b>{perfil.nombre}</b> ({urlTv.replace(window.location.origin, '')}); el otro
              televisor conserva el suyo, igual que sus secciones.
            </p>
            <div className="box-scroll tpl-grid">
              {PLANTILLAS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tpl-opt ${perfil.plantilla === t.id ? 'on' : ''}`}
                  aria-pressed={perfil.plantilla === t.id}
                  disabled={ocupado}
                  onClick={() => setPerfil({ plantilla: t.id })}
                >
                  <b>{t.nombre}</b>
                  <span>{t.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="cardbox fill">
            <h3>Ajustes · {perfil.nombre}</h3>
            <div className="box-scroll">
              <div className="cfg-grid" style={{ gridTemplateColumns: '1fr', marginTop: 0 }}>
                <label>
                  Título de la cartelera
                  <input
                    defaultValue={perfil.titulo}
                    key={`${perfil.id}-${perfil.titulo}`}
                    maxLength={80}
                    onBlur={(e) => e.target.value !== perfil.titulo && setPerfil({ titulo: e.target.value })}
                    placeholder="NUESTRO MENÚ"
                  />
                </label>
                <label>
                  Segundos por pantalla (mínimo {SEGUNDOS_MINIMOS})
                  <select
                    value={perfil.segundosPorPantalla}
                    disabled={ocupado}
                    aria-invalid={perfil.segundosPorPantalla < SEGUNDOS_MINIMOS || !!errorSegundos}
                    aria-describedby={errorSegundos ? 'error-segundos-tv' : undefined}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (!Number.isInteger(v) || v < SEGUNDOS_MINIMOS) {
                        const msg = `Mínimo ${SEGUNDOS_MINIMOS} segundos por pantalla: no se guardó el cambio.`
                        setErrorSegundos(msg)
                        toast(msg)
                        return
                      }
                      setErrorSegundos('')
                      if (v !== perfil.segundosPorPantalla) setPerfil({ segundosPorPantalla: v })
                    }}
                  >
                    {/* Un valor guardado fuera de la lista se conserva como opción. */}
                    {[...new Set([...SEGUNDOS, perfil.segundosPorPantalla])]
                      .sort((a, b) => a - b)
                      .map((seg) => (
                        <option key={seg} value={seg} disabled={seg < SEGUNDOS_MINIMOS}>
                          {seg} s{seg < SEGUNDOS_MINIMOS ? ' (bajo el mínimo)' : ''}
                        </option>
                      ))}
                  </select>
                  {(errorSegundos || perfil.segundosPorPantalla < SEGUNDOS_MINIMOS) && (
                    <span className="campo-error" id="error-segundos-tv" role="alert">
                      {errorSegundos ||
                        `Mínimo ${SEGUNDOS_MINIMOS} segundos por pantalla: elige ${SEGUNDOS_MINIMOS} s o más para guardar.`}
                    </span>
                  )}
                </label>
                <label className="cfg-check">
                  <span>Mostrar precios</span>
                  <span className="sw">
                    <input
                      type="checkbox"
                      checked={perfil.mostrarPrecios}
                      disabled={ocupado}
                      onChange={(e) => setPerfil({ mostrarPrecios: e.target.checked })}
                    />
                    <i />
                  </span>
                </label>
                <label className="cfg-check">
                  <span>Incluir pantalla de pedidos listos</span>
                  <span className="sw">
                    <input
                      type="checkbox"
                      checked={perfil.incluirPedidosListos}
                      disabled={ocupado}
                      onChange={(e) => setPerfil({ incluirPedidosListos: e.target.checked })}
                    />
                    <i />
                  </span>
                </label>
              </div>
              <p className="cfg-note">
                En {perfil.nombre} los precios salen en $ y en Bs con la tasa BCV vigente, y un plato apagado o
                agotado por stock se muestra con el sello «Agotado» (en Fotográfica y Destacado se omite). La
                rotación cambia de pantalla cada {perfil.segundosPorPantalla} s.
              </p>
            </div>
          </div>
          <div className="cardbox fill">
            <h3>Secciones que muestra · {perfil.nombre}</h3>
            <p className="cfg-note tv-compartido">
              Marca qué secciones salen en <b>{perfil.nombre}</b> (ej. solo Bebidas aquí y las comidas en el otro
              televisor). Con <b>todas marcadas</b> muestra la cartelera completa, incluidas las secciones nuevas.
              Si desmarcas <b>todas</b>, {perfil.nombre} no muestra ninguna sección.
            </p>
            <div className="box-scroll">
              {secciones.length === 0 && (
                <p className="cfg-note">La cartelera no tiene secciones: crea la primera en «Contenido».</p>
              )}
              {secciones.map((s) => (
                <label key={s.id} className="cfg-check">
                  <span>
                    {s.titulo} <small>({s.platoIds.length} platos)</small>
                  </span>
                  <span className="sw">
                    <input
                      type="checkbox"
                      checked={seccionVisible(s.id)}
                      disabled={ocupado}
                      onChange={(e) => alternarSeccion(s.id, e.target.checked)}
                    />
                    <i />
                  </span>
                </label>
              ))}
              {secciones.length > 0 && (
                <p className="cfg-note">
                  {muestraTodas
                    ? `${perfil.nombre} muestra todas las secciones.`
                    : muestraNinguna
                      ? `Ninguna sección marcada: ${perfil.nombre} no muestra platos.`
                      : `${perfil.nombre} muestra ${perfil.seccionIds?.length ?? 0} de ${secciones.length} secciones.`}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {vista === 'preview' && <VistaPrevia perfilId={perfil.id} nombre={perfil.nombre} />}
    </>
  )
}
