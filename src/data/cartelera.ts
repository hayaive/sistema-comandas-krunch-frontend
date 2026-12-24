/* Perfiles de la cartelera (TV 1 / TV 2): el contenido se arma una vez y
   cada televisor tiene su diseño y elige qué secciones muestra. La raíz de la cartelera espeja tv1 por
   compatibilidad; estos helpers mantienen esa regla en un solo sitio y
   toleran una API vieja que todavía no devuelva `perfiles`. */
import type { Cartelera, CarteleraPerfil, CarteleraPerfilId } from './types'

export const PERFIL_IDS: CarteleraPerfilId[] = ['tv1', 'tv2']

export const SEGUNDOS_MINIMOS = 3

const nombreDe = (id: CarteleraPerfilId) => (id === 'tv1' ? 'TV 1' : 'TV 2')

/** Los dos perfiles siempre, en orden tv1/tv2: si la API no los trae (o trae
    uno solo), se completan desde la raíz de la cartelera. */
export function perfilesDe(cart: Cartelera): CarteleraPerfil[] {
  return PERFIL_IDS.map((id) => {
    const p = cart.perfiles?.find((x) => x.id === id)
    return {
      id,
      nombre: p?.nombre?.trim() || nombreDe(id),
      plantilla: p?.plantilla ?? cart.plantilla,
      titulo: p?.titulo ?? cart.titulo,
      mostrarPrecios: p?.mostrarPrecios ?? cart.mostrarPrecios,
      incluirPedidosListos: p?.incluirPedidosListos ?? cart.incluirPedidosListos,
      segundosPorPantalla: p?.segundosPorPantalla ?? cart.segundosPorPantalla,
      // Contrato null/[] (auditoría 2026-12-24): null o ausente (API vieja
      // sin el campo) = todas; [] se conserva = ninguna, NO cae en todas.
      seccionIds: Array.isArray(p?.seccionIds)
        ? p.seccionIds.filter((x): x is string => typeof x === 'string')
        : null,
    }
  })
}

/** Cartelera con esos perfiles y la raíz espejando tv1 (compatibilidad). */
export function carteleraConPerfiles(cart: Cartelera, perfiles: CarteleraPerfil[]): Cartelera {
  const [tv1] = perfilesDe({ ...cart, perfiles })
  return {
    ...cart,
    plantilla: tv1.plantilla,
    titulo: tv1.titulo,
    mostrarPrecios: tv1.mostrarPrecios,
    incluirPedidosListos: tv1.incluirPedidosListos,
    segundosPorPantalla: tv1.segundosPorPantalla,
    perfiles: perfilesDe({ ...cart, perfiles }),
  }
}

/** Cartelera normalizada tal como la consume la UI (perfiles completos). */
export const normalizarCartelera = (cart: Cartelera): Cartelera =>
  carteleraConPerfiles(cart, perfilesDe(cart))
