/* Sesión contra la API (NestJS). Por ahora solo autenticación: el resto de
   los datos sigue en localStorage (src/data/repo.ts). */
import type { Permiso, Usuario } from '../data/types'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3100'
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

async function call<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const err = new Error(body?.data?.message ?? `Error ${res.status}`) as Error & { status: number }
    err.status = res.status
    throw err
  }
  return body?.data as T
}

const aUsuario = (p: Perfil): Usuario => ({
  id: p.id,
  nombre: p.nombre,
  permisos: p.permisos,
  pinHash: '',
  activo: true,
  creadoEl: '',
})

const leer = (): Tokens | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
const guardar = (t: Tokens) => sessionStorage.setItem(KEY, JSON.stringify(t))

export async function login(username: string, password: string): Promise<Usuario> {
  const r = await call<Tokens & { usuario: Perfil }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  guardar(r)
  return aUsuario(r.usuario)
}

/** Recupera la sesión guardada (refresca el token si venció). null = hay que iniciar sesión. */
export async function restaurar(): Promise<Usuario | null> {
  const t = leer()
  if (!t) return null
  try {
    return aUsuario(await call<Perfil>('/auth/me', {}, t.accessToken))
  } catch {
    try {
      const n = await call<Tokens & { usuario?: Perfil }>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: t.refreshToken }),
      })
      guardar(n)
      return aUsuario(n.usuario ?? (await call<Perfil>('/auth/me', {}, n.accessToken)))
    } catch {
      sessionStorage.removeItem(KEY)
      return null
    }
  }
}

export async function logout(): Promise<void> {
  const t = leer()
  sessionStorage.removeItem(KEY)
  if (t) await call('/auth/logout', { method: 'POST' }, t.accessToken).catch(() => {})
}
