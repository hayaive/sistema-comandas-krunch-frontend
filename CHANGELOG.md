# Changelog

## [2.26.6] - 2026-12-28
### Corregido
- **Prueba de actualización en los TV** (Elis 2026-12-28, en Krunch con los dos televisores por navegador): cambio mínimo e inocuo, solo la versión, para comprobar en vivo que al desplegar sale la banda «Nueva versión de Krunch» en la cartelera y la pantalla se recarga sola a los 30 segundos, sin tocar el TV. Sin cambios de lógica ni de pantalla.

## [2.26.5] - 2026-12-25
### Corregido
- **Fuera la tarjeta de impresión de Admin** (Elis 2026-12-25: «Sigue saliendo lo de apagar impresora»). Ya no hay ajuste visible de impresora en ningún lado: ni botón en la cabecera ni tarjeta al pie de Admin. La impresión automática queda apagada por defecto (solo un equipo de caja ya marcado la conserva) y imprimir a mano siempre se puede en cualquier equipo.

## [2.26.4] - 2026-12-24
### Corregido
- **Fuera el botón «Impresora en caja» de la cabecera** (Elis 2026-12-24: «quita ese botón»). El ajuste de impresión automática vive ahora discreto al pie de Admin («Impresión automática en este equipo»), apagado por defecto y guardado en el propio equipo: solo se enciende una vez en la caja con la tickera. Sin cambios de lógica: imprimir a mano siempre se puede en cualquier equipo y la automática sigue saliendo solo en caja.

## [2.26.3] - 2026-12-24
### Corregido
- **Imprimir a mano siempre se puede** (aclaración de Elis 2026-12-24): lo que no debe pasar es que al enviar la comanda desde el teléfono se dispare la impresión sola; la persona en caja sí puede imprimir sin problema. Los botones «Imprimir comanda» (En cocina) e «Imprimir ticket del cliente» ya no salen deshabilitados ni dicen «Se imprime en caja»: imprimen en el equipo donde se tocan. La automática sigue igual: solo el equipo de caja marcado con el interruptor imprime solo comandas y recibos. El ticket de cierre también imprime a mano en cualquier equipo.

## [2.26.2] - 2026-12-24
### Corregido
- **«Instalar app» ya no sale con la app instalada, ahora sí en escritorio** (Elis 2026-12-24: en v2.26.1 seguía saliendo aunque Chrome decía «Abrir en aplicación»). Causa: en Chrome/Edge de escritorio (140+) `getInstalledRelatedApps()` solo reporta la PWA instalada si la entrada `related_applications` trae el `id` absoluto de la app; sin `id` resolvía vacío. El manifiesto declara ahora `id` absoluto (`https://krunch.hayai.com.ve/`, el mismo de la instalación existente) y la entrada `webapp` con ese `id`. Además la detección es por estados: el botón no se muestra mientras se verifica, la ausencia se confirma en un rechequeo a los 1.5 s, y se vuelve a consultar al recuperar el foco, en `pageshow` y cuando la app instalada guarda su marca en el equipo (evento `storage`). Sin pedir borrar datos.

## [2.26.1] - 2026-12-24
### Corregido
- **«Instalar app» ya no sale si Krunch ya está instalada en el equipo** (Elis 2026-12-24: el botón seguía apareciendo en el navegador aunque la app ya estaba instalada). Causa: `getInstalledRelatedApps()` devolvía vacío porque el manifiesto no se declaraba a sí mismo en `related_applications`; ahora sí (`platform: webapp`, URL del propio manifiesto, `prefer_related_applications: false`) y Chrome reporta la instalación también desde la pestaña. Además la instalación se recuerda en el equipo (`localStorage`) al abrir la app instalada o al instalarla, y si el navegador vuelve a ofrecer instalar (`beforeinstallprompt`, señal de que ya no está) la marca se borra y el botón reaparece.

## [2.26.0] - 2026-12-24
### Añadido
- **La impresora solo vive en caja**: interruptor por equipo en la cabecera («Impresora en caja» / «Impresora aquí»), guardado en el propio equipo y **apagado por defecto**. El teléfono que factura ya no dispara el diálogo de impresión al enviar comandas ni al cobrar. Solo el equipo de caja, con el interruptor encendido una vez, imprime: comandas nuevas o editadas y recibos cobrados desde cualquier equipo salen solos en su tickera al llegar por el sondeo (sin reimprimir lo que ya existía al abrir). Los botones de reimprimir/ticket dicen «Se imprime en caja» y se deshabilitan en equipos sin impresora.

## [2.25.0] - 2026-12-24
### Corregido (auditoría completa 2026-12-24, hallazgos frontend)
- **Secciones TV: ninguna es ninguna**: desmarcar la última sección de un televisor ya no vuelve a mostrar todas. Contrato coordinado con el backend: `seccionIds` null = todas (incluidas las nuevas), [] = ninguna («Ninguna sección marcada: TV no muestra platos») y [ids] = solo esas; borrar una sección tampoco resucita la selección a «todas». Requiere el backend con ese contrato (desplegar backend primero o junto).
- **Cortesía $0 cobrable**: un pedido de total $0 ya se puede registrar desde Por cobrar («Registrar cortesía $0»); antes el botón exigía un monto mayor que 0 y quedaba trabado. Requiere el backend que acepta cobro $0 para pedidos de total $0.
- **Cierre con confirmación y día $0**: «Cerrar el día» pide confirmación con el resumen (y avisa si quedan pedidos sin cobrar); una jornada sin ventas ya se puede cerrar en $0 (antes el botón salía deshabilitado). Requiere el backend que permite cerrar sin cobros.
- **Modales con el pedido vivo**: cobrar, editar y eliminar leen el pedido actualizado del sondeo, no la foto de cuando se abrió el modal; si otro equipo lo cobra/elimina mientras tanto, el modal se cierra con aviso en vez de cobrar un fantasma.
- **La ficha del plato no sobrescribe el stock**: guardar precio/nombre/foto ya no revierte la cantidad en stock; si el plato ya controlaba stock, la cantidad solo cambia por ventas o por «Ajustar stock» (con motivo e historial), y la ficha muestra cuántas quedan al momento.
- **Service worker con versión de verdad**: la caché toma la versión de la URL de registro (`/sw.js?v=<versión>`), así funciona aunque el despliegue copie el archivo tal cual; además el build falla si `dist/sw.js` quedara con el marcador sin sustituir.
- **CSP por meta**: política de seguridad de contenido prudente en `index.html` (scripts solo propios; imágenes y conexión https por la API) y `referrer: same-origin`, mientras el servidor no permita cabeceras HTTP.
- **CI**: workflow que compila (`npm ci` + build) y verifica el service worker en cada PR y push a main; falta marcarlo como chequeo requerido en la protección de main.

## [2.24.0] - 2026-12-24
### Añadido
- **Secciones por televisor**: Admin → Pantalla TV → Diseño gana **«Secciones que muestra · TV 1/TV 2»** con un interruptor por sección: un televisor puede mostrar solo Bebidas y el otro las comidas. Con todas marcadas muestra la cartelera completa (incluidas las secciones nuevas); desmarcar una deja seleccionadas las demás. El contenido se sigue armando una vez en «Contenido» y los ids de sección ahora viajan en el guardado para conservarse entre guardados. Requiere el backend con `seccionIds` por perfil (desplegar backend primero o junto).

## [2.23.1] - 2026-12-24
### Corregido
- **En cocina no es venta**: el Histórico de ventas solo lista y cuenta pedidos cobrados («N venta(s) cobrada(s) · total…»); antes un pedido En cocina salía como «1 venta(s) · total pagado $0.00». Se quita el filtro por estado (ya no hay estados que filtrar: todo lo listado está pagado), la fecha mostrada es la de cobro y el vacío dice «Sin ventas cobradas…». Resumen y Cierre ya sumaban solo cobros. Requiere el backend que filtra el histórico por pagado/fecha de cobro; aun contra la API vieja la pantalla ya no cuenta cocina/por cobrar.

## [2.23.0] - 2026-12-24
### Añadido
- **Las 4 plantillas TV elegidas**: Admin → Pantalla TV ofrece por perfil (TV 1/TV 2) **Grid naranja**, **Plato héroe + lista**, **Menú pizarra crema** y **Burbujas de sabor**, con datos reales de secciones/platos, precios $/Bs, sello AGOTADO y pantalla de pedidos listos; rotación mínimo 3 s. Requiere backend que acepte `heroe`/`burbujas`.

## [2.22.2] - 2026-12-24
### Corregido
- **«Eliminar» en vez de «Anular»**: en En cocina, Por cobrar, Resumen e histórico el botón y los textos visibles dicen **Eliminar / Eliminado** (antes Anular/Anulado, residuo de una versión anterior). La ventana de confirmación pide el motivo igual y queda registrado; la lógica y el histórico interno no cambian.

## [2.22.1] - 2026-12-24
### Corregido
- **Editar solo En cocina**: en Por cobrar ya no aparece el botón «Editar» (quedan Anular y Cobrar); una comanda lista para cobrar no se modifica. Editar sigue disponible en En cocina. Al editar, el tope de stock en pantalla usa la diferencia neta (subir una línea existente también se chequea; quitar y agregar compensa). Requiere el backend que rechaza editar pedidos en «cobrar» (409) para que la regla no dependa solo de la pantalla.

## [2.22.0] - 2026-12-24
### Añadido
- **Dos televisores, dos diseños (TV 1 y TV 2)**: Admin → Pantalla TV gana selector **TV 1 / TV 2**, cada uno con su plantilla (Grid, Destacado, Menú con precios o Fotográfica), título, mostrar precios, pantalla de pedidos listos y segundos por pantalla (opciones **3/5/9/12/15 s**, mínimo 3 validado: un valor menor no se guarda y avisa). Cada televisor abre su dirección propia —**`/tv?tv=tv1`** y **`/tv?tv=tv2`**— copiable y abrible desde la barra superior, y la vista previa muestra el perfil elegido. Las **secciones de platos son compartidas** entre las dos TV (se aclara en Contenido y en Diseño); lo que cambia por televisor es el diseño. La vista TV pide su perfil a la API (`GET /tv?perfil=tv1|tv2`) y rota como mínimo cada 3 s; sin parámetro sigue siendo la TV 1 de siempre.
- **Control de stock por plato**: en la ficha del plato, interruptor «Controlar stock» con su cantidad (sin control, el plato se vende sin límite como siempre). En la lista, badge **«Stock: N»** o **«Agotado»**, y botón **«Ajustar stock»** que abre una ventana para agregar/quitar unidades con motivo, con el historial básico de los últimos movimientos. En el Mesero, el plato agotado por stock se ve con el sello **Agotado** y no se puede agregar; con 5 unidades o menos avisa **«Quedan N»** y la comanda no deja pasar de las que quedan. Requiere el backend con perfiles de cartelera y stock (`perfiles` en la cartelera, `stockCantidad`/`agotadoPorStock` en el plato y los endpoints de ajuste e historial): desplegar backend primero o junto.

## [2.21.1] - 2026-12-23
### Corregido
- **Ticket ajustado a tickera de 58 mm (Roccia RC-5801)**: el ancho útil de 48 mm ahora incluye los márgenes internos; antes el contenido medía 52 mm y Chrome o el driver podía recortarlo o reescalarlo. Fuente y logo se ajustan a 58 mm, las filas largas parten sin tapar el monto y queda avance de papel al final para arrancar el ticket. Admin recuerda imprimir con papel 58 mm, márgenes «Ninguno» y escala 100 %. Encabezado del recibo: «Lunchería» y «RECIBO» (antes «Puesto de comida» / «COMANDA · EN COCINA»); avance final de 18 mm para que el corte manual de la Roccia quede pasado el contenido.

## [2.21.0] - 2026-12-20
### Corregido (auditoría completa 2026-12-20, hallazgos frontend)
- **Dinero neto**: Resumen y Cierre del día suman NETO (recibido − vuelto), igual que el cierre de la API; antes el vendido y el desglose por método se inflaban con el excedente devuelto. El desglose muestra también los Bs netos y nunca sale negativo. Ticket promedio por pedido único (un pago mixto cuenta una vez, no por parte).
- **Bs real recibido**: el cobro simple y cada parte del mixto envían `montoBs` con los bolívares exactos que entregó el cliente; antes se convertía a $ redondeado y la API reconstruía unos Bs distintos (Bs 5.000 a tasa 939 quedaba como Bs 4.995,48). Requiere el backend con `montoBs` en el DTO de cobro: desplegar backend primero o junto.
- **La comanda nueva del Mesero se imprime de verdad** al enviarla, como promete la pantalla (antes solo al editar/reimprimir desde Caja).
- **Sesión a prueba de cortes**: un fallo de red al refrescar el token ya no borra la sesión (solo un 401 confirmado); dos pestañas ya no se revocan el refresh entre sí (candado del navegador + relectura de tokens). Al abrir sin conexión con sesión guardada, ofrece reintentar en vez de mandar al login.
- **Cambiar la moneda de un plato convierte el monto** con la tasa vigente ($5 → Bs 4.695 a tasa 939), en la lista y en la ficha; antes reinterpretaba el número ($5 → Bs 5).
- **Sondeo completo**: catálogo, métodos de pago, cartelera, usuarios, configuración y cierres también se refrescan desde otros equipos (cada ~24 s; lo operativo sigue cada 8 s), y los permisos cambiados en otro equipo se aplican sin volver a iniciar sesión. Al volver a la app, refresca al instante.
- **Histórico de ventas**: avisa si el resultado viene truncado (si la API lo expone, y también al llegar al límite de 1.000); anular un pedido de una jornada ya cerrada sale deshabilitado con la explicación (antes era un botón muerto). Cierres y tasa avisan que se muestran los últimos 100.
- **PWA**: la caché del service worker lleva la versión de la app (`krunch-<versión>`, inyectada en el build) y el registro va como `/sw.js?v=<versión>`; la comanda en curso se guarda como borrador y sobrevive a la recarga de actualización (con aviso al recuperarla); la TV avisa la nueva versión con una banda y se actualiza sola en 30 s.
- **Tickets**: el ticket de cobro muestra recibido, vuelto, hora de COBRO (antes la de creación) y los datos del negocio configurados; la tarjeta de cobro confirmado ya dice «Pagado».
- **Guardado de plato atómico**: si la foto o la cartelera fallan tras crear el plato, reintentar edita ese mismo plato en vez de duplicarlo.
- **Foto de categoría en el Mesero**: la burbuja resuelve la foto subida contra la API (antes salía rota) y un plato sin foto muestra su inicial, sin `<img src="">` roto en Mesero, Platos, Pantalla TV ni la cartelera.
- **Decimales libres**: precio y tasa aceptan «1.234» (miles), «1.000,50», «6.1» y «6,1» y los leen bien; antes «1.234» se leía 1,23 y «1.000,50» daba error.
- **Tasa manual con guarda**: un salto mayor al 10 % frente a la vigente pide confirmación (dedazo).
- **Zoom móvil libre** (accesibilidad): ya no se bloquea ampliar la pantalla en el teléfono.
- **Login insensible a mayúsculas**: entrar como «MARIA» funciona (los usuarios se crean en minúsculas) y el campo ya no autocapitaliza.
- **Eliminar usuario**: la confirmación es un diálogo centrado, lejos del primer clic (antes «Confirmar eliminar» aparecía en el mismo sitio y un doble clic borraba).

## [2.20.4] - 2026-12-15
### Añadido
- Pago mixto: botón «Pagar el resto» bajo cada método (pedido de Elis, recuperado del PR #46 que quedó sin mergear). Autocompleta esa fila con lo que falta para el total, convertido a la moneda del método con la tasa vigente, y deja la suma exacta lista para cobrar. Si ya hay excedente, el botón no aparece.

## v2.20.3 — 2026-12-14

- **Conteo en las pestañas de Caja**: «En cocina» y «Por cobrar» muestran su numerito flotante naranja (mismo estilo del badge de la barra inferior) cuando hay pedidos, también con la pestaña inactiva; en cero se oculta. La suma de ambos coincide con el badge de Caja en la tabbar, así nadie adivina dónde está el pendiente.

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · Versionado: [SemVer](https://semver.org/lang/es/).
Para publicar una versión: `npm version patch|minor|major --no-git-tag-version` y añade su entrada aquí.
La versión de `package.json` se muestra en el footer y en la pantalla de acceso.

## [2.20.2] - 2026-12-14

### Corregido
- Botones de regresar visibles donde faltaban (auditoría de navegación pedida por Elis): cobrar simple y mixto ahora tienen «← Volver a por cobrar» arriba (antes solo se salía tocando fuera); editar un pedido desde Caja tiene «← Volver» en el encabezado (antes el Cancelar quedaba dentro de la hoja de comanda cerrada en móvil); el formulario de usuarios abre como ventana superpuesta con × visible (antes caía debajo de la lista, fuera de pantalla en móvil, igual que pasaba con Platos).
- La sesión ya no se pierde con cada actualización: los tokens se guardan en localStorage (sobrevive actualización, cierre y reapertura de la app) en vez de sessionStorage, con migración automática de la sesión existente. Solo se sale con «Salir» o al vencer el refresh token.
## [2.20.0] - 2026-12-14
### Añadido
- Regla de cobro de Elis en Caja (simple y mixto): se va descontando lo pagado; si el monto recibido es menor que el total NO se puede procesar (botón bloqueado con el restante en $ y Bs), y si es mayor sí se cobra, con alerta modal «Excedente de $x (Bs y): entregar vuelto al cliente» para confirmar antes de procesar.
- Cobro simple con campo «Monto recibido» en la moneda del método elegido (Bs o $, coma o punto decimal), precargado con el total y equivalente en vivo; se envía a la API el monto recibido real.
- Pago mixto: ya no exige suma exacta ni recorta al total; envía lo recibido real y el excedente se muestra como vuelto. El vuelto que devuelve la API se muestra en el cobro confirmado y en el registro de ventas.

## [2.19.3] - 2026-12-14
### Corregido
- Pago mixto en móvil: el apartado se salía de pantalla y cortaba textos, campos y el botón Cobrar (reporte de Elis). Ahora las filas método+monto viven dentro de la tarjeta a 360–390 px, sin desborde.
- Pago mixto por moneda del método: si el método es en bolívares (Efectivo Bs, Pago Móvil, Punto…) el campo pide «Monto Bs» y se escribe en bolívares, con el equivalente en $ en vivo; si es en dólares, «Monto $» con equivalente en Bs. La suma convierte con la tasa vigente (ajuste de 1 centavo por redondeo) y el faltante se muestra en $ y Bs. En el cobro simple, el botón muestra el total en la moneda del método elegido.

## [2.19.2] - 2026-12-14
### Corregido
- Editar/Nuevo plato en móvil: el selector de moneda ocupaba todo el ancho y el campo de precio quedaba fuera de la tarjeta, sin dónde escribir el precio (reporte de Elis). Ahora moneda compacta + precio visible y editable, con equivalente en vivo.
### Cambiado
- Aviso de actualización: fuera la píldora negra montada sobre la barra de comanda en móvil (se veía fea y poco amigable, reporte de Elis). Ahora es un diálogo centrado estilo Krunch —logo K, «¡Actualización disponible!»— con «Ahora no» (no vuelve a molestar en esa sesión; reaparece al reabrir si sigue desactualizada) y «Actualizar».

## [2.19.1] - 2026-12-14
### Corregido
- Editar/Nuevo plato en móvil: la ficha se abría debajo de la lista, fuera de pantalla, y parecía que no pasaba nada (reporte de Elis). Ahora la ficha abre como modal superpuesto centrado, con scroll interno, cierre con × o tocando fuera, igual en móvil y PC.

## [2.19.0] - 2026-12-14
### Añadido
- Moneda por plato (pedido de Elis): en la ficha y en el precio rápido de la lista se elige si el precio se fija en $ o en Bs, con el equivalente del día al lado. Mesero, Caja, TV, tickets e histórico muestran el precio en su moneda primero y el equivalente después; cada venta guarda total en Bs, total en $ y la tasa de ese día.

## [2.18.1] - 2026-12-14
### Corregido
- Precios y montos aceptan cualquier decimal (ej.: 6.1): los campos ya no son type=number con paso 0.25, que el navegador rechazaba; texto decimal con coma o punto, como la tasa (reporte de Elis).

## [2.18.0] - 2026-12-14
### Añadido
- Admin → Usuarios: botón «Eliminar» con confirmación. La API solo elimina usuarios sin historial; con pedidos/cobros firmados avisa que se desactive (pedido de Elis).

## [2.17.0] - 2026-12-14
### Cambiado
- Cartelera TV plantilla Grid: fondo naranja degradado para que las cards blancas resalten (le gustó al cliente; irá en uno de los 2 TV del local, vía Elis).

## [2.16.6] - 2026-12-14
### Corregido
- El service worker se registra como /sw.js?v=2 para saltar la caché HTTP de 4 h y que la limpieza interna llegue de inmediato a los equipos (reporte de Elis).

## [2.16.5] - 2026-12-14
### Corregido
- Limpieza de caché interna: el service worker nuevo borra las cachés viejas, el manifiesto e iconos van a la red primero y la app se recarga sola al actualizarse. El cliente no borra historial ni datos (pedido de Elis).

## [2.16.4] - 2026-12-14
### Corregido
- Iconos con nombres nuevos (icon-k-*.png): Chrome detecta el cambio y actualiza el icono instalado solo, sin que el cliente borre datos (reporte de Elis).

## [2.16.3] - 2026-12-14
### Corregido
- El icono K no aparecía al reinstalar: las URL de los iconos llevan ?v=2 para saltar la caché de Chrome y el fondo de arranque queda naranja (reporte de Elis).
- El botón «Instalar app» captura el instalador desde la carga de la página y se oculta si la app ya está instalada en el equipo (reporte de Elis).

## [2.16.2] - 2026-12-14
### Corregido
- El favicon con la K no se veía: el archivo estaba en producción pero el enlace en index.html apuntaba al icono viejo. Ahora apunta a /favicon.svg (reporte de Elis).

## [2.16.1] - 2026-12-14
### Corregido
- «Lista para cobrar», cobrar y anular ya no se quedan pegados esperando la red: la pantalla responde al instante y la confirmación va detrás (reporte de Elis).

## [2.16.0] - 2026-12-14
### Cambiado
- Ventas queda en dos pestañas: «Resumen del día» e «Histórico de ventas» con filtro por fechas (hoy / 7 / 30 días o rango), búsqueda, filtro por estado y detalle completo de cada venta al tocarla — ítems, cobros y anulaciones en un solo histórico (pedido de Elis). Requiere backend v1.9.0.

## [2.15.0] - 2026-12-14
### Añadido
- Dentro de Cierre, pestaña propia «Historial de cierres» junto a «Cierre del día», con contador de días cerrados (pedido de Elis).

## [2.14.2] - 2026-12-14
### Corregido
- El aviso «Hay una nueva versión» nunca llegó a producción (quedó en una rama ya mergeada): ahora sí va montado, revisa al abrir y cada 30 s saltando la caché del service worker (reporte de Elis).

## [2.14.1] - 2026-12-14
### Corregido
- El Historial de cierres se montaba sobre las tarjetas de desglose y cierre: la vista Cierre del día ahora scrollea completa (captura de Elis).

## [2.14.0] - 2026-12-14
### Agregado
- Filtros de búsqueda en los históricos: cobros (texto + método), pedidos y anulaciones (texto + estado) e historial de cierres (texto) (pedido de Elis).
- Todos los históricos muestran fecha completa con hora y número secuencial: cobro #, pedido #, jornada # y registro de tasa #.
### Cambiado
- El Historial de cierres se mudó del Resumen al módulo Cierre del día.
- Icono del navegador (favicon) dedicado: la K del logo sobre naranja, legible en la pestaña (elección de Elis).

## [2.13.0] - 2026-12-12
### Agregado
- Logo de Krunch en blanco y negro en la cabecera de los tickets impresos: comanda, ticket de cobro y cierre del día (pedido de Elis).

## [2.12.0] - 2026-12-12
### Agregado
- Ojito para ver/ocultar la contraseña en el inicio de sesión y en el formulario de usuarios (pedido de Elis).

## [2.11.0] - 2026-12-12
### Cambiado
- Nombre del cliente OBLIGATORIO en el Mesero (orden de Elis): sin nombre no se envía la comanda, y el nombre sale destacado en la comanda de cocina, en el papel impreso y al cobrar.
- Al cobrar, los métodos de pago salen en lista desplegable con el monto de cada uno y un solo botón Cobrar (antes parrilla de botones); Pago mixto queda como opción secundaria.

## [2.10.0] - 2026-12-12
### Agregado
- Métodos de pago editables y eliminables (pedido de Elis): el nombre se edita tocándolo en la lista y cada método tiene botón Eliminar; si ya tiene cobros, la API lo impide con el motivo y se desactiva con el interruptor.

## [2.9.0] - 2026-12-12
### Corregido
- Versión móvil sólida (reporte de Elis con captura): sin zoom accidental — viewport fijo y campos a 16 px para que el teléfono no haga zoom al tocarlos —, sin rebote de scroll ni desbordes laterales; la fila de plato reacomoda precio/TV/acciones debajo del nombre, el buscador de platos ocupa su propia fila, cabecera y pestañas de Admin compactas y barra inferior con área segura.

## [2.8.0] - 2026-12-10
### Añadido
- Pago mixto al cobrar (pedido de Elis): junto a los métodos aparece «Pago mixto» para repartir el total entre 2–6 métodos (ej. parte pago móvil, parte efectivo), con indicador de cuánto falta o sobra; solo cobra cuando suma exacto. El ticket y el cierre desglosan por método. Requiere backend v1.5.0.

## [2.7.0] - 2026-12-10
### Añadido
- Foto del plato subida desde el equipo (pedido de Elis: nada de pegar URL): botón «Subir foto desde el equipo» en la ficha, con vista previa; la imagen se reduce a máx. 900 px en el navegador y se guarda en el servidor. Las fotos de referencia quedan como opción secundaria y se puede quitar la foto. Requiere backend v1.4.0.

## [2.6.0] - 2026-12-10
### Añadido
- Admin → Usuarios → «Reiniciar datos de prueba»: borra platos, ventas y cierres para empezar de cero (deja categorías, usuarios y configuración), con confirmación escrita REINICIAR. Requiere backend v1.3.0.

## [2.5.1] - 2026-12-10
### Corregido
- Asignar un icono de categoría se sentía colgado: esperaba el PATCH y luego recargaba todo el catálogo (3 viajes a la API de ~0,5 s cada uno) con la pantalla bloqueada. Ahora el icono se aplica al instante y se guarda detrás (si la API falla, se revierte y avisa). Guardar/renombrar categorías y reordenarlas también dejan de recargar el catálogo.

## [2.5.0] - 2026-12-10
### Añadido
- **Iconos 3D de categorías**: librería de 20 iconos glossy estilo Krunch (hamburguesa, pepito, perro, alitas, papas, tequeños, refresco, jugo, malta, postre, helado, café, combo, empanada, arepa, pizza, ensalada, parrilla, sándwich y salsa). En **Admin → Platos → Categorías**, el botón «Icono» abre el selector; la burbuja del Mesero muestra el icono elegido y «Todo» lleva el de combo. Sin icono, se sigue viendo la foto del primer plato. Requiere el backend v1.2.0 (columna `categorias.icono`).

## [2.4.0] - 2026-12-10
### Cambiado
- El **cierre del día** sale de Caja y vive en **Admin → Cierre del día**: lo hace el admin, o el usuario que tenga el permiso «cierre». Caja queda solo con En cocina y Por cobrar.

## [2.3.0] - 2026-12-10
### Añadido
- **Eliminar categorías** desde Admin → Platos → Categorías, con confirmación. La API ya lo soportaba (`DELETE /categorias/:id`); faltaba el botón. Una categoría con platos no se puede eliminar: el sistema avisa cuántos tiene para moverlos o eliminarlos primero.

## [2.2.2] - 2026-12-10
### Cambiado
- El botón **TV** sale de la navegación principal: la configuración de la pantalla publicitaria vive dentro de **Admin → Pantalla TV** (la pestaña ya existía) y tener los dos botones confundía. El módulo Admin se muestra también a quien solo tiene el permiso de TV.
- El manifest ya referencia los iconos cuadrados subidos a `public/` (192, 512 y maskable) en vez del logo rectangular; el icono de iOS también pasa al cuadrado.

## [2.2.1] - 2026-12-10
### Corregido
- El botón **Admin** de la navegación no hacía nada visible cuando se estaba en la configuración de la TV (ya se estaba dentro del módulo Admin, en su pestaña Pantalla TV). Ahora, al tocar Admin desde ahí, vuelve a la primera pestaña de Admin.

## [2.2.0] - 2026-12-10
### Añadido
- **Eliminar platos** desde Admin → Platos, con confirmación. La API ya lo soportaba (`DELETE /platos/:id`); faltaba el botón. El historial no se toca: cada línea de pedido conserva nombre y precio copiados. Al eliminar, el plato también sale de la cartelera de TV.

## [2.1.0] - 2026-12-10
### Añadido
- Botón **«Instalar app»** (PWA): en la pantalla de acceso y en el encabezado, para instalar Krunch como app en el móvil o la PC sin pasar por el menú del navegador. En iPhone muestra los pasos de Safari («Añadir a pantalla de inicio»); desaparece cuando la app ya está instalada.

## [2.0.1] - 2026-12-10
### Cambiado
- El botón **TV** de la navegación (escritorio y móvil) ahora lleva a la configuración de la pantalla publicitaria (Admin → Pantalla TV) en vez de abrir la vista /tv en otra pestaña. La vista pública se sigue abriendo desde esa configuración («Ver TV») y desde la pantalla de acceso.

## [2.0.0] - 2026-12-09
### Cambiado (incompatible)
- **Todos los datos se guardan en la base de datos vía la API**: categorías, platos, pedidos, cocina, cobros, cierres, tasa, métodos de pago, usuarios, roles, configuración y cartelera. Nada de negocio queda en localStorage (se limpia la clave vieja `krunch-db-v1`).
- Usuarios con usuario + contraseña y **roles** (permisos por rol); se elimina el PIN. Admin → Usuarios gestiona usuarios y la matriz de roles.
- Se retira la subida de foto desde el equipo (la API solo acepta URL); se mantiene elegir foto de referencia o pegar una URL.

### Añadido
- Editar comanda desde Caja con la misma pantalla de Mesero (cards de productos + comanda actual), «Guardar cambios» / «Cancelar».
- Tasa BCV: clic en el chip del encabezado para editarla a mano o «Actualizar desde BCV»; el historial muestra si vino del BCV o de una persona.
- Actualización automática entre equipos (consulta cada 8 s) para pedidos, pagos y tasa.
- Cards de productos más grandes: precio en $ destacado y precio en Bs debajo.

### Corregido
- Logo centrado en la pantalla de acceso.

## [1.2.0] - 2026-12-09
### Añadido
- Caja: las comandas en cocina o por cobrar se pueden **editar** (cantidades, notas, agregar/quitar platos, referencia y nota general) y **anular** con motivo obligatorio.
- Las líneas existentes conservan su precio original; las nuevas toman el precio actual del menú.
- Al editar una comanda en cocina se reimprime automáticamente; el ticket muestra «Editado HH:MM».

### Cambiado
- Mesero: al enviar la comanda ya no se muestra ni se imprime el ticket; solo aparece el aviso «Comanda #N enviada con éxito a la cocina».

## [1.1.1] - 2026-12-09
### Corregido
- TV: las fotos de los platos se ven completas (antes se recortaban al centro).

## [1.1.0] - 2026-12-09
### Añadido
- Inicio de sesión con usuario y contraseña contra la API (`POST /auth/login`), con refresh y logout.
- Número de versión en el footer y en la pantalla de acceso.

### Cambiado
- Se retira el acceso por perfil + PIN de 4 dígitos. Los datos (pedidos, platos, etc.) siguen en localStorage.

## [1.0.0]
- Versión inicial local (localStorage).
