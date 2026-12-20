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
  activo?: boolean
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

/* Refresco del token (auditoría 2026-12-20, hallazgo 7):
   - Un fallo de RED (o un 5xx) al refrescar NO borra la sesión: solo un
     401 confirmado del servidor la da por vencida. Antes, un corte de
     internet sacaba al usuario y le borraba los tokens guardados.
   - Dos pestañas no se revocan entre sí: el refresh va con candado del
     navegador (Web Locks) y, al entrar, se releen los tokens: si otra
     pestaña ya rotó el refresh, se usa su access token nuevo en vez de
     reusar el viejo (reusarlo revoca la familia de tokens). Sin Web
     Locks, la relectura tras un 401 cubre la misma carrera. */
type ResultadoRefresh = { token: string; expirada?: false } | { token: null; expirada: boolean }

let refrescando: Promise<ResultadoRefresh> | null = null
function refrescar(refreshUsado?: string): Promise<ResultadoRefresh> {
  refrescando ??= (async (): Promise<ResultadoRefresh> => {
    const intento = async (): Promise<ResultadoRefresh> => {
      const t = leer()
      if (!t) return { token: null, expirada: true }
      // Otra pestaña ya rotó mientras esperábamos: su token es el bueno.
      if (refreshUsado && t.refreshToken !== refreshUsado) return { token: t.accessToken }
      try {
        const { data } = await pedir('/auth/refresh', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: t.refreshToken }),
        })
        guardar(data as Tokens)
        return { token: (data as Tokens).accessToken }
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          // ¿Rotó otra pestaña justo ahora? Entonces no expiró: cambió.
          const ahora = leer()
          if (ahora && ahora.refreshToken !== t.refreshToken) return { token: ahora.accessToken }
          borrar()
          return { token: null, expirada: true }
        }
        // Red caída o servidor fallando: la sesión se queda guardada.
        return { token: null, expirada: false }
      }
    }
    try {
      return navigator.locks
        ? await navigator.locks.request('krunch-refresh-token', intento)
        : await intento()
    } catch {
      return { token: null, expirada: false }
    }
  })().finally(() => {
    refrescando = null
  })
  return refrescando
}

/** Llamada autenticada que devuelve `data` y `metadata`. */
async function llamar(path: string, init: RequestInit = {}) {
  const antes = leer()
  try {
    return await pedir(path, init, antes?.accessToken)
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || path === '/auth/login' || path === '/auth/refresh') throw e
    const r = await refrescar(antes?.refreshToken)
    if (!r.token) {
      if (r.expirada) {
        alExpirar()
        throw new ApiError('Tu sesión venció. Inicia sesión de nuevo.', 401)
      }
      throw new ApiError('Sin conexión con el servidor. Tu sesión sigue guardada: reintenta.', 0)
    }
    return pedir(path, init, r.token)
  }
}

export const api = {
  get: async <T>(path: string) => (await llamar(path)).data as T,
  /** GET con la metadata de la respuesta (paginación, truncado, totales…). */
  getConMeta: async <T>(path: string) => {
    const r = await llamar(path)
    return { data: r.data as T, metadata: r.metadata as (Pagina & Record<string, unknown>) | null }
  },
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
  activo: p.activo ?? true,
  creadoEl: '',
})

export async function login(username: string, password: string): Promise<Usuario> {
  // Los usuarios se crean en minúsculas (el formulario de Admin las fuerza):
  // entrar como «MARIA» o «Maria» debe funcionar igual.
  const { data } = await pedir('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: username.trim().toLowerCase(), password }),
  })
  const r = data as Tokens & { usuario: Perfil }
  guardar(r)
  return aUsuario(r.usuario)
}

/** Perfil actual según la API (permisos frescos sin relogin). */
export async function miPerfil(): Promise<Usuario> {
  return aUsuario(await api.get<Perfil>('/auth/me'))
}

/** Recupera la sesión guardada (refresca el token si venció).
    null = hay que iniciar sesión. Si hay sesión guardada pero no hay
    conexión, LANZA: la sesión no se borra por un corte de red y la app
    ofrece reintentar en vez de mandar al login (hallazgo 7). */
export async function restaurar(): Promise<Usuario | null> {
  if (!leer()) return null
  try {
    return await miPerfil()
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null
    throw e
  }
}

export async function logout(): Promise<void> {
  const t = leer()
  borrar()
  if (t) await pedir('/auth/logout', { method: 'POST' }, t.accessToken).catch(() => {})
}
