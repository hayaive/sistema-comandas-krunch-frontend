import { useEffect, useRef, useState } from 'react'
import { useDb } from '../../data/store'
import { getSnapshot } from '../../data/repo'
import { ajustarStock, asignarIconoCategoria, borrarCategoria, borrarFotoPlato, borrarPlato, guardarCartelera, guardarCategoria, guardarPlato, historialStock, intercambiarCategorias, subirFotoPlato, tienePermiso } from '../../data/actions'
import { fotoSrc, mensajeError } from '../../lib/api'
import type { MonedaPrecio, Plato, StockMovimiento, Usuario } from '../../data/types'
import { aBs, aUsd, fmtBs, fmtEquivalente, fmtInput, fmtUsd, parseDecimal, parseMonto } from '../../lib/format'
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


const fmtFechaMov = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('es-VE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Ajustar stock: entra (+) o sale (−) mercadería con motivo, y debajo el
    historial básico de movimientos del plato. */
function StockModal({ plato, onClose }: { plato: Plato; onClose: () => void }) {
  const toast = useToast()
  const { ocupado, run } = useAccion()
  const [signo, setSigno] = useState<1 | -1>(1)
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo] = useState('')
  const [historial, setHistorial] = useState<StockMovimiento[] | null>(null)
  const [errorHist, setErrorHist] = useState('')
  const [recarga, setRecarga] = useState(0)
  const quedan = plato.stockCantidad ?? 0

  useEffect(() => {
    let vigente = true
    setErrorHist('')
    historialStock(plato.id)
      .then((h) => vigente && setHistorial(h))
      .catch((e) => vigente && setErrorHist(mensajeError(e)))
    return () => {
      vigente = false
    }
  }, [plato.id, recarga])

  const aplicar = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = Number(cantidad)
    if (!Number.isInteger(n) || n <= 0) {
      toast('Escribe una cantidad entera mayor que 0')
      return
    }
    if (!motivo.trim()) {
      toast('Escribe el motivo del ajuste (queda en el historial)')
      return
    }
    if (signo < 0 && n > quedan) {
      toast(`No puedes quitar ${n}: de «${plato.nombre}» quedan ${quedan}`)
      return
    }
    const ok = await run(
      () => ajustarStock(plato.id, signo * n, motivo).then(() => true),
      `Stock de «${plato.nombre}» actualizado`,
    )
    if (ok !== undefined) {
      setCantidad('')
      setMotivo('')
      setRecarga((r) => r + 1)
    }
  }

  return (
    <div className="veil on stock-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="cardbox fill side-form stock-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Ajustar stock de ${plato.nombre}`}
        style={{ width: 'min(520px,100%)', maxHeight: '92dvh', overflowY: 'auto' }}
      >
        <h3>
          Ajustar stock · {plato.nombre}
          <button type="button" className="uperm-btn x-close" onClick={onClose} aria-label="Cerrar ajuste de stock">
            ×
          </button>
        </h3>
        <p className="stock-actual">
          {plato.agotadoPorStock || quedan <= 0 ? (
            <span className="stock-badge agotado">Agotado</span>
          ) : (
            <span className={`stock-badge ${quedan <= 5 ? 'bajo' : ''}`}>Stock: {quedan}</span>
          )}
          <span>El ajuste queda registrado con su motivo.</span>
        </p>
        <form className="stock-form" onSubmit={aplicar}>
          <div className="stock-signo" role="group" aria-label="Tipo de ajuste">
            <button type="button" className={signo === 1 ? 'on' : ''} aria-pressed={signo === 1} onClick={() => setSigno(1)}>
              + Agregar
            </button>
            <button type="button" className={signo === -1 ? 'on' : ''} aria-pressed={signo === -1} onClick={() => setSigno(-1)}>
              − Quitar
            </button>
          </div>
          <label>
            Cantidad
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              autoFocus
              placeholder="Ej.: 12"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              required
            />
          </label>
          <label>
            Motivo
            <input
              placeholder={signo === 1 ? 'Ej.: llegó mercadería' : 'Ej.: merma / se dañó'}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={120}
              required
            />
          </label>
          <button type="submit" className="stock-aplicar" disabled={ocupado}>
            {ocupado ? 'Guardando…' : signo === 1 ? 'Agregar al stock' : 'Quitar del stock'}
          </button>
        </form>
        <h4 className="stock-hist-titulo">Últimos movimientos</h4>
        {historial === null && !errorHist && <p className="cfg-note">Cargando historial…</p>}
        {errorHist && (
          <p className="cfg-note" role="alert">
            No se pudo cargar el historial: {errorHist}{' '}
            <button type="button" className="uperm-btn" onClick={() => setRecarga((r) => r + 1)}>
              Reintentar
            </button>
          </p>
        )}
        {historial !== null && historial.length === 0 && (
          <p className="cfg-note">Todavía no hay movimientos registrados para este plato.</p>
        )}
        {historial !== null && historial.length > 0 && (
          <ul className="stock-hist">
            {historial.slice(0, 10).map((m) => (
              <li key={m.id}>
                <span className={`stock-delta ${m.delta >= 0 ? 'entra' : 'sale'}`}>
                  {m.delta >= 0 ? `+${m.delta}` : `−${Math.abs(m.delta)}`}
                </span>
                <span className="stock-hist-inf">
                  <b>{m.motivo || 'Sin motivo'}</b>
                  <small>
                    {m.creadoEl ? fmtFechaMov(m.creadoEl) : ''}
                    {m.usuario ? ` · ${m.usuario}` : ''}
                    {m.stockResultante != null ? ` · quedaron ${m.stockResultante}` : ''}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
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
  const [moneda, setMoneda] = useState<MonedaPrecio>('usd')
  const [fotoUrl, setFotoUrl] = useState(FOTOS_SEMILLA[0])
  const [fotoNueva, setFotoNueva] = useState<string | null>(null)
  const [quitarFoto, setQuitarFoto] = useState(false)
  const [nuevaCat, setNuevaCat] = useState('')
  const [controlarStock, setControlarStock] = useState(false)
  const [stockCantidad, setStockCantidad] = useState('')
  const [stockDe, setStockDe] = useState<Plato | null>(null)
  const [vista, setVista] = useState<'menu' | 'categorias'>('menu')
  const [iconoDe, setIconoDe] = useState<string | null>(null)
  // Guardado atómico (auditoría 2026-12-20): si el plato nuevo ya se creó
  // pero falló la foto o la cartelera, el reintento EDITA ese mismo plato
  // en vez de crear un duplicado.
  const creadoRef = useRef<string | null>(null)

  const categorias = [...db.categorias].sort((a, b) => a.orden - b.orden)
  const lista = db.platos.filter(
    (p) =>
      (filtroCat === 'todas' || p.categoriaId === filtroCat) &&
      p.nombre.toLowerCase().includes(busca.trim().toLowerCase()),
  )

  const abrirNuevo = () => {
    creadoRef.current = null
    setEditando(null)
    setNombre('')
    setPrecio('')
    setMoneda('usd')
    setCategoriaId(categorias[0]?.id ?? '')
    setFotoUrl(FOTOS_SEMILLA[0])
    setFotoNueva(null)
    setQuitarFoto(false)
    setControlarStock(false)
    setStockCantidad('')
    setFormAbierto(true)
  }

  const abrirEditar = (p: Plato) => {
    creadoRef.current = null
    setEditando(p)
    setNombre(p.nombre)
    setPrecio(String(p.precio ?? p.precioUsd))
    setMoneda(p.moneda ?? 'usd')
    setCategoriaId(p.categoriaId)
    setFotoUrl(p.fotoUrl)
    setFotoNueva(null)
    setQuitarFoto(false)
    setControlarStock(p.stockCantidad != null)
    setStockCantidad(p.stockCantidad != null ? String(p.stockCantidad) : '')
    setFormAbierto(true)
  }

  /* Foto real desde el equipo: se reduce a máx. 900 px JPEG en el navegador
     y al guardar se sube a la API (queda en el servidor, no en este equipo). */
  const elegirFoto = (archivo: File | undefined) => {
    if (!archivo) return
    const img = new Image()
    img.onload = () => {
      const MAX = 900
      const escala = Math.min(1, MAX / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * escala))
      canvas.height = Math.max(1, Math.round(img.height * escala))
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(img.src)
      setFotoNueva(canvas.toDataURL('image/jpeg', 0.82))
      setQuitarFoto(false)
    }
    img.onerror = () => toast('Esa imagen no se pudo leer; prueba con otra')
    img.src = URL.createObjectURL(archivo)
  }

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    const precioNum = parseMonto(precio)
    if (!nombre.trim() || !(precioNum > 0) || !categoriaId) {
      toast('Completa nombre, categoría y un precio válido')
      return
    }
    // Auditoría 2026-12-24: la ficha NO sobrescribe el stock absoluto al
    // guardar. Si el plato ya controlaba stock y sigue controlándolo, el
    // campo ni viaja: la cantidad solo cambia por ventas o por «Ajustar
    // stock» (con motivo e historial). Antes, guardar el precio revertía
    // en silencio las ventas/ajustes hechos mientras la ficha estaba abierta.
    const yaControlaba = !!editando && editando.stockCantidad != null
    const stockNum = controlarStock ? Number(stockCantidad) : null
    if (controlarStock && !yaControlaba && (!Number.isInteger(stockNum) || (stockNum as number) < 0)) {
      toast('Escribe la cantidad inicial en stock: un entero de 0 en adelante')
      return
    }
    const datos = {
      nombre: nombre.trim(),
      categoriaId,
      precioUsd: precioNum,
      moneda,
      // Con foto nueva, fotoUrl la pone la subida; sin ella, la elegida (o vacía si la quitó).
      fotoUrl: fotoNueva ? (editando?.fotoUrl ?? '') : quitarFoto ? '' : fotoUrl,
      // Sin «Controlar stock» va null (se vende sin límite); al activarlo va
      // la cantidad inicial; si ya controlaba, se omite (ver arriba).
      ...(yaControlaba && controlarStock ? {} : { stockCantidad: stockNum }),
    }
    const trasGuardar = async (plato: Plato) => {
      if (fotoNueva) await subirFotoPlato(plato.id, fotoNueva)
      else if (quitarFoto && editando && /^\/platos\/[0-9a-f-]{36}\/foto/.test(editando.fotoUrl))
        await borrarFotoPlato(plato.id)
      return plato
    }
    // Id efectivo: el que se edita, o el ya creado en un intento anterior
    // que falló después (foto/cartelera). Reintentar no duplica.
    const idEfectivo = editando?.id ?? creadoRef.current
    const ok = idEfectivo
      ? await run(
          async () => {
            const plato = await trasGuardar(await guardarPlato(idEfectivo, datos))
            // Reintento de un plato nuevo: completar también la cartelera.
            if (!editando && conTv) await guardarCartelera(carteleraCon(plato.id, true))
            return plato
          },
          editando
            ? `«${datos.nombre}» actualizado — ya se ve en el Mesero`
            : `«${datos.nombre}» agregado al menú`,
        )
      : await run(
          async () => {
            const orden = Math.max(0, ...db.platos.map((p) => p.orden)) + 1
            const creado = await guardarPlato(null, { ...datos, disponible: true, enTv: true, orden })
            creadoRef.current = creado.id
            const nuevo = await trasGuardar(creado)
            // El plato nuevo nace «En TV»: entra solo a la primera sección de la
            // cartelera, para que salga en la pantalla sin pasos extra (§6.9).
            if (conTv) await guardarCartelera(carteleraCon(nuevo.id, true))
            return nuevo
          },
          conTv ? `«${datos.nombre}» agregado al menú y a la cartelera de TV` : `«${datos.nombre}» agregado al menú`,
        )
    if (ok) {
      creadoRef.current = null
      setFormAbierto(false)
    }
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
        <div className="split panel one">
        <div className="list-scroll cols">
        {lista.map((p) => (
          <div className="mrow mrow-plato" key={p.id}>
            {p.fotoUrl ? (
              <img className="th" src={fotoSrc(p.fotoUrl)} alt="" />
            ) : (
              <span className="th sin-foto" aria-hidden="true">{p.nombre.charAt(0)}</span>
            )}
            <div className="inf">
              <b>{p.nombre}</b>
              <span>{categorias.find((c) => c.id === p.categoriaId)?.nombre}</span>
              {p.stockCantidad != null &&
                (p.agotadoPorStock || p.stockCantidad <= 0 ? (
                  <span className="stock-badge agotado" title="Controla stock y llegó a 0: el Mesero no lo puede agregar">
                    Agotado
                  </span>
                ) : (
                  <span
                    className={`stock-badge ${p.stockCantidad <= 5 ? 'bajo' : ''}`}
                    title={p.stockCantidad <= 5 ? 'Quedan pocos: el Mesero ve el aviso' : 'Unidades en stock'}
                  >
                    Stock: {p.stockCantidad}
                  </span>
                ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--mut)', fontSize: '.85rem', fontWeight: 700 }}>
              <select
                value={p.moneda ?? 'usd'}
                disabled={ocupado}
                aria-label={`Moneda del precio de ${p.nombre}`}
                title="Moneda en que se fija el precio de este plato"
                onChange={(e) => {
                  // Cambiar la moneda CONVIERTE el monto con la tasa
                  // vigente; antes reinterpretaba el número ($5 → Bs 5).
                  const nueva = e.target.value as MonedaPrecio
                  const actual = p.precio ?? p.precioUsd
                  const tasa = db.config.tasaBcv
                  if (!(tasa > 0)) {
                    toast('Todavía no hay tasa vigente para convertir el precio')
                    return
                  }
                  const convertido = nueva === 'bs' ? aBs(actual, tasa) : aUsd(actual, tasa)
                  void run(
                    () => guardarPlato(p.id, { moneda: nueva, precioUsd: convertido }),
                    nueva === 'bs'
                      ? `«${p.nombre}» ahora se fija en ${fmtBs(convertido)}`
                      : `«${p.nombre}» ahora se fija en ${fmtUsd(convertido)}`,
                  )
                }}
              >
                <option value="usd">$</option>
                <option value="bs">Bs</option>
              </select>
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9., ]*"
                defaultValue={(p.precio ?? p.precioUsd).toFixed(2)}
                key={`${p.id}-${p.precio ?? p.precioUsd}-${p.moneda ?? 'usd'}`}
                onBlur={(e) => {
                  const v = parseMonto(e.target.value)
                  if (v > 0 && v !== (p.precio ?? p.precioUsd)) {
                    void run(() => guardarPlato(p.id, { precioUsd: v }), 'Precio actualizado en el punto de venta')
                  }
                }}
              />
              <span title="Equivalente con la tasa del día">
                ≈ {fmtEquivalente(p.precio ?? p.precioUsd, p.moneda ?? 'usd', db.config.tasaBcv)}
              </span>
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
            {p.stockCantidad != null && (
              <button
                type="button"
                className="uperm-btn"
                disabled={ocupado}
                onClick={() => setStockDe(p)}
                title={`Agregar o quitar unidades de ${p.nombre}, con historial`}
              >
                Ajustar stock
              </button>
            )}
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
        <div className="veil on" onClick={(e) => e.target === e.currentTarget && setFormAbierto(false)}>
        <div className="cardbox fill side-form" role="dialog" aria-modal="true" style={{ width: 'min(520px,100%)', maxHeight: '92dvh', overflowY: 'auto' }}>
          <h3>
            {editando ? `Editar «${editando.nombre}»` : 'Nuevo plato'}
            <button type="button" className="uperm-btn x-close" onClick={() => setFormAbierto(false)} aria-label="Cerrar ficha">
              ×
            </button>
          </h3>
          <div className="box-scroll">
          <form className="newdish plato-form" onSubmit={guardar}>
            <input autoFocus placeholder="Nombre del plato" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <div className="precio-fila">
              <select
                value={moneda}
                onChange={(e) => {
                  // Convertir el monto ya escrito con la tasa vigente,
                  // no reinterpretarlo en la otra moneda.
                  const nueva = e.target.value as MonedaPrecio
                  const actual = parseDecimal(precio)
                  const tasa = db.config.tasaBcv
                  if (nueva !== moneda && Number.isFinite(actual) && actual > 0 && tasa > 0) {
                    setPrecio(fmtInput(nueva === 'bs' ? aBs(actual, tasa) : aUsd(actual, tasa)))
                  }
                  setMoneda(nueva)
                }}
                aria-label="Moneda del precio"
                title="Moneda en que se fija el precio de este plato"
              >
                <option value="usd">$ Dólares</option>
                <option value="bs">Bs Bolívares</option>
              </select>
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9., ]*"
                placeholder={moneda === 'bs' ? 'Precio Bs (ej.: 1000)' : 'Precio $ (ej.: 1.06)'}
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                required
              />
            </div>
            <p className="cfg-note" style={{ margin: 0 }}>
              {moneda === 'bs'
                ? 'Precio fijo en bolívares: el equivalente en $ se calcula con la tasa del día.'
                : 'Precio fijo en dólares: el equivalente en Bs se calcula con la tasa del día.'}
              {precio.trim() &&
                parseMonto(precio) > 0 &&
                ` Hoy equivale a ≈ ${fmtEquivalente(parseMonto(precio), moneda, db.config.tasaBcv)}.`}
            </p>
            <div className="stock-ficha">
              <label className="cfg-check">
                <span>Controlar stock</span>
                <span className="sw">
                  <input
                    type="checkbox"
                    checked={controlarStock}
                    onChange={(e) => {
                      setControlarStock(e.target.checked)
                      if (e.target.checked && stockCantidad === '') setStockCantidad('0')
                    }}
                  />
                  <i />
                </span>
              </label>
              {controlarStock && editando && editando.stockCantidad != null ? (
                <p className="cfg-note" style={{ margin: 0 }}>
                  Quedan{' '}
                  <b>{db.platos.find((x) => x.id === editando.id)?.stockCantidad ?? editando.stockCantidad}</b>{' '}
                  en stock (al momento). Guardar esta ficha no cambia esa cantidad: para
                  corregirla usa «Ajustar stock», que pide motivo y deja historial.
                </p>
              ) : controlarStock ? (
                <label className="stock-cantidad">
                  Cantidad inicial en stock
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="Ej.: 20"
                    value={stockCantidad}
                    onChange={(e) => setStockCantidad(e.target.value)}
                    required
                  />
                </label>
              ) : null}
              <p className="cfg-note" style={{ margin: 0 }}>
                {controlarStock
                  ? 'Cada venta descuenta una unidad. Al llegar a 0 el plato se muestra «Agotado» y el Mesero no lo puede agregar; con 5 o menos avisa «Quedan N».'
                  : 'Sin control, el plato se vende sin límite, como siempre.'}
              </p>
              {editando && editando.stockCantidad != null && controlarStock && (
                <button type="button" className="uperm-btn" onClick={() => setStockDe(editando)}>
                  Ajustar stock con motivo e historial
                </button>
              )}
            </div>
            <button type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : editando ? 'Guardar' : 'Agregar'}</button>
          </form>
          <div className="foto-picker">
            <span>Foto:</span>
            {(fotoNueva || (!quitarFoto && fotoUrl)) && (
              <span className="foto-subida">
                <img src={fotoNueva ?? fotoSrc(fotoUrl)} alt="Foto del plato" />
              </span>
            )}
            <label className="foto-upload">
              Subir foto desde el equipo
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  elegirFoto(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            {(fotoNueva || fotoUrl) && !quitarFoto && (
              <button
                type="button"
                className="uperm-btn peligro"
                onClick={() => {
                  setFotoNueva(null)
                  setQuitarFoto(true)
                }}
              >
                Quitar foto
              </button>
            )}
          </div>
          <div className="foto-picker">
            <span>o de referencia:</span>
            {FOTOS_SEMILLA.map((f) => (
              <button
                key={f}
                type="button"
                className={!fotoNueva && !quitarFoto && fotoUrl === f ? 'on' : ''}
                onClick={() => {
                  setFotoUrl(f)
                  setFotoNueva(null)
                  setQuitarFoto(false)
                }}
                aria-label={`Usar foto de referencia ${f}`}
              >
                <img src={f} alt="" />
              </button>
            ))}
          </div>
          <p className="cfg-note">
            Sube la foto real del plato desde tu equipo o el teléfono; se reduce sola para que cargue rápido y
            queda guardada en el servidor.
          </p>
          </div>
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
                  onClick={() => {
                    const id = iconoDe
                    setIconoDe(null)
                    asignarIconoCategoria(id, ico.clave)
                      .then(() => toast(`Icono «${ico.nombre}» puesto`))
                      .catch((e) => toast(mensajeError(e)))
                  }}
                >
                  <img src={ico.src} alt="" />
                </button>
              ))}
              <button
                type="button"
                className="ninguno"
                onClick={() => {
                  const id = iconoDe
                  setIconoDe(null)
                  asignarIconoCategoria(id, null)
                    .then(() => toast('Sin icono: se verá la foto del primer plato'))
                    .catch((e) => toast(mensajeError(e)))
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
      {stockDe && (
        <StockModal
          plato={db.platos.find((p) => p.id === stockDe.id) ?? stockDe}
          onClose={() => setStockDe(null)}
        />
      )}
    </>
  )
}
