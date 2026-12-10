# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · Versionado: [SemVer](https://semver.org/lang/es/).
Para publicar una versión: `npm version patch|minor|major --no-git-tag-version` y añade su entrada aquí.
La versión de `package.json` se muestra en el footer y en la pantalla de acceso.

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
