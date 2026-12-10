/* Semilla inicial (§12): menú de la demo aprobada, tasa de ejemplo y
   usuarios de ejemplo. Los pinHash son el SHA-256 del PIN indicado:
     Ana   · PIN 1111 · atajo Mesero  (solo «pedidos»)
     Luis  · PIN 2222 · atajo Caja    (cocina, cobrar, cierre)
     María · PIN 3333 · atajo Admin   (todos los permisos)
     José  · PIN 4444 · Personalizado (pedidos + cobrar) — DESACTIVADO
   En producción se reemplazan menú y usuarios por los reales del cliente. */
import type { DB } from './types'
import { PRESETS } from '../lib/perms'

const T0 = '2026-01-01T08:00:00.000Z'

export function buildSeed(): DB {
  return {
    version: 1,
    categorias: [
      { id: 'cat-comidas', nombre: 'Comidas', orden: 1 },
      { id: 'cat-extras', nombre: 'Extras', orden: 2 },
      { id: 'cat-bebidas', nombre: 'Bebidas', orden: 3 },
    ],
    platos: [
      { id: 'pl-pepito', nombre: 'Pepito Krunch especial', categoriaId: 'cat-comidas', precioUsd: 6.5, fotoUrl: '/platos/plato-pepito.jpg', disponible: true, enTv: true, orden: 1, creadoEl: T0 },
      { id: 'pl-burger', nombre: 'Hamburguesa Krunch', categoriaId: 'cat-comidas', precioUsd: 5.0, fotoUrl: '/platos/plato-burger.jpg', disponible: true, enTv: true, orden: 2, creadoEl: T0 },
      { id: 'pl-perro', nombre: 'Perro caliente full', categoriaId: 'cat-comidas', precioUsd: 3.5, fotoUrl: '/platos/plato-perro.jpg', disponible: true, enTv: true, orden: 3, creadoEl: T0 },
      { id: 'pl-alitas', nombre: 'Alitas BBQ (8 pzas)', categoriaId: 'cat-comidas', precioUsd: 7.0, fotoUrl: '/platos/plato-alitas.jpg', disponible: true, enTv: true, orden: 4, creadoEl: T0 },
      { id: 'pl-papas', nombre: 'Papas rústicas', categoriaId: 'cat-extras', precioUsd: 2.5, fotoUrl: '/platos/plato-papas.jpg', disponible: true, enTv: true, orden: 5, creadoEl: T0 },
      { id: 'pl-tequenos', nombre: 'Tequeños (6 und)', categoriaId: 'cat-extras', precioUsd: 3.0, fotoUrl: '/platos/plato-tequenos.jpg', disponible: true, enTv: true, orden: 6, creadoEl: T0 },
      { id: 'pl-malta', nombre: 'Malta 355 ml', categoriaId: 'cat-bebidas', precioUsd: 1.5, fotoUrl: '/platos/plato-malta.jpg', disponible: true, enTv: true, orden: 7, creadoEl: T0 },
      { id: 'pl-refresco', nombre: 'Refresco 1.5 L', categoriaId: 'cat-bebidas', precioUsd: 2.0, fotoUrl: '/platos/plato-refresco.jpg', disponible: true, enTv: true, orden: 8, creadoEl: T0 },
      { id: 'pl-jugo', nombre: 'Jugo de parchita', categoriaId: 'cat-bebidas', precioUsd: 2.5, fotoUrl: '/platos/plato-jugo.jpg', disponible: true, enTv: true, orden: 9, creadoEl: T0 },
    ],
    pedidos: [],
    pagos: [],
    cierres: [],
    tasaHistorial: [],
    usuarios: [
      { id: 'us-ana', nombre: 'Ana', permisos: [...PRESETS.Mesero], pinHash: '0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c', activo: true, creadoEl: T0 },
      { id: 'us-luis', nombre: 'Luis', permisos: [...PRESETS.Caja], pinHash: 'edee29f882543b956620b26d0ee0e7e950399b1c4222f5de05e06425b4c995e9', activo: true, creadoEl: T0 },
      { id: 'us-maria', nombre: 'María', permisos: [...PRESETS.Admin], pinHash: '318aee3fed8c9d040d35a7fc1fa776fb31303833aa2de885354ddf3d44d8fb69', activo: true, creadoEl: T0 },
      { id: 'us-jose', nombre: 'José', permisos: ['pedidos', 'cobrar'], pinHash: '79f06f8fde333461739f220090a23cb2a79f6d714bee100d0e4b4af249294619', activo: false, creadoEl: T0 },
    ],
    metodos: [
      { id: 'mp-efectivo-usd', clave: 'efectivo_usd', nombre: 'Efectivo $', moneda: 'usd', activo: true },
      { id: 'mp-efectivo-bs', clave: 'efectivo_bs', nombre: 'Efectivo Bs', moneda: 'bs', activo: true },
      { id: 'mp-pago-movil', clave: 'pago_movil', nombre: 'Pago móvil', moneda: 'bs', activo: true },
    ],
    config: {
      nombreNegocio: 'Krunch',
      datosTicket: 'Puesto de comida',
      tasaBcv: 124.5,
      ticketAnchoMm: 80,
      tvActiva: true,
      tvDestacadoPlatoId: 'pl-pepito',
      cartelera: {
        plantilla: 'grid',
        titulo: 'NUESTRO MENÚ',
        mostrarPrecios: true,
        incluirPedidosListos: true,
        segundosPorPantalla: 9,
        secciones: [
          {
            id: 'sec-menu',
            titulo: 'Menú',
            // Los platos marcados «en TV» en la semilla (los 9 del menú).
            platoIds: [
              'pl-pepito', 'pl-burger', 'pl-perro', 'pl-alitas', 'pl-papas',
              'pl-tequenos', 'pl-malta', 'pl-refresco', 'pl-jugo',
            ],
          },
        ],
      },
      jornadaActual: 1,
    },
  }
}
