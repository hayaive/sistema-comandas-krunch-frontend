/* Permisos granulares por usuario (§6.8) y atajos que pre-marcan (§4). */
import type { Permiso } from '../data/types'

export interface PermisoInfo {
  clave: Permiso
  etiqueta: string
  corto: string
}

export const PERMISOS: PermisoInfo[] = [
  { clave: 'pedidos', etiqueta: 'Tomar pedidos', corto: 'Pedidos' },
  { clave: 'cocina', etiqueta: 'Marcar listo en cocina', corto: 'Cocina' },
  { clave: 'cobrar', etiqueta: 'Cobrar', corto: 'Cobro' },
  { clave: 'cierre', etiqueta: 'Cierre del día', corto: 'Cierre' },
  { clave: 'cifras', etiqueta: 'Ver cifras del negocio', corto: 'Cifras' },
  { clave: 'platos', etiqueta: 'Editar platos y menú', corto: 'Platos' },
  { clave: 'tasa', etiqueta: 'Tasa BCV e histórico', corto: 'Tasa BCV' },
  { clave: 'tv', etiqueta: 'Pantalla TV', corto: 'TV' },
  { clave: 'usuarios', etiqueta: 'Gestionar usuarios', corto: 'Usuarios' },
]

export const TODOS_LOS_PERMISOS: Permiso[] = PERMISOS.map((p) => p.clave)

/** Atajos: pre-marcan permisos; «Admin» los marca TODOS (§4). */
export const PRESETS: Record<'Mesero' | 'Caja' | 'Admin', Permiso[]> = {
  Mesero: ['pedidos'],
  Caja: ['cocina', 'cobrar', 'cierre'],
  Admin: [...TODOS_LOS_PERMISOS],
}

export type NombrePreset = keyof typeof PRESETS

/** Nombre del atajo si los permisos coinciden exactamente; si no, «Personalizado». */
export function nombrePreset(permisos: Permiso[]): string {
  const set = new Set(permisos)
  for (const [nombre, lista] of Object.entries(PRESETS) as [string, Permiso[]][]) {
    if (lista.length === set.size && lista.every((p) => set.has(p))) return nombre
  }
  return 'Personalizado'
}

export function etiquetaCorta(clave: Permiso): string {
  return PERMISOS.find((p) => p.clave === clave)?.corto ?? clave
}
