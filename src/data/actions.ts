/* Acciones del negocio: cada mutación va a la API (que firma con el usuario
   de la sesión y aplica las reglas del §7) y luego el store se actualiza con
   lo que devuelve el servidor. Números de pedido, totales, tasas congeladas
   y cierres los calcula la API, nunca el cliente. Los errores se propagan
   con el mensaje de la API para mostrarlos en el toast. */
import type { Cartelera, Categoria, Cierre, MetodoPago, Pago, Pedido, Permiso, Plato, Rol, StockMovimiento, Usuario } from './types'
import { carteleraConPerfiles, perfilesDe, SEGUNDOS_MINIMOS } from './cartelera'

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
import { api } from '../lib/api'
import {
  aCierre, aPago, aPedido, aplicar, carteleraAParche, getSnapshot, refrescar,
  type CarteleraApi, type CierreApi, type PagoApi, type PedidoApi,
} from './repo'

export interface CartLinea {
  platoId: string
  cantidad: number
  nota: string
}

/** Enviar = imprimir (§5.3): crea el pedido en «cocina»; la API asigna el correlativo del día. */
export async function enviarPedido(lineas: CartLinea[], referencia: string, notaGeneral: string): Promise<Pedido> {
  const pedido = aPedido(
    await api.post<PedidoApi>('/pedidos', {
      items: lineas.map((l) => ({ platoId: l.platoId, cantidad: l.cantidad, nota: l.nota.trim() })),
      referencia: referencia.trim(),
      notaGeneral: notaGeneral.trim(),
    }),
  )
  // El catálogo también: vender descuenta stock y el Mesero debe verlo ya.
  void refrescar('pedidos', 'catalogo').catch(() => {})
  return pedido
}

/** Línea de edición: con `itemId` la API conserva nombre/precio ya copiados (§9). */
export interface EditLinea {
  itemId?: string
  platoId: string | null
  cantidad: number
  nota: string
}

/** Edita una comanda en cocina o por cobrar (PATCH /pedidos/:id). 409 si ya no está en esos estados. */
export async function editarPedido(
  pedidoId: string,
  lineas: EditLinea[],
  referencia: string,
  notaGeneral: string,
): Promise<Pedido> {
  const pedido = aPedido(
    await api.patch<PedidoApi>(`/pedidos/${pedidoId}`, {
      items: lineas
        .filter((l) => l.cantidad > 0)
        .map((l) => ({ ...(l.itemId ? { itemId: l.itemId } : {}), platoId: l.platoId, cantidad: l.cantidad, nota: l.nota.trim() })),
      referencia: referencia.trim(),
      notaGeneral: notaGeneral.trim(),
    }),
  )
  await refrescar('pedidos', 'catalogo')
  return pedido
}

export async function marcarListo(pedidoId: string): Promise<void> {
  // Optimista: la pantalla responde al instante; la API confirma detrás
  // (Elis 2026-12-14: se quedaba «pegado» esperando la red).
  aplicar((db) => ({
    pedidos: db.pedidos.map((p) => (p.id === pedidoId ? { ...p, estado: 'cobrar' as const } : p)),
  }))
  try {
    await api.post(`/cocina/pedidos/${pedidoId}/listo`)
  } catch (e) {
    void refrescar('pedidos').catch(() => {})
    throw e
  }
  void refrescar('pedidos').catch(() => {})
}

/** Cobro simple: un método, con el monto RECIBIDO real (Elis 2026-12-14:
    si es menor que el total no se procesa; si es mayor, la API registra el
    vuelto). Si el método es en Bs va también `montoBs` con los bolívares
    EXACTOS que entregó el cliente: convertir a $ y que la API reconstruya
    los Bs perdía centavos (auditoría 2026-12-20, hallazgo 4: Bs 5.000 a
    tasa 939 quedaba registrado como Bs 4.995,48). La API congela SU tasa. */
export async function cobrarPedido(
  pedidoId: string,
  metodoId: string,
  montoUsd?: number,
  montoBs?: number,
): Promise<Pago[]> {
  const cuerpo = {
    metodoId,
    ...(montoUsd !== undefined ? { montoUsd } : {}),
    ...(montoBs !== undefined ? { montoBs } : {}),
  }
  const pagos = (await api.post<PagoApi[]>(`/pedidos/${pedidoId}/cobro`, cuerpo)).map(aPago)
  aplicar((db) => ({
    pedidos: db.pedidos.map((p) => (p.id === pedidoId ? { ...p, estado: 'pagado' as const } : p)),
    pagos: [...db.pagos, ...pagos],
  }))
  void refrescar('pedidos', 'pagos').catch(() => {})
  return pagos
}

/** Pago mixto: partes por método; la suma recibida debe ser >= total (el
    excedente es vuelto). Cada parte en Bs lleva su `montoBs` real. */
export async function cobrarMixto(
  pedidoId: string,
  partes: { metodoId: string; montoUsd: number; montoBs?: number }[],
): Promise<Pago[]> {
  const pagos = (await api.post<PagoApi[]>(`/pedidos/${pedidoId}/cobro`, { pagos: partes })).map(aPago)
  aplicar((db) => ({
    pedidos: db.pedidos.map((p) => (p.id === pedidoId ? { ...p, estado: 'pagado' as const } : p)),
    pagos: [...db.pagos, ...pagos],
  }))
  void refrescar('pedidos', 'pagos').catch(() => {})
  return pagos
}

/** Anulación con motivo, registrada (§15.2). El pedido anulado NO suma en el cierre. */
export async function anularPedido(pedidoId: string, motivo: string): Promise<void> {
  aplicar((db) => ({
    pedidos: db.pedidos.map((p) =>
      p.id === pedidoId ? { ...p, estado: 'anulado' as const, motivoAnulacion: motivo.trim() } : p,
    ),
  }))
  try {
    await api.post(`/pedidos/${pedidoId}/anular`, { motivo: motivo.trim() })
  } catch (e) {
    void refrescar('pedidos', 'pagos').catch(() => {})
    throw e
  }
  void refrescar('pedidos', 'pagos', 'catalogo').catch(() => {})
}

/** Cierra la jornada abierta y abre la siguiente (409 si quedan pedidos en cocina o por cobrar). */
export async function cerrarDia(): Promise<Cierre> {
  const cierre = aCierre(await api.post<CierreApi>('/jornadas/actual/cierre'))
  await refrescar('pedidos', 'pagos', 'cierres')
  return cierre
}

/** Cambiar la tasa agrega un registro INMUTABLE al historial (§7.9). false = era igual a la vigente. */
export async function guardarTasa(nueva: number): Promise<boolean> {
  const r = await api.post<{ cambiada: boolean }>('/tasa', { tasa: nueva })
  await refrescar('tasa', 'tasaHistorial')
  return r.cambiada
}

/** Fuerza la sincronización con el BCV (POST /tasa/sincronizar). false = ya estaba al día.
    409 (valor fuera de rango) y 502 (sin fuente) llegan como error con el mensaje de la API. */
export async function sincronizarTasa(): Promise<boolean> {
  const r = await api.post<{ cambiada: boolean }>('/tasa/sincronizar')
  await refrescar('tasa', 'tasaHistorial')
  return r.cambiada
}

export async function guardarNegocio(cambios: Partial<{ nombreNegocio: string; datosTicket: string; ticketAnchoMm: 58 | 80 }>) {
  await api.patch('/configuracion', cambios)
  await refrescar('config')
}

/* ------------------------------ catálogo ------------------------------ */

/* agotadoPorStock lo deriva la API del stock: nunca se envía. */
type PlatoDatos = Omit<Plato, 'id' | 'creadoEl' | 'precio' | 'agotadoPorStock'>

/** Crea (sin id) o actualiza un plato. Devuelve el plato que guardó la API. */
export async function guardarPlato(id: string | null, datos: Partial<PlatoDatos>): Promise<Plato> {
  const plato = id ? await api.patch<Plato>(`/platos/${id}`, datos) : await api.post<Plato>('/platos', datos)
  await refrescar('catalogo')
  return plato
}

/** Sube la foto real del plato (dataURL ya reducido a máx. 900 px en el
    navegador); la API la guarda y apunta fotoUrl a /platos/:id/foto?v=… */
export async function subirFotoPlato(id: string, dataUrl: string): Promise<void> {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl)
  if (!m) throw new Error('La foto no es una imagen válida')
  await api.put(`/platos/${id}/foto`, { tipo: m[1], datos: m[2] })
  await refrescar('catalogo')
}

/** Quita la foto subida del plato (fotoUrl queda vacía). */
export async function borrarFotoPlato(id: string): Promise<void> {
  await api.del(`/platos/${id}/foto`)
  await refrescar('catalogo')
}

/** Elimina un plato del menú. El historial no se toca: pedido_items copia
    nombre y precio, y su plato_id queda en null (on delete set null). */
export async function borrarPlato(id: string): Promise<void> {
  await api.del(`/platos/${id}`)
  await refrescar('catalogo')
}

/** Ajuste manual de stock (+ entra, − sale) con motivo, registrado en el historial. */
export async function ajustarStock(platoId: string, delta: number, motivo: string): Promise<void> {
  await api.post(`/platos/${platoId}/stock/ajuste`, { delta, motivo: motivo.trim() })
  await refrescar('catalogo')
}

/* El historial se lee tolerante a los nombres de campo: lo que importa en
   pantalla es cuánto se movió, por qué, cuándo y cuánto quedó. */
type MovimientoApi = Record<string, unknown>
const textoDe = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v : v && typeof v === 'object' && 'nombre' in v ? textoDe((v as { nombre: unknown }).nombre) : null
const numeroDe = (...vs: unknown[]): number | null => {
  for (const v of vs) if (typeof v === 'number' && Number.isFinite(v)) return v
  return null
}

/** Últimos movimientos de stock del plato, del más reciente al más viejo. */
export async function historialStock(platoId: string): Promise<StockMovimiento[]> {
  const r = await api.get<MovimientoApi[] | { items?: MovimientoApi[]; movimientos?: MovimientoApi[] }>(
    `/platos/${platoId}/stock/historial`,
  )
  const lista = Array.isArray(r) ? r : (r.items ?? r.movimientos ?? [])
  return lista
    .map((m, i): StockMovimiento => ({
      id: textoDe(m.id) ?? `mov-${i}`,
      delta: numeroDe(m.delta, m.cantidad, m.movimiento) ?? 0,
      motivo: textoDe(m.motivo) ?? textoDe(m.razon) ?? textoDe(m.descripcion) ?? textoDe(m.tipo) ?? textoDe(m.origen) ?? '',
      stockResultante: numeroDe(m.stockResultante, m.cantidadResultante, m.stockNuevo, m.nuevoStock, m.stockDespues, m.saldo),
      creadoEl: textoDe(m.creadoEl) ?? textoDe(m.creadoEn) ?? textoDe(m.fecha) ?? textoDe(m.createdAt) ?? '',
      usuario: textoDe(m.usuarioNombre) ?? textoDe(m.creadoPorNombre) ?? textoDe(m.usuario) ?? textoDe(m.creadoPor),
    }))
    .sort((a, b) => Date.parse(b.creadoEl) - Date.parse(a.creadoEl))
}

export async function guardarCategoria(id: string | null, datos: Partial<Omit<Categoria, 'id'>>): Promise<void> {
  // La respuesta ya trae la categoría guardada: se aplica al snapshot sin
  // volver a pedir todo el catálogo (cada viaje a la API tarda ~0,5 s).
  const guardada = id
    ? await api.patch<Categoria>(`/categorias/${id}`, datos)
    : await api.post<Categoria>('/categorias', datos)
  aplicar((db) => ({
    categorias: id
      ? db.categorias.map((c) => (c.id === id ? guardada : c))
      : [...db.categorias, guardada],
  }))
}

/** Asigna el icono 3D de una categoría al instante (optimista): la burbuja
    cambia ya y el PATCH viaja detrás; si la API falla, se revierte. */
export async function asignarIconoCategoria(id: string, icono: string | null): Promise<void> {
  const antes = getSnapshot().categorias.find((c) => c.id === id)?.icono ?? null
  aplicar((db) => ({
    categorias: db.categorias.map((c) => (c.id === id ? { ...c, icono } : c)),
  }))
  try {
    const guardada = await api.patch<Categoria>(`/categorias/${id}`, { icono })
    aplicar((db) => ({
      categorias: db.categorias.map((c) => (c.id === id ? guardada : c)),
    }))
  } catch (e) {
    aplicar((db) => ({
      categorias: db.categorias.map((c) => (c.id === id ? { ...c, icono: antes } : c)),
    }))
    throw e
  }
}

/** Intercambia el orden de dos categorías. */
export async function intercambiarCategorias(a: Categoria, b: Categoria): Promise<void> {
  // Optimista y en paralelo: sin esperar dos PATCH en serie ni recargar el catálogo.
  aplicar((db) => ({
    categorias: db.categorias.map((c) =>
      c.id === a.id ? { ...c, orden: b.orden } : c.id === b.id ? { ...c, orden: a.orden } : c,
    ),
  }))
  try {
    await Promise.all([
      api.patch(`/categorias/${a.id}`, { orden: b.orden }),
      api.patch(`/categorias/${b.id}`, { orden: a.orden }),
    ])
  } catch (e) {
    await refrescar('catalogo').catch(() => {})
    throw e
  }
}

/** Elimina una categoría vacía. Si tiene platos, la API responde 409
    (platos.categoria_id es on delete restrict): hay que moverlos o borrarlos antes. */
export async function borrarCategoria(id: string): Promise<void> {
  await api.del(`/categorias/${id}`)
  await refrescar('catalogo')
}

/** Elimina un método sin cobros. Si ya cobró, la API responde 409:
    hay que desactivarlo para que deje de ofrecerse al cobrar. */
export async function borrarMetodo(id: string): Promise<void> {
  await api.del(`/metodos-pago/${id}`)
  await refrescar('metodos')
}

export async function guardarMetodo(id: string | null, datos: Partial<Omit<MetodoPago, 'id' | 'clave'>>): Promise<void> {
  if (id) await api.patch(`/metodos-pago/${id}`, datos)
  else await api.post('/metodos-pago', datos)
  await refrescar('metodos')
}

/** Reemplaza la cartelera completa: contenido + perfiles TV 1/TV 2
    (cada uno con las secciones que muestra).
    La raíz del PUT espeja tv1 por compatibilidad; la API sincroniza
    `platos.enTv` con la membresía de las secciones. */
export async function guardarCartelera(cart: Cartelera, tvActiva = getSnapshot().config.tvActiva): Promise<void> {
  const normalizada = carteleraConPerfiles(cart, perfilesDe(cart))
  const corto = normalizada.perfiles.find(
    (p) => !Number.isFinite(p.segundosPorPantalla) || p.segundosPorPantalla < SEGUNDOS_MINIMOS,
  )
  if (corto)
    throw new Error(
      `${corto.nombre}: los segundos por pantalla deben ser ${SEGUNDOS_MINIMOS} o más. No se guardó nada.`,
    )
  // Optimista: la vista se mueve al instante y luego queda lo que guardó el servidor.
  aplicar((db) => ({ config: { ...db.config, cartelera: normalizada, tvActiva } }))
  try {
    const r = await api.put<CarteleraApi>('/cartelera', {
      tvActiva,
      plantilla: normalizada.plantilla,
      titulo: normalizada.titulo,
      mostrarPrecios: normalizada.mostrarPrecios,
      incluirPedidosListos: normalizada.incluirPedidosListos,
      segundosPorPantalla: normalizada.segundosPorPantalla,
      perfiles: normalizada.perfiles,
      // El id viaja para que la sección lo conserve entre guardados y la
      // selección por televisor (seccionIds) no se pierda.
      secciones: normalizada.secciones.map((s) => ({
        ...(ES_UUID.test(s.id) ? { id: s.id } : {}),
        titulo: s.titulo,
        platoIds: s.platoIds,
      })),
    })
    aplicar(carteleraAParche(r, normalizada.perfiles))
  } catch (e) {
    void refrescar('cartelera').catch(() => {})
    throw e
  }
  await refrescar('catalogo')
}

/* --------------------------- usuarios y roles --------------------------- */

export async function guardarUsuario(
  id: string | null,
  datos: Partial<{ username: string; nombre: string; password: string; rolId: string; activo: boolean }>,
): Promise<void> {
  if (id) await api.patch(`/usuarios/${id}`, datos)
  else await api.post('/usuarios', datos)
  await refrescar('usuarios')
}

export async function borrarUsuario(id: string): Promise<void> {
  await api.del(`/usuarios/${id}`)
  await refrescar('usuarios')
}

export async function guardarRol(id: string | null, datos: Partial<Pick<Rol, 'nombre' | 'permisos'>>): Promise<void> {
  if (id) await api.patch(`/roles/${id}`, datos)
  else await api.post('/roles', datos)
  await refrescar('usuarios')
}

export async function borrarRol(id: string): Promise<void> {
  await api.del(`/roles/${id}`)
  await refrescar('usuarios')
}

export function tienePermiso(usuario: Usuario | null | undefined, permiso: Permiso): boolean {
  return !!usuario && usuario.activo && usuario.permisos.includes(permiso)
}

/** Reinicio de datos de prueba: borra platos, ventas y cierres en la API;
    deja categorías, usuarios y configuración. Solo permiso «usuarios». */
export async function reiniciarDatosPrueba(): Promise<{
  platos: number
  pedidos: number
  pagos: number
  jornadas: number
}> {
  const r = await api.post<{ platos: number; pedidos: number; pagos: number; jornadas: number }>(
    '/sistema/reiniciar',
    { confirmar: 'REINICIAR' },
  )
  await refrescar('catalogo', 'pedidos', 'pagos', 'cierres', 'cartelera')
  return r
}
