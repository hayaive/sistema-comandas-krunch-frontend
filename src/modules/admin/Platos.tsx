import { useState } from 'react'
import { useDb } from '../../data/store'
import { getSnapshot } from '../../data/repo'
import { borrarCategoria, borrarPlato, guardarCartelera, guardarCategoria, guardarPlato, intercambiarCategorias, tienePermiso } from '../../data/actions'
import type { Plato, Usuario } from '../../data/types'
import { useAccion, useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'
import { ICONOS_CATEGORIA, iconoCategoria } from '../../data/iconos3d'

/* ADMIN · Platos (§6.5): sub-pestañas Menú · Categorías. En «Menú», buscador,
   filtro, contador y «+ Nuevo plato» siempre visibles en la barra — pensado
   para menús de 100 platos; la ficha se abre en un panel lateral.
   Lo que se guarda aquí es lo que el Mesero ve al instante (§7.7). */

const FOTOS_SEMILLA = [
  '/platos/plato-pepito.jpg', '/platos/plato-burger.jpg', '/platos/plato-perro.jpg',
  '/platos/plato-alitas.jpg', '/platos/plato-papas.jpg', '/platos/plato-tequenos.jpg',
  '/platos/plato-malta.jpg', '/platos/plato-refresco.jpg', '/platos/plato-jugo.jpg',
]

/** Pone o quita un plato de la cartelera (la API sincroniza `enTv` al guardarla):
    encender lo suma a la PRIMERA sección si no está en ninguna; apagar lo quita de todas (§6.9). */
function carteleraCon(platoId: string, on: boolean) {
  const c = getSnapshot().config.cartelera
  if (!on) return { ...c, secciones: c.secciones.map((s) => ({ ...s, platoIds: s.platoIds.filter((id) => id !== platoId) })) }
  if (c.secciones.some((s) => s.platoIds.includes(platoId))) return c
  return { ...c, secciones: c.secciones.map((s, i) => (i === 0 ? { ...s, platoIds: [...s.platoIds, platoId] } : s)) }
}

export function Platos({ usuario }: { usuario: Usuario }) {
  const db = useDb()
  const toast = useToast()
  const { ocupado, run } = useAccion()
  // Con permiso de TV, el interruptor «TV» también mueve la cartelera; sin él, solo marca el plato.
  const conTv = tienePermiso(usuario, 'tv') && db.config.cartelera.secciones.length > 0
  const [busca, setBusca] = useState('')
  const [filtroCat, setFiltroCat] = useState('todas')
  const [formAbierto, setFormAbierto] = useState(false)
  const [editando, setEditando] = useState<Plato | null>(null)
  const [nombre, setNombre] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [precio, setPrecio] = useState('')
  const [fotoUrl, setFotoUrl] = useState(FOTOS_SEMILLA[0])
  const [nuevaCat, setNuevaCat] = useState('')
  const [vista, setVista] = useState<'menu' | 'categorias'>('menu')
  const [iconoDe, setIconoDe] = useState<string | null>(null)

  const categorias = [...db.categorias].sort((a, b) => a.orden - b.orden)
  const lista = db.platos.filter(
    (p) =>
      (filtroCat === 'todas' || p.categoriaId === filtroCat) &&
      p.nombre.toLowerCase().includes(busca.trim().toLowerCase()),
  )

  const abrirNuevo = () => {
    setEditando(null)
    setNombre('')
    setPrecio('')
    setCategoriaId(categorias[0]?.id ?? '')
    setFotoUrl(FOTOS_SEMILLA[0])
    setFormAbierto(true)
  }

  const abrirEditar = (p: Plato) => {
    setEditando(p)
    setNombre(p.nombre)
    setPrecio(String(p.precioUsd))
    setCategoriaId(p.categoriaId)
    setFotoUrl(p.fotoUrl)
    setFormAbierto(true)
  }

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    const precioNum = Math.round(Number(precio.replace(',', '.')) * 100) / 100
    if (!nombre.trim() || !(precioNum > 0) || !categoriaId) {
      toast('Completa nombre, categoría y un precio válido')
      return
    }
    const datos = { nombre: nombre.trim(), categoriaId, precioUsd: precioNum, fotoUrl }
    const ok = editando
      ? await run(() => guardarPlato(editando.id, datos), `«${datos.nombre}» actualizado — ya se ve en el Mesero`)
      : await run(
          async () => {
            const orden = Math.max(0, ...db.platos.map((p) => p.orden)) + 1
            const nuevo = await guardarPlato(null, { ...datos, disponible: true, enTv: true, orden })
            // El plato nuevo nace «En TV»: entra solo a la primera sección de la
            // cartelera, para que salga en la pantalla sin pasos extra (§6.9).
            if (conTv) await guardarCartelera(carteleraCon(nuevo.id, true))
            return nuevo
          },
          conTv ? `«${datos.nombre}» agregado al menú y a la cartelera de TV` : `«${datos.nombre}» agregado al menú`,
        )
    if (ok) setFormAbierto(false)
  }

  return (
    <>
      <SubTabs
        label="Secciones de platos"
        value={vista}
        onChange={setVista}
        tabs={[
          { id: 'menu', nombre: 'Menú', badge: db.platos.length },
          { id: 'categorias', nombre: 'Categorías', badge: categorias.length },
        ]}
        right={
          vista === 'menu' ? (
            <>
              <input
                type="search"
                placeholder="Buscar plato… (así ubicas uno entre 100)"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
              <select value={filtroCat} onChange={(e) => setFiltroCat(e.target.value)} aria-label="Filtrar por categoría">
                <option value="todas">Todas</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              <span className="count-pill">
                {lista.length} de {db.platos.length}
              </span>
              <button type="button" className="addbtn" onClick={abrirNuevo}>
                + Nuevo plato
              </button>
            </>
          ) : undefined
        }
      />

      {vista === 'menu' && (
        <div className={`split panel ${formAbierto ? 'w-side' : 'one'}`}>
        <div className="list-scroll cols">
        {lista.map((p) => (
          <div className="mrow" key={p.id}>
            <img className="th" src={p.fotoUrl} alt="" />
            <div className="inf">
              <b>{p.nombre}</b>
              <span>{categorias.find((c) => c.id === p.categoriaId)?.nombre}</span>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--mut)', fontSize: '.85rem', fontWeight: 700 }}>
              ${' '}
              <input
                type="number"
                step="0.25"
                min="0"
                defaultValue={p.precioUsd.toFixed(2)}
                key={`${p.id}-${p.precioUsd}`}
                onBlur={(e) => {
                  const v = Math.round(parseFloat(e.target.value) * 100) / 100
                  if (v > 0 && v !== p.precioUsd) {
                    void run(() => guardarPlato(p.id, { precioUsd: v }), 'Precio actualizado en el punto de venta')
                  }
                }}
              />
            </label>
            <label className="tv-toggle" title="Mostrar en la TV (cartelera)">
              <span>TV</span>
              <span className="sw">
                <input
                  type="checkbox"
                  checked={p.enTv}
                  disabled={ocupado}
                  onChange={(e) => {
                    const on = e.target.checked
                    void run(
                      async () => {
                        if (conTv) await guardarCartelera(carteleraCon(p.id, on))
                        else await guardarPlato(p.id, { enTv: on })
                      },
                      on ? 'Plato en la cartelera de la TV' : 'Plato fuera de la cartelera',
                    )
                  }}
                />
                <i />
              </span>
            </label>
            <button type="button" className="uperm-btn" onClick={() => abrirEditar(p)}>
              Editar
            </button>
            <button
              type="button"
              className="uperm-btn peligro"
              disabled={ocupado}
              onClick={() => {
                if (
                  window.confirm(
                    `¿Eliminar «${p.nombre}» del menú?\nLos pedidos ya hechos conservan su nombre y precio en el historial.`,
                  )
                )
                  void run(
                    async () => {
                      await borrarPlato(p.id)
                      // Fuera también de la cartelera, para que no quede su id huérfano.
                      if (conTv) await guardarCartelera(carteleraCon(p.id, false))
                      if (editando?.id === p.id) setFormAbierto(false)
                    },
                    `«${p.nombre}» eliminado del menú`,
                  )
              }}
            >
              Eliminar
            </button>
            <label className="sw" title={p.disponible ? 'Disponible' : 'No disponible'}>
              <input
                type="checkbox"
                checked={p.disponible}
                disabled={ocupado}
                onChange={(e) => {
                  const disponible = e.target.checked
                  void run(
                    () => guardarPlato(p.id, { disponible }),
                    disponible ? 'Plato disponible' : 'Plato apagado — no se ofrece',
                  )
                }}
              />
              <i />
            </label>
          </div>
        ))}
        {lista.length === 0 && <p className="cfg-note">Ningún plato coincide con la búsqueda.</p>}
      </div>

        {formAbierto && (
        <div className="cardbox fill side-form">
          <h3>
            {editando ? `Editar «${editando.nombre}»` : 'Nuevo plato'}
            <button type="button" className="uperm-btn x-close" onClick={() => setFormAbierto(false)} aria-label="Cerrar ficha">
              ×
            </button>
          </h3>
          <div className="box-scroll">
          <form className="newdish plato-form" onSubmit={guardar}>
            <input placeholder="Nombre del plato" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.25"
              min="0.25"
              placeholder="Precio $"
              value={precio}
              onChange={(e) => setPrecio(e.target.value)}
              required
            />
            <button type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : editando ? 'Guardar' : 'Agregar'}</button>
          </form>
          <div className="foto-picker">
            <span>Foto:</span>
            {FOTOS_SEMILLA.map((f) => (
              <button
                key={f}
                type="button"
                className={fotoUrl === f ? 'on' : ''}
                onClick={() => setFotoUrl(f)}
                aria-label={`Usar foto ${f}`}
              >
                <img src={f} alt="" />
              </button>
            ))}
            <input
              placeholder="…o pega la URL de una foto"
              maxLength={500}
              value={FOTOS_SEMILLA.includes(fotoUrl) ? '' : fotoUrl}
              onChange={(e) => setFotoUrl(e.target.value)}
            />
          </div>
          <p className="cfg-note">
            Elige una de las fotos de referencia o pega la URL de la foto real del plato. (Subir la foto desde el
            equipo vuelve cuando el servidor tenga dónde guardarla.)
          </p>
          </div>
        </div>
      )}
        </div>
      )}

      {vista === 'categorias' && (
        <div className="split panel w-side">
        <div className="cardbox fill">
        <h3>Categorías</h3>
        <div className="box-scroll">
        {categorias.map((c, i) => (
          <div className="mrow" key={c.id}>
            {iconoCategoria(c.icono) && (
              <img className="cat-ico" src={iconoCategoria(c.icono)?.src} alt="" />
            )}
            <div className="inf">
              <input
                className="cat-name"
                defaultValue={c.nombre}
                key={`${c.id}-${c.nombre}`}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== c.nombre) void run(() => guardarCategoria(c.id, { nombre: v }), 'Categoría renombrada')
                }}
              />
              <span>{db.platos.filter((p) => p.categoriaId === c.id).length} platos</span>
            </div>
            <button
              type="button"
              className="uperm-btn"
              disabled={ocupado}
              aria-expanded={iconoDe === c.id}
              onClick={() => setIconoDe(iconoDe === c.id ? null : c.id)}
            >
              Icono
            </button>
            <button
              type="button"
              className="uperm-btn"
              disabled={i === 0 || ocupado}
              aria-label={`Subir ${c.nombre}`}
              onClick={() => void run(() => intercambiarCategorias(c, categorias[i - 1]))}
            >
              ↑
            </button>
            <button
              type="button"
              className="uperm-btn"
              disabled={i === categorias.length - 1 || ocupado}
              aria-label={`Bajar ${c.nombre}`}
              onClick={() => void run(() => intercambiarCategorias(c, categorias[i + 1]))}
            >
              ↓
            </button>
            <button
              type="button"
              className="uperm-btn peligro"
              disabled={ocupado}
              onClick={() => {
                const cuantos = db.platos.filter((p) => p.categoriaId === c.id).length
                if (cuantos > 0) {
                  toast(`«${c.nombre}» tiene ${cuantos} plato${cuantos === 1 ? '' : 's'}: muévelos a otra categoría o elimínalos primero`)
                  return
                }
                if (window.confirm(`¿Eliminar la categoría «${c.nombre}»?`))
                  void run(() => borrarCategoria(c.id), `Categoría «${c.nombre}» eliminada`)
              }}
            >
              Eliminar
            </button>
          </div>
        ))}
        </div>
        {iconoDe && categorias.some((c) => c.id === iconoDe) && (
          <div className="icono-picker">
            <p>
              Icono de <b>{categorias.find((c) => c.id === iconoDe)?.nombre}</b>:
            </p>
            <div className="icono-grid">
              {ICONOS_CATEGORIA.map((ico) => (
                <button
                  key={ico.clave}
                  type="button"
                  className={categorias.find((c) => c.id === iconoDe)?.icono === ico.clave ? 'on' : ''}
                  title={ico.nombre}
                  aria-label={`Icono ${ico.nombre}`}
                  disabled={ocupado}
                  onClick={async () => {
                    const ok = await run(
                      async () => {
                        await guardarCategoria(iconoDe, { icono: ico.clave })
                        return true
                      },
                      `Icono «${ico.nombre}» puesto`,
                    )
                    if (ok) setIconoDe(null)
                  }}
                >
                  <img src={ico.src} alt="" />
                </button>
              ))}
              <button
                type="button"
                className="ninguno"
                disabled={ocupado}
                onClick={async () => {
                  const ok = await run(
                    async () => {
                      await guardarCategoria(iconoDe, { icono: null })
                      return true
                    },
                    'Sin icono: se verá la foto del primer plato',
                  )
                  if (ok) setIconoDe(null)
                }}
              >
                Sin icono
              </button>
            </div>
          </div>
        )}
        </div>
        <div className="cardbox self-start">
        <h3>Nueva categoría</h3>
        <form
          className="newdish"
          style={{ gridTemplateColumns: '1fr auto' }}
          onSubmit={async (e) => {
            e.preventDefault()
            if (!nuevaCat.trim()) return
            const orden = Math.max(0, ...categorias.map((c) => c.orden)) + 1
            const ok = await run(async () => {
              await guardarCategoria(null, { nombre: nuevaCat.trim(), orden })
              return true
            }, 'Categoría creada — ya sale en las burbujas del Mesero')
            if (ok) setNuevaCat('')
          }}
        >
          <input placeholder="Nueva categoría (ej.: Postres)" value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} />
          <button type="submit" disabled={ocupado}>Crear</button>
        </form>
      
        <p className="cfg-note">Las categorías salen como burbujas en el Mesero, en el orden que fijes aquí. Con el botón «Icono» eliges su icono 3D; sin icono, la burbuja muestra la foto del primer plato.</p>
        </div>
        </div>
      )}
    </>
  )
}
