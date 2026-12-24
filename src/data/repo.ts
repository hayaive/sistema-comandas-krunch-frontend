/* ==========================================================================
   Capa de datos — store en memoria hidratado desde la API.
   La base de datos (vía API) es la única fuente de verdad: aquí solo se
   guarda el último snapshot que devolvió el servidor, se mapea la forma de
   la API a los tipos del frontend (adaptadores) y se notifica a las vistas.
   Nada de negocio se guarda en el navegador.
   Cada recurso se pide solo si el permiso del usuario lo permite (la API
   respondería 403); si no, queda vacío.
   ========================================================================== */
import type {
  Cartelera, Categoria, Cierre, DB, MetodoPago, Pago, Pedido, PedidoEstado, Permiso, Plato, Rol,
  TasaHistorial, Usuario,
} from './types'
import { api, miPerfil, todas } from '../lib/api'
import { normalizarCartelera, perfilesDe } from './cartelera'

// La base vivía en localStorage hasta v1.2: se limpia la clave vieja al arrancar.
try {
  localStorage.removeItem('krunch-db-v1')
} catch {
  /* sin acceso a localStorage: nada que limpiar */
}

/* --------------------------- adaptadores API → UI --------------------------- */

type Ref = { id: string; nombre: string } | null
const nombreDe = (r: Ref | string | null | undefined): string | null =>
  r == null ? null : typeof r === 'string' ? r : r.nombre

export interface PedidoApi {
  id: string
  jornadaNumero: number
  numeroDia: number
  estado: PedidoEstado
  tipo: Pedido['tipo']
  referencia: string
  notaGeneral: string
  totalUsd: number
  totalBs?: number | null
  tasaBcv?: number | null
  creadoEl: string
  listoEl: string | null
  cobradoEl: string | null
  motivoAnulacion: string | null
  tomadoPor: Ref
  anuladoPor: Ref
  editadoEn?: string | null
  editadoPor?: Ref | string | null
  items: Pedido['items']
}
export const aPedido = (p: PedidoApi): Pedido => ({
  id: p.id,
  numeroDia: p.numeroDia,
  jornada: p.jornadaNumero,
  estado: p.estado,
  tipo: p.tipo,
  referencia: p.referencia,
  notaGeneral: p.notaGeneral,
  tomadoPorId: p.tomadoPor?.id ?? '',
  tomadoPorNombre: p.tomadoPor?.nombre ?? '',
  totalUsd: p.totalUsd,
  totalBs: p.totalBs ?? null,
  tasaBcv: p.tasaBcv ?? null,
  creadoEl: p.creadoEl,
  listoEl: p.listoEl,
  cobradoEl: p.cobradoEl,
  anuladoPor: nombreDe(p.anuladoPor),
  motivoAnulacion: p.motivoAnulacion,
  editadoEl: p.editadoEn ?? null,
  editadoPor: nombreDe(p.editadoPor),
  items: p.items.map((i) => ({
    ...i,
    moneda: i.moneda ?? 'usd',
    precio: i.precio ?? i.precioUsd,
    precioBs: i.precioBs ?? null,
  })),
})

export interface PagoApi {
  id: string
  numero?: number
  pedidoId: string
  numeroDia: number
  metodo: { id: string; nombre: string; moneda: 'usd' | 'bs' }
  montoUsd: number
  montoBs: number | null
  vueltoUsd?: number | null
  vueltoBs?: number | null
  tasaBcv: number
  cobradoPor: Ref
  creadoEl: string
}
export const aPago = (p: PagoApi): Pago => ({
  id: p.id,
  numero: p.numero ?? 0,
  pedidoId: p.pedidoId,
  numeroDia: p.numeroDia,
  metodoId: p.metodo.id,
  metodoNombre: p.metodo.nombre,
  montoUsd: p.montoUsd,
  montoBs: p.montoBs,
  vueltoUsd: p.vueltoUsd ?? null,
  vueltoBs: p.vueltoBs ?? null,
  tasaBcv: p.tasaBcv,
  cobradoPor: nombreDe(p.cobradoPor) ?? '',
  creadoEl: p.creadoEl,
})

export interface CierreApi {
  id: string
  numero: number
  cerradaEl: string
  fecha: string
  cerradaPor: Ref
  totalUsd: number
  numPedidos: number
  ticketPromedio: number
  desglose: { metodo: string; cantidad: number; montoUsd: number; montoBs: number | null }[]
}
export const aCierre = (c: CierreApi): Cierre => ({
  id: c.id,
  jornada: c.numero,
  fecha: c.fecha,
  totalUsd: c.totalUsd,
  numPedidos: c.numPedidos,
  ticketPromedio: c.ticketPromedio,
  desgloseMetodos: c.desglose.map((d) => ({ ...d, montoBs: d.montoBs ?? 0 })),
  cerradoPor: nombreDe(c.cerradaPor) ?? '',
  creadoEl: c.cerradaEl,
})

interface TasaApi {
  id: string
  numero?: number
  tasa: number
  creadoEl: string
  cambiadoPor: Ref | string
  tasaAnterior?: number | null
  /** 'semilla' | 'manual' | 'bcv'; si no viene, se trata como manual. */
  origen?: string | null
}
const aTasa = (t: TasaApi): TasaHistorial => ({
  id: t.id,
  numero: t.numero ?? 0,
  origen: t.origen === 'bcv' || t.origen === 'semilla' ? t.origen : 'manual',
  tasaAnterior: t.tasaAnterior ?? null,
  tasaNueva: t.tasa,
  cambiadoPor: nombreDe(t.cambiadoPor),
  creadoEl: t.creadoEl,
})

export type CarteleraApi = Cartelera & { tvActiva: boolean }

interface UsuarioApi {
  id: string
  username: string
  nombre: string
  activo: boolean
  creadoEl: string
  rol: { id: string; nombre: string }
  ultimaSesion: string | null
}

/* ------------------------------- el store ------------------------------- */

const vacia = (): DB => ({
  listo: false,
  categorias: [],
  platos: [],
  pedidos: [],
  pagos: [],
  cierres: [],
  tasaHistorial: [],
  usuarios: [],
  roles: [],
  metodos: [],
  config: {
    nombreNegocio: 'Krunch',
    datosTicket: '',
    tasaBcv: 0,
    ticketAnchoMm: 80,
    tvActiva: true,
    cartelera: {
      plantilla: 'grid',
      titulo: '',
      mostrarPrecios: true,
      incluirPedidosListos: true,
      segundosPorPantalla: 9,
      perfiles: [],
      secciones: [],
    },
  },
  tasaVigente: null,
  vivos: null,
})

let current: DB = vacia()
let perms = new Set<Permiso>()
const listeners = new Set<() => void>()
const puede = (...ps: Permiso[]) => ps.some((p) => perms.has(p))

export const getSnapshot = (): DB => current

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Aplica al snapshot lo que devolvió el servidor y notifica a las vistas. */
export function aplicar(parche: Partial<DB> | ((db: DB) => Partial<DB>)): void {
  const p = typeof parche === 'function' ? parche(current) : parche
  current = { ...current, ...p, config: { ...current.config, ...p.config } }
  listeners.forEach((fn) => fn())
}

const contarVivos = (pedidos: Pedido[]) => ({
  cocina: pedidos.filter((p) => p.estado === 'cocina').length,
  cobrar: pedidos.filter((p) => p.estado === 'cobrar').length,
})

/** Cómo se carga cada recurso desde la API. */
const cargas = {
  catalogo: async (): Promise<Partial<DB>> => {
    const [categorias, crudos] = await Promise.all([todas<Categoria>('/categorias'), todas<Plato>('/platos')])
    // Sin control de stock (o API anterior): null/false, el flujo de siempre.
    const platos = crudos.map((p) => ({
      ...p,
      stockCantidad: p.stockCantidad ?? null,
      agotadoPorStock: p.agotadoPorStock ?? (p.stockCantidad != null && p.stockCantidad <= 0),
    }))
    return { categorias, platos }
  },
  pedidos: async (): Promise<Partial<DB>> => {
    if (puede('cifras', 'cocina', 'cobrar')) {
      // Con cifras: todos los de la jornada actual (Resumen). Si no, el tablero vivo.
      const pedidos = (await todas<PedidoApi>(puede('cifras') ? '/pedidos' : '/cocina/pedidos')).map(aPedido)
      return { pedidos, vivos: contarVivos(pedidos) }
    }
    if (puede('pedidos')) {
      // El Mesero no puede listar pedidos: toma los números vivos de la vista pública de la TV.
      const tv = await api.publico<{ pedidos?: { enCocina: number[]; listos: number[] } | null }>('/tv')
      return { vivos: tv.pedidos ? { cocina: tv.pedidos.enCocina.length, cobrar: tv.pedidos.listos.length } : null }
    }
    return {}
  },
  pagos: async (): Promise<Partial<DB>> =>
    puede('cobrar', 'cierre', 'cifras') ? { pagos: (await todas<PagoApi>('/pagos')).map(aPago) } : {},
  // ponytail: solo los últimos 100 cierres / cambios de tasa; paginar en la UI si el historial importa más atrás.
  cierres: async (): Promise<Partial<DB>> =>
    puede('cierre', 'cifras') ? { cierres: (await todas<CierreApi>('/jornadas/cierres', 100)).map(aCierre) } : {},
  tasa: async (): Promise<Partial<DB>> => {
    const t = aTasa(await api.get<TasaApi>('/tasa'))
    return { tasaVigente: t, config: { tasaBcv: t.tasaNueva } as DB['config'] }
  },
  tasaHistorial: async (): Promise<Partial<DB>> =>
    puede('tasa') ? { tasaHistorial: (await todas<TasaApi>('/tasa/historial', 100)).map(aTasa) } : {},
  metodos: async (): Promise<Partial<DB>> => ({ metodos: await todas<MetodoPago>('/metodos-pago') }),
  config: async (): Promise<Partial<DB>> => {
    const c = await api.get<Pick<DB['config'], 'nombreNegocio' | 'datosTicket' | 'ticketAnchoMm'>>('/configuracion')
    return { config: c as DB['config'] }
  },
  cartelera: async (): Promise<Partial<DB>> =>
    puede('tv')
      ? carteleraAParche(await api.get<CarteleraApi>('/cartelera'), current.config.cartelera.perfiles)
      : {},
  usuarios: async (): Promise<Partial<DB>> => {
    if (!puede('usuarios')) return {}
    const [roles, usuarios] = await Promise.all([todas<Rol>('/roles'), todas<UsuarioApi>('/usuarios')])
    const permisosDe = new Map(roles.map((r) => [r.id, r.permisos]))
    return { roles, usuarios: usuarios.map((u): Usuario => ({ ...u, permisos: permisosDe.get(u.rol.id) ?? [] })) }
  },
}
export type Recurso = keyof typeof cargas

export const carteleraAParche = (
  { tvActiva, ...cartelera }: CarteleraApi,
  perfilesPrevios: Cartelera['perfiles'] = [],
): Partial<DB> => ({
  // Si la API aún no devuelve perfiles, se conservan los que ya tenía la UI
  // (la raíz que sí devuelve manda sobre tv1 al normalizar).
  config: {
    tvActiva,
    cartelera: normalizarCartelera({
      ...cartelera,
      perfiles: cartelera.perfiles?.length
        ? cartelera.perfiles
        : perfilesDe({ ...cartelera, perfiles: perfilesPrevios.filter((p) => p.id === 'tv2') }),
    }),
  } as DB['config'],
})

/* Un sondeo lento no debe pisar una recarga más nueva del mismo recurso. */
const seq: Partial<Record<Recurso, number>> = {}
async function cargar(r: Recurso): Promise<Partial<DB>> {
  const n = (seq[r] = (seq[r] ?? 0) + 1)
  const parche = await cargas[r]()
  return seq[r] === n ? parche : {}
}

/** Vuelve a pedir esos recursos a la API y los aplica juntos. */
export async function refrescar(...recursos: Recurso[]): Promise<void> {
  const parches = await Promise.all(recursos.map(cargar))
  aplicar((db) => {
    const p = Object.assign({}, ...parches) as Partial<DB>
    p.config = Object.assign({}, db.config, ...parches.map((x) => x.config ?? {}))
    return p
  })
}

/** Primera carga tras el login (o al restaurar la sesión). */
export async function hidratar(usuario: Usuario): Promise<void> {
  perms = new Set(usuario.permisos)
  firmaPerfil = firmar(usuario)
  await refrescar(...(Object.keys(cargas) as Recurso[]))
  aplicar({ listo: true })
}

/** Al cerrar sesión: no queda nada del negocio en memoria. */
export function vaciar(): void {
  perms = new Set()
  firmaPerfil = ''
  aplicar(vacia())
}

/* Permisos frescos sin relogin (auditoría 2026-12-20): el sondeo relee
   /auth/me y, si el rol/permisos cambiaron desde otro equipo, avisa a la
   app para que la UI se ajuste sola. */
let alCambiarPermisos: ((u: Usuario) => void) | null = null
export const onPermisosCambiados = (fn: (u: Usuario) => void) => {
  alCambiarPermisos = fn
}
let firmaPerfil = ''
const firmar = (u: Usuario) =>
  JSON.stringify([u.activo, u.nombre, u.rol.id, [...u.permisos].sort()])

async function revisarPermisos(): Promise<boolean> {
  const u = await miPerfil()
  const firma = firmar(u)
  if (firma === firmaPerfil) return false
  firmaPerfil = firma
  perms = new Set(u.permisos)
  alCambiarPermisos?.(u)
  return true
}

/** Mantiene al día lo que cambia desde otros equipos. */
export function iniciarSondeo(): () => void {
  // ponytail: polling cada 8 s de lo operativo (pedidos, pagos, tasa) y
  // cada ~24 s del resto (catálogo, métodos, cartelera, usuarios, config,
  // cierres y permisos): antes un plato/método cambiado en otro equipo no
  // aparecía aquí hasta recargar (auditoría 2026-12-20). El upgrade es
  // SSE/websocket desde la API.
  let ciclo = 0
  const sondear = () => {
    if (document.hidden) return
    ciclo += 1
    const lento = ciclo % 3 === 0
    const antes = current.tasaVigente?.id
    void (async () => {
      // Primero permisos: si ganaron alguno, sus recursos ya entran en este ciclo.
      const cambiaron = lento ? await revisarPermisos().catch(() => false) : false
      if (cambiaron) {
        await refrescar(...(Object.keys(cargas) as Recurso[]))
        return
      }
      await refrescar(
        'pedidos',
        'pagos',
        'tasa',
        ...(lento
          ? (['catalogo', 'metodos', 'config', 'cartelera', 'usuarios', 'cierres'] as Recurso[])
          : []),
      )
      if (current.tasaVigente?.id !== antes) await refrescar('tasaHistorial')
    })().catch(() => {
      /* sin conexión: se reintenta en el próximo ciclo */
    })
  }
  const t = setInterval(sondear, 8000)
  // Al volver a la app (desbloquear el teléfono, cambiar de pestaña): ya.
  const alVolver = () => {
    if (!document.hidden) sondear()
  }
  document.addEventListener('visibilitychange', alVolver)
  return () => {
    clearInterval(t)
    document.removeEventListener('visibilitychange', alVolver)
  }
}
