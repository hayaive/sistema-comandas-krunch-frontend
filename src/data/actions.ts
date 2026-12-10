/* Acciones del negocio: cada mutación pasa por aquí, firma con el usuario
   que la hace y respeta las reglas del §7. Los módulos solo llaman estas
   funciones; no tocan la base directamente. */
import type { Cierre, DB, Pedido, PedidoItem, Permiso, Plato, Usuario } from './types'
import { update } from './repo'
import { ahoraIso, aBs, uid } from '../lib/format'

export interface CartLinea {
  platoId: string
  cantidad: number
  nota: string
}

/** Enviar = imprimir (§5.3): crea el pedido en «cocina» con correlativo del día. */
export function enviarPedido(
  db: DB,
  usuario: Usuario,
  lineas: CartLinea[],
  referencia: string,
  notaGeneral: string,
): Pedido {
  const items = lineas.map((l) => {
    const plato = db.platos.find((p) => p.id === l.platoId)!
    return {
      id: uid(),
      platoId: plato.id,
      nombrePlato: plato.nombre,
      precioUsd: plato.precioUsd,
      cantidad: l.cantidad,
      nota: l.nota.trim(),
    }
  })
  const totalUsd = items.reduce((s, i) => s + i.precioUsd * i.cantidad, 0)
  const numeroDia = db.pedidos.filter((p) => p.jornada === db.config.jornadaActual).length + 1
  const pedido: Pedido = {
    id: uid(),
    numeroDia,
    jornada: db.config.jornadaActual,
    estado: 'cocina',
    tipo: referencia.trim() ? 'para llevar' : 'mostrador',
    referencia: referencia.trim(),
    notaGeneral: notaGeneral.trim(),
    tomadoPorId: usuario.id,
    tomadoPorNombre: usuario.nombre,
    totalUsd: Math.round(totalUsd * 100) / 100,
    creadoEl: ahoraIso(),
    listoEl: null,
    cobradoEl: null,
    anuladoPor: null,
    motivoAnulacion: null,
    items,
  }
  update((d) => { d.pedidos.push(pedido) })
  return pedido
}

/** Línea de edición: con `itemId` conserva nombre/precio ya copiados (§9). */
export interface EditLinea extends CartLinea {
  itemId?: string
}

/** Edita una comanda en cocina o por cobrar. No toca número, jornada, estado ni autor.
    Devuelve el pedido actualizado, o null si no aplica (estado inválido o sin líneas). */
export function editarPedido(
  db: DB,
  pedidoId: string,
  lineas: EditLinea[],
  referencia: string,
  notaGeneral: string,
  usuario: Usuario,
): Pedido | null {
  let resultado: Pedido | null = null
  update((d) => {
    const p = d.pedidos.find((x) => x.id === pedidoId)
    if (!p || (p.estado !== 'cocina' && p.estado !== 'cobrar')) return
    const validas = lineas.filter((l) => l.cantidad > 0)
    if (!validas.length) return
    const items: PedidoItem[] = []
    for (const l of validas) {
      const previo = l.itemId ? p.items.find((i) => i.id === l.itemId) : undefined
      const plato = previo ? null : d.platos.find((x) => x.id === l.platoId) ?? db.platos.find((x) => x.id === l.platoId)
      if (!previo && !plato) return
      items.push({
        id: previo?.id ?? uid(),
        platoId: previo?.platoId ?? plato!.id,
        nombrePlato: previo?.nombrePlato ?? plato!.nombre,
        precioUsd: previo?.precioUsd ?? plato!.precioUsd,
        cantidad: l.cantidad,
        nota: l.nota.trim(),
      })
    }
    p.items = items
    p.referencia = referencia.trim()
    p.tipo = p.referencia ? 'para llevar' : 'mostrador'
    p.notaGeneral = notaGeneral.trim()
    p.totalUsd = Math.round(items.reduce((s, i) => s + i.precioUsd * i.cantidad, 0) * 100) / 100
    p.editadoEl = ahoraIso()
    p.editadoPor = usuario.nombre
    resultado = { ...p, items: [...items] }
  })
  return resultado
}

export function marcarListo(pedidoId: string): void {
  update((d) => {
    const p = d.pedidos.find((x) => x.id === pedidoId)
    if (p && p.estado === 'cocina') {
      p.estado = 'cobrar'
      p.listoEl = ahoraIso()
    }
  })
}

export interface ResultadoCobro {
  montoBs: number | null
  tasaBcv: number
}

/** Un solo método por pedido en v1 (§15.3). El cobro guarda SU tasa (§7.2). */
export function cobrarPedido(
  db: DB,
  pedidoId: string,
  metodoId: string,
  usuario: Usuario,
): ResultadoCobro {
  const pedido = db.pedidos.find((p) => p.id === pedidoId)!
  const metodo = db.metodos.find((m) => m.id === metodoId)!
  const tasa = db.config.tasaBcv
  const montoBs = metodo.moneda === 'bs' ? aBs(pedido.totalUsd, tasa) : null
  update((d) => {
    const p = d.pedidos.find((x) => x.id === pedidoId)!
    p.estado = 'pagado'
    p.cobradoEl = ahoraIso()
    d.pagos.push({
      id: uid(),
      pedidoId,
      metodoId: metodo.id,
      metodoNombre: metodo.nombre,
      montoUsd: p.totalUsd,
      montoBs,
      tasaBcv: tasa,
      cobradoPor: usuario.nombre,
      creadoEl: ahoraIso(),
    })
  })
  return { montoBs, tasaBcv: tasa }
}

/** Anulación solo desde Admin, con motivo y registrada (§15.2).
    El pedido anulado NO suma en el cierre (§5, decisión 2). */
export function anularPedido(pedidoId: string, motivo: string, usuario: Usuario): void {
  update((d) => {
    const p = d.pedidos.find((x) => x.id === pedidoId)
    if (p && p.estado !== 'anulado') {
      p.estado = 'anulado'
      p.anuladoPor = usuario.nombre
      p.motivoAnulacion = motivo.trim()
    }
  })
}

/** Cierra la jornada abierta y abre la siguiente. El día cerrado no se edita (§7.6). */
export function cerrarDia(db: DB, usuario: Usuario): Cierre {
  const jornada = db.config.jornadaActual
  const pagosJornada = db.pagos.filter((pg) => {
    const ped = db.pedidos.find((p) => p.id === pg.pedidoId)
    return ped && ped.jornada === jornada && ped.estado === 'pagado'
  })
  const porMetodo = new Map<string, { cantidad: number; montoUsd: number; montoBs: number }>()
  for (const pg of pagosJornada) {
    const e = porMetodo.get(pg.metodoNombre) ?? { cantidad: 0, montoUsd: 0, montoBs: 0 }
    e.cantidad += 1
    e.montoUsd += pg.montoUsd
    e.montoBs += pg.montoBs ?? 0
    porMetodo.set(pg.metodoNombre, e)
  }
  const totalUsd = pagosJornada.reduce((s, p) => s + p.montoUsd, 0)
  const cierre: Cierre = {
    id: uid(),
    jornada,
    fecha: new Date().toLocaleDateString('es-VE'),
    totalUsd: Math.round(totalUsd * 100) / 100,
    numPedidos: pagosJornada.length,
    ticketPromedio: pagosJornada.length ? Math.round((totalUsd / pagosJornada.length) * 100) / 100 : 0,
    desgloseMetodos: [...porMetodo.entries()].map(([metodo, v]) => ({
      metodo,
      cantidad: v.cantidad,
      montoUsd: Math.round(v.montoUsd * 100) / 100,
      montoBs: Math.round(v.montoBs * 100) / 100,
    })),
    cerradoPor: usuario.nombre,
    creadoEl: ahoraIso(),
  }
  update((d) => {
    d.cierres.push(cierre)
    d.config.jornadaActual = jornada + 1
  })
  return cierre
}

/** Cambiar la tasa agrega un registro INMUTABLE al historial (§7.9). */
export function guardarTasa(nueva: number, usuario: Usuario): void {
  update((d) => {
    const anterior = d.config.tasaBcv
    if (nueva === anterior) return
    d.tasaHistorial.push({
      id: uid(),
      tasaAnterior: anterior,
      tasaNueva: nueva,
      cambiadoPor: usuario.nombre,
      creadoEl: ahoraIso(),
    })
    d.config.tasaBcv = nueva
  })
}

export function guardarPlato(plato: Plato): void {
  update((d) => {
    const i = d.platos.findIndex((p) => p.id === plato.id)
    if (i >= 0) d.platos[i] = plato
    else d.platos.push(plato)
  })
}

export function guardarUsuario(usuario: Usuario): void {
  update((d) => {
    const i = d.usuarios.findIndex((u) => u.id === usuario.id)
    if (i >= 0) d.usuarios[i] = usuario
    else d.usuarios.push(usuario)
  })
}

export function tienePermiso(usuario: Usuario | null | undefined, permiso: Permiso): boolean {
  return !!usuario && usuario.activo && usuario.permisos.includes(permiso)
}
