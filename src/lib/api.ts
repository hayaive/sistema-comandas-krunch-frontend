/* Cliente HTTP de la API (NestJS). Toda llamada lleva el access token; ante
   un 401 se refresca UNA vez (un solo refresh en vuelo aunque fallen varias
   llamadas a la vez: el refresh token rota y reusarlo revoca la sesión) y,
   si el refresh falla, se cierra la sesión. Respuesta uniforme de la API:
   { status, path, data, metadata }; en errores data = { message }. */
import type { Permiso, Usuario } from '../data/types'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3100'

/** Las fotos subidas viven en la API (/platos/:id/foto?v=…): se les antepone
    su origen. Las de referencia (/platos/plato-*.jpg) y las URL externas van tal cual. */
export const fotoSrc = (fotoUrl: string): string =>
  /^\/platos\/[0-9a-f-]{36}\/foto/.test(fotoUrl) ? API + fotoUrl : fotoUrl
const KEY = 'krunch-sesion-api'

interface Perfil {
  id: string
  username: string
  nombre: string
  rol: { id: string; nombre: string }
  permisos: Permiso[]
}
interface Tokens {
  accessToken: string
  refreshToken: string
}
export interface Pagina {
  page: number
  limit: number
  total: number
  totalPages: number
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

/** Mensaje para el toast: el de la API, o uno claro si no hubo conexión. */
export const mensajeError = (e: unknown): string =>
  e instanceof TypeError ? 'No se pudo conectar con el servidor.' : e instanceof Error ? e.message : String(e)

async function pedir(path: string, init: RequestInit, token?: string) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = body?.data?.message
    throw new ApiError(Array.isArray(msg) ? msg.join(' · ') : (msg ?? `Error ${res.status}`), res.status)
  }
  return body as { data: unknown; metadata: Pagina | null }
}

/* Sesión persistente (Elis 2026-12-14: «con cada actualización me saca
   de la sesión»): los tokens viven en localStorage, que sobrevive a la
   actualización, el cierre y la reapertura de la PWA. Antes estaban en
   sessionStorage, que muere al cerrar/reabrir la app instalada. Solo se
   sale con «Salir» o cuando el refresh token vence de verdad. */
const leer = (): Tokens | null => {
  try {
    const guardado = localStorage.getItem(KEY)
    if (guardado) return JSON.parse(guardado)
    // Migración suave: sesión vieja en sessionStorage pasa a localStorage.
    const viejo = sessionStorage.getItem(KEY)
    if (viejo) {
      localStorage.setItem(KEY, viejo)
      sessionStorage.removeItem(KEY)
      return JSON.parse(viejo)
    }
    return null
  } catch {
    return null
  }
}
const guardar = (t: Tokens) =>
  localStorage.setItem(KEY, JSON.stringify({ accessToken: t.accessToken, refreshToken: t.refreshToken }))
const borrar = () => {
  localStorage.removeItem(KEY)
  sessionStorage.removeItem(KEY)
}

let alExpirar: () => void = () => {}
/** La app registra aquí qué hacer cuando la sesión ya no se puede renovar. */
export const onSesionExpirada = (fn: () => void) => {
  alExpirar = fn
}

let refrescando: Promise<string | null> | null = null
function refrescar(): Promise<string | null> {
  refrescando ??= (async () => {
    const t = leer()
    if (!t) return null
    try {
      const { data } = await pedir('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: t.refreshToken }),
      })
      guardar(data as Tokens)
      return (data as Tokens).accessToken
    } catch {
      borrar()
      return null
    }
  })().finally(() => {
    refrescando = null
  })
  return refrescando
}

/** Llamada autenticada que devuelve `data` y `metadata`. */
async function llamar(path: string, init: RequestInit = {}) {
  try {
    return await pedir(path, init, leer()?.accessToken)
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || path === '/auth/login' || path === '/auth/refresh') throw e
    const nuevo = await refrescar()
    if (!nuevo) {
      alExpirar()
      throw new ApiError('Tu sesión venció. Inicia sesión de nuevo.', 401)
    }
    return pedir(path, init, nuevo)
  }
}

export const api = {
  get: async <T>(path: string) => (await llamar(path)).data as T,
  post: async <T>(path: string, body?: unknown) =>
    (await llamar(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })).data as T,
  patch: async <T>(path: string, body: unknown) =>
    (await llamar(path, { method: 'PATCH', body: JSON.stringify(body) })).data as T,
  put: async <T>(path: string, body: unknown) =>
    (await llamar(path, { method: 'PUT', body: JSON.stringify(body) })).data as T,
  del: async <T>(path: string) => (await llamar(path, { method: 'DELETE' })).data as T,
  /** Endpoint público (sin token), p. ej. GET /tv. */
  publico: async <T>(path: string) => (await pedir(path, {})).data as T,
}

/** Recorre todas las páginas de un listado (límite de la API: 100 por página).
    `max` corta el historial que crece sin fin (cierres, tasa). */
export async function todas<T>(path: string, max = Infinity): Promise<T[]> {
  const sep = path.includes('?') ? '&' : '?'
  const out: T[] = []
  for (let page = 1; ; page++) {
    const { data, metadata } = await llamar(`${path}${sep}page=${page}&limit=100`)
    out.push(...(data as T[]))
    if (!metadata || page >= metadata.totalPages || out.length >= max) return out.slice(0, max)
  }
}

const aUsuario = (p: Perfil): Usuario => ({
  id: p.id,
  username: p.username,
  nombre: p.nombre,
  rol: p.rol,
  permisos: p.permisos,
  activo: true,
  creadoEl: '',
})

export async function login(username: string, password: string): Promise<Usuario> {
  const { data } = await pedir('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })
  const r = data as Tokens & { usuario: Perfil }
  guardar(r)
  return aUsuario(r.usuario)
}

/** Recupera la sesión guardada (refresca el token si venció). null = hay que iniciar sesión. */
export async function restaurar(): Promise<Usuario | null> {
  if (!leer()) return null
  try {
    return aUsuario(await api.get<Perfil>('/auth/me'))
  } catch {
    return null
  }
}

export async function logout(): Promise<void> {
  const t = leer()
  borrar()
  if (t) await pedir('/auth/logout', { method: 'POST' }, t.accessToken).catch(() => {})
}
