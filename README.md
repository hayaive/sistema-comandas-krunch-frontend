# Krunch · Sistema de Comandas — v1

Sistema de comandas para un puesto de comida (pedidos, cocina, cobro, cierre
del día, administración y menú en TV), construido por **Hayai** según el
`DOCUMENTO-SISTEMA-KRUNCH.md`.

- **Corre 100 % local, sin cuentas ni servidor**: los datos viven en el
  navegador (localStorage) con la semilla cargada. Listo para trabajar.
- **Listo para Supabase al desplegar**: migración SQL completa en
  `supabase/migrations/` y cliente preparado en `src/data/supabase.ts`.

## Correrlo en local

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

Para compilar la versión de producción:

```bash
npm run build      # genera dist/
npm run preview    # sirve dist/ en local
```

## Usuarios y PIN de ejemplo (semilla)

| Usuario | PIN  | Permisos (atajo) |
|---------|------|------------------|
| Ana     | 1111 | Mesero: pedidos |
| Luis    | 2222 | Caja: cocina, cobrar, cierre |
| María   | 3333 | Admin: los 9 permisos |
| José    | 4444 | Personalizado: pedidos + cobrar — **desactivado** |

Los permisos son **granulares y combinables por usuario** (pedidos, cocina,
cobrar, cierre, cifras, platos, tasa, tv, usuarios); los atajos
Mesero/Caja/Admin solo pre-marcan casillas. Los usuarios se **desactivan**,
no se borran. El PIN se guarda como hash SHA-256, nunca en claro, y cada
acción (pedido, cobro, cierre, anulación, cambio de tasa) queda firmada con
el usuario que la hizo.

> Cambia estos PIN desde Admin → Usuarios antes de usar el sistema en serio.

## Módulos

- **Mesero** (permiso `pedidos`): buscador, categorías, rejilla de platos
  disponibles, comanda con referencia y notas por plato; al enviar, el
  pedido aparece al instante en cocina y se imprime la comanda.
- **Caja** (permisos `cocina` / `cobrar` / `cierre`): tablero de cocina
  (marcar listo, reimprimir), cobro con métodos configurables (cada cobro
  guarda la tasa BCV usada) con ticket para el cliente, y cierre del día
  (KPIs, desglose por método, ticket de cierre; el día cerrado queda
  bloqueado en el historial y arranca una jornada nueva).
- **Admin** con pestañas fijas **Resumen · Platos · Usuarios · Tasa BCV ·
  Pantalla TV · Métodos de Pago** (cada cosa en su pestaña, nada enterrado):
  - Resumen (permiso `cifras`): ventas del día, registro de cobros con la
    tasa de cada uno, anulaciones con motivo, historial de días cerrados.
  - Platos (permiso `platos`): barra fija con buscador, filtro y
    «+ Nuevo plato»; alta/edición, disponibilidad, foto y visibilidad en TV.
  - Usuarios (permiso `usuarios`): alta, permisos por casillas con atajos,
    cambio de PIN y activación/desactivación.
  - Tasa BCV (permiso `tasa`): tasa vigente y su cambio, con **historial
    inmutable** (fecha, tasa anterior, tasa nueva y quién la cambió), más la
    configuración del negocio y el ancho de tickera (58/80 mm).
  - Pantalla TV (permiso `tv`): **editor de la cartelera digital** —
    interruptor general, vista previa 16:9 en vivo, contenido por
    secciones ordenables y diseño (ver el punto TV de abajo).
  - Métodos de Pago (permisos `tasa` o `cifras`): catálogo configurable
    (alta y activación) que Caja puede cobrar.
- **TV** (ruta `/tv`, sin acceso): **cartelera digital** editable desde
  Admin → Pantalla TV, al estilo del módulo «Publicidad» de Guaros Wok.
  El contenido se arma por **secciones** ordenables (agregar platos sueltos
  o la categoría completa, reordenar y quitar; lo que entra o sale mueve
  también el interruptor «En TV» de cada plato). El **diseño** es una de
  4 plantillas: **Grid** (6 fotos por pantalla), **Destacado** (un plato a
  pantalla completa que rota), **Menú con precios** (carta por secciones)
  y **Fotográfica** (3 fotos a pantalla completa). Título propio, precios
  en $ y Bs con la tasa del día (se pueden ocultar), sello «Agotado» en el
  plato apagado, **pantalla de pedidos listos** opcional al final de la
  rotación y segundos por pantalla configurables (5/9/12/15). La pestaña
  trae **vista previa 16:9 en vivo**: cada cambio se refleja al instante
  en la TV abierta, sin recargarla.

Regla de oro: **los precios viven en $; los bolívares siempre se calculan
con la tasa vigente**, y quien no tenga el permiso de cifras no ve ninguna
cifra de ventas en ningún módulo.

## Datos locales

- Toda la base vive en localStorage bajo la clave `krunch-db-v1`.
- Para volver a la semilla: borra esa clave (DevTools → Application →
  Local Storage) y recarga.
- La sincronización entre equipos/ventanas abiertas usa el evento
  `storage` del navegador; al conectar Supabase pasa a ser en tiempo real
  entre dispositivos.

## Conectar Supabase (al desplegar)

1. Crea el proyecto en [supabase.com](https://supabase.com).
2. Aplica las migraciones en orden (SQL Editor o `supabase db push`):
   - `supabase/migrations/0001_esquema.sql` — tablas del §9 del documento,
     historial de tasa inmutable (trigger), RLS habilitada.
   - `supabase/migrations/0002_semilla.sql` — la misma semilla de la app
     local (categorías, 9 platos, métodos, configuración y los 4 usuarios
     de ejemplo con su PIN en hash SHA-256 vía pgcrypto).
3. Copia `.env.example` a `.env` y rellena:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. El cliente queda creado en `src/data/supabase.ts` (se activa solo si las
   variables existen). La capa de datos (`src/data/repo.ts` +
   `src/data/actions.ts`) es el único punto a migrar: las pantallas no
   cambian.

> Nota: las políticas RLS de la migración son abiertas (app de un solo
> puesto, equipos propios). Endurécelas si la app se expone fuera de la red
> del local.

## Despliegue (Vercel / Netlify / Railway)

- Build: `npm run build` · Salida: `dist/` · es una SPA: configura el
  *fallback* para que cualquier ruta devuelva `index.html` (en Vercel se
  detecta solo; en Netlify agrega un redirect `/* /index.html 200`), así
  `/tv` funciona al abrirla directo.
- Es **PWA instalable** (manifest + service worker): en el tablet del
  puesto se puede «Agregar a pantalla de inicio».
- La impresión usa CSS `@media print` con el ancho de la tickera
  configurado (58 u 80 mm): comanda de cocina, ticket del cliente y ticket
  de cierre.

## Estructura

```
src/
  data/       tipos (§9), semilla, repositorio local, acciones, cliente Supabase
  lib/        permisos (9 claves + atajos) y formatos ($ / Bs)
  components/ iconos, tickets (pantalla e impresión), avisos, acceso por PIN
  modules/    mesero · caja · admin (resumen, platos, usuarios) · tv
  styles/     tokens y componentes del Design System Krunch + estilos de la app
public/       logo, fotos de platos, manifest y service worker
supabase/     migraciones SQL (esquema + semilla)
```
