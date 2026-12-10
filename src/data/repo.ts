/* ==========================================================================
   Capa de datos — repositorio.
   Implementación LOCAL por defecto: toda la base vive en localStorage y la
   app corre sin cuentas ni servidor. Las vistas se actualizan al instante
   entre módulos (pub/sub) y entre pestañas/equipos del mismo navegador
   (evento `storage`: así la TV abierta en otra pestaña refleja cambios).
   Al desplegar con Supabase se implementa esta misma interfaz contra las
   tablas de supabase/migrations/ (ver README) sin tocar los módulos.
   ========================================================================== */
import type { DB } from './types'
import { buildSeed } from './seed'

const KEY = 'krunch-db-v1'

let current: DB | null = null
const listeners = new Set<() => void>()

function persist(db: DB) {
  localStorage.setItem(KEY, JSON.stringify(db))
}

export function loadDb(): DB {
  if (current) return current
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DB
      if (parsed && parsed.version === 1) {
        // Migración suave: bases guardadas antes de la cartelera digital
        // reciben la cartelera por defecto SIN tocar ningún dato del usuario.
        if (!parsed.config.cartelera) {
          parsed.config.cartelera = buildSeed().config.cartelera
          persist(parsed)
        }
        current = parsed
        return current
      }
    }
  } catch {
    /* datos corruptos: se repone la semilla */
  }
  current = buildSeed()
  persist(current)
  return current
}

export function getSnapshot(): DB {
  return loadDb()
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function emit() {
  listeners.forEach((fn) => fn())
}

/** Aplica una mutación, persiste y notifica a todas las vistas. */
export function update(mutator: (db: DB) => void): DB {
  const db = loadDb()
  mutator(db)
  persist(db)
  // Nueva referencia para que React detecte el cambio.
  current = { ...db }
  emit()
  return current
}

/** Restablece la base a la semilla (útil en pruebas; no se expone en la UI). */
export function resetDb(): DB {
  current = buildSeed()
  persist(current)
  emit()
  return current
}

// Sincronización entre pestañas (Mesero ↔ Caja ↔ TV en el mismo equipo).
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) {
      try {
        current = JSON.parse(e.newValue) as DB
        emit()
      } catch {
        /* se ignora un valor inválido */
      }
    }
  })
}

/** SHA-256 hexadecimal de un PIN (Web Crypto; localhost es contexto seguro). */
export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(pin)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
