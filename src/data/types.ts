/* ==========================================================================
   KRUNCH — Modelo de datos (DOCUMENTO-SISTEMA-KRUNCH.md §9)
   Extensiones v1 derivadas de las decisiones recomendadas del §15:
   notas por plato (§15.7), anulaciones registradas (§15.2), métodos de
   pago configurables (§15.5), jornada operativa para el cierre (§6.4) y
   control de la vista TV desde el Admin.
   ========================================================================== */

export type Permiso =
  | 'pedidos' | 'cocina' | 'cobrar' | 'cierre' | 'cifras'
  | 'platos' | 'tasa' | 'tv' | 'usuarios'

export interface Categoria {
  id: string
  nombre: string
  orden: number
}

export interface Plato {
  id: string
  nombre: string
  categoriaId: string
  precioUsd: number
  fotoUrl: string
  disponible: boolean
  /** Interruptor «Mostrar en TV» (vista /tv). */
  enTv: boolean
  orden: number
  creadoEl: string
}

export type PedidoEstado = 'cocina' | 'cobrar' | 'pagado' | 'anulado'

export interface PedidoItem {
  id: string
  platoId: string
  /** Copia del nombre al momento de vender: el pedido de hoy no cambia (§9). */
  nombrePlato: string
  /** Copia del precio al momento de vender. */
  precioUsd: number
  cantidad: number
  /** Nota por plato, p. ej. «sin cebolla» (§15.7). */
  nota: string
}

export interface Pedido {
  id: string
  /** Correlativo diario: reinicia con cada cierre (§7.4). */
  numeroDia: number
  /** Jornada operativa a la que pertenece (la cierra un registro de `cierres`). */
  jornada: number
  estado: PedidoEstado
  tipo: 'mostrador' | 'para llevar'
  /** Nombre o n.º de pedido que escribe el mesero («Mesa 2 · Ana»). */
  referencia: string
  notaGeneral: string
  tomadoPorId: string
  tomadoPorNombre: string
  totalUsd: number
  creadoEl: string
  listoEl: string | null
  cobradoEl: string | null
  anuladoPor: string | null
  motivoAnulacion: string | null
  /** Última edición de la comanda (opcional: pedidos guardados antes no lo traen). */
  editadoEl?: string | null
  editadoPor?: string | null
  items: PedidoItem[]
}

export interface MetodoPago {
  id: string
  clave: string
  nombre: string
  /** Moneda en que se cobra con este método: define si se muestra el monto en Bs. */
  moneda: 'usd' | 'bs'
  activo: boolean
}

export interface Pago {
  id: string
  pedidoId: string
  metodoId: string
  metodoNombre: string
  montoUsd: number
  /** Monto cobrado en bolívares (solo métodos en Bs). */
  montoBs: number | null
  /** Tasa BCV usada en ESE cobro: nunca se recalcula (§7.2, §7.9). */
  tasaBcv: number
  cobradoPor: string
  creadoEl: string
}

export interface DesgloseMetodo {
  metodo: string
  cantidad: number
  montoUsd: number
  montoBs: number
}

export interface Cierre {
  id: string
  jornada: number
  fecha: string
  totalUsd: number
  numPedidos: number
  ticketPromedio: number
  desgloseMetodos: DesgloseMetodo[]
  cerradoPor: string
  creadoEl: string
}

export interface TasaHistorial {
  id: string
  tasaAnterior: number
  tasaNueva: number
  cambiadoPor: string
  creadoEl: string
}

export interface Usuario {
  id: string
  nombre: string
  /** Claves de permiso combinables por usuario (§6.8). */
  permisos: Permiso[]
  /** SHA-256 del PIN. Nunca el PIN en claro (§9). */
  pinHash: string
  /** Se desactiva, no se borra (§6.8). */
  activo: boolean
  creadoEl: string
}

/** Plantillas de la cartelera digital (vista /tv): cómo se ven las pantallas. */
export type CarteleraPlantilla = 'grid' | 'destacado' | 'menu' | 'foto'

/** Una sección de la cartelera: un grupo ordenado de platos con su título. */
export interface CarteleraSeccion { id: string; titulo: string; platoIds: string[] }

/** Cartelera digital de la TV (§6.9): contenido por secciones + diseño. */
export interface Cartelera {
  plantilla: CarteleraPlantilla
  titulo: string
  mostrarPrecios: boolean
  incluirPedidosListos: boolean
  segundosPorPantalla: number
  secciones: CarteleraSeccion[]
}

export interface ConfigNegocio {
  nombreNegocio: string
  datosTicket: string
  /** Tasa BCV vigente: un solo valor para todo el sistema (§7.2). */
  tasaBcv: number
  /** Ancho de la tickera instalada: 58 u 80 mm (§8). */
  ticketAnchoMm: 58 | 80
  /** Interruptor general de la vista /tv. */
  tvActiva: boolean
  /** Plato destacado del día en la TV. (Histórico: la cartelera lo reemplaza.) */
  tvDestacadoPlatoId: string | null
  /** Cartelera digital de la TV: secciones, plantilla y rotación (§6.9). */
  cartelera: Cartelera
  /** Jornada operativa abierta (la próxima a cerrar). */
  jornadaActual: number
}

export interface DB {
  version: 1
  categorias: Categoria[]
  platos: Plato[]
  pedidos: Pedido[]
  pagos: Pago[]
  cierres: Cierre[]
  tasaHistorial: TasaHistorial[]
  usuarios: Usuario[]
  metodos: MetodoPago[]
  config: ConfigNegocio
}
