import { useState } from 'react'
import { useDb } from '../../data/store'
import { update } from '../../data/repo'
import { guardarPlato } from '../../data/actions'
import type { Plato } from '../../data/types'
import { uid } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Platos (§6.5): sub-pestañas Menú · Categorías. En «Menú», buscador,
   filtro, contador y «+ Nuevo plato» siempre visibles en la barra — pensado
   para menús de 100 platos; la ficha se abre en un panel lateral.
   Lo que se guarda aquí es lo que el Mesero ve al instante (§7.7). */

const FOTOS_SEMILLA = [
  '/platos/plato-pepito.jpg', '/platos/plato-burger.jpg', '/platos/plato-perro.jpg',
  '/platos/plato-alitas.jpg', '/platos/plato-papas.jpg', '/platos/plato-tequenos.jpg',
  '/platos/plato-malta.jpg', '/platos/plato-refresco.jpg', '/platos/plato-jugo.jpg',
]

export function Platos() {
  const db = useDb()
  const toast = useToast()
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

  /* Subir la foto REAL del plato desde la ficha (pedido de Elis el 2026-12-09):
     se lee el archivo, se reduce a máx. 900 px y se guarda como JPEG dentro
     del propio plato (data URL) — funciona 100 % local, sin servidor, y la
     foto queda ligera para que la base local no se llene. */
  const subirFoto = (file: File | undefined) => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const MAX = 900
      const escala = Math.min(1, MAX / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * escala))
      canvas.height = Math.max(1, Math.round(img.height * escala))
      const cx = canvas.getContext('2d')
      if (!cx) return
      cx.drawImage(img, 0, 0, canvas.width, canvas.height)
      setFotoUrl(canvas.toDataURL('image/jpeg', 0.82))
      toast('Foto cargada — se guarda al guardar el plato')
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      toast('Ese archivo no se pudo leer como imagen')
    }
    img.src = url
  }

  const guardar = (e: React.FormEvent) => {
    e.preventDefault()
    const precioNum = parseFloat(precio.replace(',', '.'))
    if (!nombre.trim() || !precioNum || precioNum <= 0 || !categoriaId) {
      toast('Completa nombre, categoría y un precio válido')
      return
    }
    if (editando) {
      guardarPlato({ ...editando, nombre: nombre.trim(), categoriaId, precioUsd: precioNum, fotoUrl })
      toast(`«${nombre.trim()}» actualizado — ya se ve en el Mesero`)
    } else {
      const nuevoId = uid()
      guardarPlato({
        id: nuevoId,
        nombre: nombre.trim(),
        categoriaId,
        precioUsd: precioNum,
        fotoUrl,
        disponible: true,
        enTv: true,
        orden: db.platos.length + 1,
        creadoEl: new Date().toISOString(),
      })
      // El plato nuevo nace «En TV»: entra solo a la primera sección de la
      // cartelera, para que salga en la pantalla sin pasos extra (§6.9).
      update((d) => {
        const secs = d.config.cartelera?.secciones
        if (secs && secs.length > 0 && !secs.some((s) => s.platoIds.includes(nuevoId))) {
          secs[0].platoIds.push(nuevoId)
        }
      })
      toast(`«${nombre.trim()}» agregado al menú y a la cartelera de TV`)
    }
    setFormAbierto(false)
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
                  const v = parseFloat(e.target.value)
                  if (v > 0 && v !== p.precioUsd) {
                    guardarPlato({ ...p, precioUsd: v })
                    toast('Precio actualizado en el punto de venta')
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
                  onChange={(e) => {
                    const on = e.target.checked
                    // Interruptor de membresía de la cartelera: encender suma el
                    // plato a la PRIMERA sección si no está en ninguna; apagar
                    // lo quita de todas. Misma llamada que voltea enTv (§6.9).
                    update((d) => {
                      const plato = d.platos.find((x) => x.id === p.id)
                      if (plato) plato.enTv = on
                      const secs = d.config.cartelera.secciones
                      if (on) {
                        if (!secs.some((s) => s.platoIds.includes(p.id)) && secs[0]) {
                          secs[0].platoIds.push(p.id)
                        }
                      } else {
                        for (const s of secs) s.platoIds = s.platoIds.filter((id) => id !== p.id)
                      }
                    })
                    toast(on ? 'Plato en la cartelera de la TV' : 'Plato fuera de la cartelera')
                  }}
                />
                <i />
              </span>
            </label>
            <button type="button" className="uperm-btn" onClick={() => abrirEditar(p)}>
              Editar
            </button>
            <label className="sw" title={p.disponible ? 'Disponible' : 'No disponible'}>
              <input
                type="checkbox"
                checked={p.disponible}
                onChange={(e) => {
                  guardarPlato({ ...p, disponible: e.target.checked })
                  toast(e.target.checked ? 'Plato disponible' : 'Plato apagado — no se ofrece')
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
            <button type="submit">{editando ? 'Guardar' : 'Agregar'}</button>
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
            {fotoUrl.startsWith('data:') && (
              <span className="foto-subida on" title="Foto subida desde tu equipo">
                <img src={fotoUrl} alt="" />
              </span>
            )}
            <label className="foto-upload">
              Subir foto…
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  subirFoto(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            <input
              placeholder="…o pega la URL de una foto"
              value={FOTOS_SEMILLA.includes(fotoUrl) || fotoUrl.startsWith('data:') ? '' : fotoUrl}
              onChange={(e) => setFotoUrl(e.target.value)}
            />
          </div>
          <p className="cfg-note">
            Sube la foto real del plato desde tu equipo (se reduce sola a máx. 900 px para que la base no pese),
            elige una de las de referencia o pega una URL.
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
            <div className="inf">
              <input
                className="cat-name"
                defaultValue={c.nombre}
                key={`${c.id}-${c.nombre}`}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== c.nombre) {
                    update((d) => {
                      const cat = d.categorias.find((x) => x.id === c.id)
                      if (cat) cat.nombre = v
                    })
                    toast('Categoría renombrada')
                  }
                }}
              />
              <span>{db.platos.filter((p) => p.categoriaId === c.id).length} platos</span>
            </div>
            <button
              type="button"
              className="uperm-btn"
              disabled={i === 0}
              onClick={() =>
                update((d) => {
                  const ordenadas = [...d.categorias].sort((a, b) => a.orden - b.orden)
                  const j = ordenadas.findIndex((x) => x.id === c.id)
                  const tmp = ordenadas[j - 1].orden
                  ordenadas[j - 1].orden = ordenadas[j].orden
                  ordenadas[j].orden = tmp
                })
              }
            >
              ↑
            </button>
            <button
              type="button"
              className="uperm-btn"
              disabled={i === categorias.length - 1}
              onClick={() =>
                update((d) => {
                  const ordenadas = [...d.categorias].sort((a, b) => a.orden - b.orden)
                  const j = ordenadas.findIndex((x) => x.id === c.id)
                  const tmp = ordenadas[j + 1].orden
                  ordenadas[j + 1].orden = ordenadas[j].orden
                  ordenadas[j].orden = tmp
                })
              }
            >
              ↓
            </button>
          </div>
        ))}
        </div>
        </div>
        <div className="cardbox self-start">
        <h3>Nueva categoría</h3>
        <form
          className="newdish"
          style={{ gridTemplateColumns: '1fr auto' }}
          onSubmit={(e) => {
            e.preventDefault()
            if (!nuevaCat.trim()) return
            update((d) => {
              d.categorias.push({ id: uid(), nombre: nuevaCat.trim(), orden: d.categorias.length + 1 })
            })
            setNuevaCat('')
            toast('Categoría creada — ya sale en las burbujas del Mesero')
          }}
        >
          <input placeholder="Nueva categoría (ej.: Postres)" value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} />
          <button type="submit">Crear</button>
        </form>
      
        <p className="cfg-note">Las categorías salen como burbujas en el Mesero, en el orden que fijes aquí.</p>
        </div>
        </div>
      )}
    </>
  )
}
