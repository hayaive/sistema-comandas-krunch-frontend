/* ==========================================================================
   KRUNCH — Modelo de datos (DOCUMENTO-SISTEMA-KRUNCH.md §9)
   La fuente de verdad es la API (NestJS + Postgres); estos son los tipos
   que consumen los módulos, mapeados desde la API en src/data/repo.ts.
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
  /** Clave del icono 3D elegido (data/iconos3d); null = foto del primer plato. */
  icono: string | null
}

export type MonedaPrecio = 'usd' | 'bs'

export interface Plato {
  id: string
  nombre: string
  categoriaId: string
  /** Monto en su moneda (Bs 1.000 fijo o $1 fijo, según moneda). */
  precio: number
  moneda: MonedaPrecio
  /** Alias de compatibilidad = precio. */
  precioUsd: number
  fotoUrl: string
  disponible: boolean
  /** Interruptor «Mostrar en TV» (vista /tv). */
  enTv: boolean
  /** Unidades en stock si se controla; null = sin control (se vende sin límite). */
  stockCantidad: number | null
  /** Derivado de la API: controla stock y llegó a 0 (no se puede agregar en el Mesero). */
  agotadoPorStock: boolean
  orden: number
  creadoEl: string
}

/** Un movimiento del historial de stock de un plato (ajuste manual o venta). */
export interface StockMovimiento {
  id: string
  /** + entra mercadería, − sale (venta, merma, ajuste). */
  delta: number
  motivo: string
  /** Stock que quedó después del movimiento, si la API lo trae. */
  stockResultante: number | null
  creadoEl: string
  /** Quién lo hizo, si la API lo trae. */
  usuario: string | null
}

export type PedidoEstado = 'cocina' | 'cobrar' | 'pagado' | 'anulado'

export interface PedidoItem {
  id: string
  /** null si el plato se borró después de vender (el item conserva nombre y precio). */
  platoId: string | null
  /** Copia del nombre al momento de vender: el pedido de hoy no cambia (§9). */
  nombrePlato: string
  /** Moneda y precio copiados al vender, con equivalentes a la tasa del pedido. */
  moneda: MonedaPrecio
  precio: number
  precioUsd: number
  precioBs: number | null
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
  /** Total en Bs y tasa guardados al vender (histórico). */
  totalBs: number | null
  tasaBcv: number | null
  creadoEl: string
  listoEl: string | null
  cobradoEl: string | null
  anuladoPor: string | null
  motivoAnulacion: string | null
  /** Última edición de la comanda (la API la devuelve como `editadoEn`). */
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
  orden: number
}

export interface Pago {
  id: string
  /** Correlativo global del cobro (histórico). */
  numero: number
  pedidoId: string
  /** N.º del pedido en su jornada (lo trae la API: Caja no tiene los pedidos ya pagados). */
  numeroDia: number
  metodoId: string
  metodoNombre: string
  montoUsd: number
  /** Monto cobrado en bolívares (solo métodos en Bs). */
  montoBs: number | null
  /** Vuelto entregado al cliente cuando se recibió de más (Elis 2026-12-14); null si no hubo o la API aún no lo trae. */
  vueltoUsd: number | null
  /** El mismo vuelto en bolívares a la tasa del cobro (viene en la última parte). */
  vueltoBs: number | null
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

/** Quién fijó la tasa: un usuario a mano, la sincronización con el BCV o la semilla inicial. */
export type OrigenTasa = 'manual' | 'bcv' | 'semilla'

export interface TasaHistorial {
  id: string
  /** Correlativo global del registro (histórico). */
  numero: number
  origen: OrigenTasa
  /** null en el primer registro (la tasa de la semilla). */
  tasaAnterior: number | null
  tasaNueva: number
  /** null si la fijó el sistema (semilla o BCV automático). */
  cambiadoPor: string | null
  creadoEl: string
}

export interface Rol {
  id: string
  nombre: string
  /** Mesero/Caja/Admin: no se renombran ni se borran. */
  esSistema: boolean
  permisos: Permiso[]
  /** Usuarios con este rol asignado. */
  usuarios: number
}

export interface Usuario {
  id: string
  username: string
  nombre: string
  rol: { id: string; nombre: string }
  /** Los permisos vienen del rol (§6.8). */
  permisos: Permiso[]
  /** Se desactiva, no se borra (§6.8). */
  activo: boolean
  creadoEl: string
  ultimaSesion?: string | null
}

/** Plantillas de la cartelera digital (vista /tv): cómo se ven las pantallas. */
export type CarteleraPlantilla = 'grid' | 'heroe' | 'menu' | 'burbujas' | 'destacado' | 'foto'

/** Una sección de la cartelera: un grupo ordenado de platos con su título. */
export interface CarteleraSeccion { id: string; titulo: string; platoIds: string[] }

/** Los dos televisores del local: cada uno abre /tv?tv=tv1 o /tv?tv=tv2. */
export type CarteleraPerfilId = 'tv1' | 'tv2'

/** Diseño propio de un televisor; el contenido se arma una vez y cada
    televisor elige qué secciones muestra (`seccionIds`: null = todas,
    [] = ninguna, [ids] = solo esas; auditoría 2026-12-24). */
export interface CarteleraPerfil {
  id: CarteleraPerfilId
  nombre: string
  plantilla: CarteleraPlantilla
  titulo: string
  mostrarPrecios: boolean
  incluirPedidosListos: boolean
  /** Rotación de pantallas; mínimo 3 s (lo valida la UI y la API). */
  segundosPorPantalla: number
  /** Secciones que muestra este televisor: null = todas (incluidas las
      nuevas), [] = ninguna, [ids] = solo esas. */
  seccionIds: string[] | null
}

/** Cartelera digital de la TV (§6.9): secciones compartidas + un perfil de
    diseño por televisor. Los campos de la raíz espejan el perfil tv1 por
    compatibilidad (una TV vieja sin ?tv= lee la raíz / el perfil tv1). */
export interface Cartelera {
  plantilla: CarteleraPlantilla
  titulo: string
  mostrarPrecios: boolean
  incluirPedidosListos: boolean
  segundosPorPantalla: number
  perfiles: CarteleraPerfil[]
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
  /** Cartelera digital de la TV: secciones, plantilla y rotación (§6.9). */
  cartelera: Cartelera
}

/** Snapshot que hidrata el store desde la API (src/data/repo.ts). Cada
    recurso se pide solo si el permiso del usuario lo deja; si no, queda vacío. */
export interface DB {
  /** false mientras se hace la primera carga tras el login. */
  listo: boolean
  categorias: Categoria[]
  platos: Plato[]
  /** Con `cifras`: todos los de la jornada actual. Con cocina/cobrar: solo los vivos. */
  pedidos: Pedido[]
  /** Cobros de la jornada actual. */
  pagos: Pago[]
  cierres: Cierre[]
  tasaHistorial: TasaHistorial[]
  usuarios: Usuario[]
  roles: Rol[]
  metodos: MetodoPago[]
  config: ConfigNegocio
  /** Registro de la tasa vigente (para «última actualización»). */
  tasaVigente: TasaHistorial | null
  /** Conteo de pedidos vivos (lo usa el Mesero aunque no pueda listar pedidos). */
  vivos: { cocina: number; cobrar: number } | null
}
