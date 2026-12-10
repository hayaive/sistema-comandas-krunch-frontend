# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · Versionado: [SemVer](https://semver.org/lang/es/).
Para publicar una versión: `npm version patch|minor|major --no-git-tag-version` y añade su entrada aquí.
La versión de `package.json` se muestra en el footer y en la pantalla de acceso.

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
