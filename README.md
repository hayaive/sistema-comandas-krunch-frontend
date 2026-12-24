# Krunch · Sistema de Comandas — v1

Sistema de comandas para un puesto de comida (pedidos, cocina, cobro, cierre
del día, administración y menú en TV), construido por **Hayai** según el
`DOCUMENTO-SISTEMA-KRUNCH.md`.

- **Datos en la API**: todo (pedidos, cobros, cierres, menú, usuarios y
  roles, tasa BCV, cartelera de TV) se guarda en Postgres a través de la API
  NestJS (`../backend`). El navegador no guarda datos del negocio: solo los
  tokens de la sesión (sessionStorage).

## Correrlo en local

Necesita la API corriendo (ver `../backend/README.md`; por defecto en
http://localhost:3100). Si está en otra dirección, ponla en `VITE_API_URL`
(copia `.env.example` a `.env`).

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

Para compilar la versión de producción:

```bash
npm run build      # genera dist/
npm run preview    # sirve dist/ en local
```

## Usuarios, roles y permisos

Cada persona entra con **usuario y contraseña** y tiene **un rol**; los
permisos (pedidos, cocina, cobrar, cierre, cifras, platos, tasa, tv,
usuarios) vienen del rol. Mesero, Caja y Admin son roles de sistema; desde
Admin → Usuarios se crean roles nuevos con su matriz de permisos. Los
usuarios se **desactivan**, no se borran, y cada acción (pedido, edición,
cobro, cierre, anulación, cambio de tasa) queda firmada por la API con el
usuario de la sesión. El primer usuario es el admin que crea el seed del
backend (`ADMIN_USERNAME` / `ADMIN_PASSWORD`).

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
    «+ Nuevo plato»; alta/edición, disponibilidad, foto, visibilidad en TV
    y **control de stock opcional** por plato (cantidad en la ficha, badge
    en la lista y ajuste con motivo e historial; agotado = no se vende).
  - Usuarios (permiso `usuarios`): alta y edición de usuarios (nombre,
    usuario, contraseña, rol, activo) y roles con su matriz de permisos.
  - Tasa BCV (permiso `tasa`): tasa vigente y su cambio, con **historial
    inmutable** (fecha, tasa anterior, tasa nueva y quién la cambió), más la
    configuración del negocio y el ancho de tickera (58/80 mm).
  - Pantalla TV (permiso `tv`): **editor de la cartelera digital** —
    interruptor general, selector **TV 1 / TV 2** con la dirección propia
    de cada televisor, vista previa 16:9 en vivo del perfil elegido,
    contenido por secciones ordenables y diseño por TV (ver abajo).
  - Métodos de Pago (permisos `tasa` o `cifras`): catálogo configurable
    (alta y activación) que Caja puede cobrar.
- **TV** (ruta `/tv`, sin acceso): **cartelera digital** editable desde
  Admin → Pantalla TV, al estilo del módulo «Publicidad» de Guaros Wok.
  Hay **dos perfiles, TV 1 y TV 2**: cada televisor abre su dirección
  (`/tv?tv=tv1` o `/tv?tv=tv2`; sin parámetro, TV 1). El contenido se arma
  por **secciones** ordenables **compartidas entre las dos TV** (agregar
  platos sueltos o la categoría completa, reordenar y quitar; lo que entra
  o sale mueve también el interruptor «En TV» de cada plato). El **diseño
  es por televisor**: una de 4 plantillas (**Grid** 6 fotos por pantalla,
  **Destacado** un plato a pantalla completa que rota, **Menú con precios**
  carta por secciones y **Fotográfica** 3 fotos a pantalla completa),
  título propio, precios en $ y Bs con la tasa del día (se pueden ocultar),
  sello «Agotado» en el plato apagado o agotado por stock, **pantalla de
  pedidos listos** opcional al final de la rotación y segundos por
  pantalla configurables (mínimo 3). La pestaña trae **vista previa 16:9
  en vivo** del perfil elegido: cada cambio se refleja al instante en la
  TV abierta, sin recargarla.

Regla de oro: **los precios viven en $; los bolívares siempre se calculan
con la tasa vigente**, y quien no tenga el permiso de cifras no ve ninguna
cifra de ventas en ningún módulo.

## Datos y sincronización

- La API es la fuente de verdad: números de pedido, totales, tasa congelada
  de cada cobro y cierres los calcula el servidor.
- `src/lib/api.ts` añade el token a cada llamada, lo renueva una vez ante un
  401 y cierra la sesión si no puede. `src/data/repo.ts` hidrata un store en
  memoria según los permisos del usuario y mapea la forma de la API a los
  tipos de `src/data/types.ts`; `src/data/actions.ts` son las mutaciones.
- Entre equipos: Caja, Mesero y la tasa se refrescan cada 8 s (polling), y
  `/tv` lee `GET /tv?perfil=tv1|tv2` (público) con el mismo intervalo.

## Despliegue (Vercel / Netlify / Railway)

- Define `VITE_API_URL` con la URL pública de la API al compilar.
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
  data/       tipos (§9), store hidratado desde la API + adaptadores, acciones
  lib/        cliente de la API, etiquetas de permisos y formatos ($ / Bs)
  components/ iconos, tickets (pantalla e impresión), avisos, login, tasa
  modules/    mesero · caja · admin (resumen, platos, usuarios) · tv
  styles/     tokens y componentes del Design System Krunch + estilos de la app
public/       logo, fotos de platos, manifest y service worker
supabase/     migraciones SQL del prototipo anterior (sin uso: el esquema vigente está en ../backend)
```
