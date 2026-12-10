-- ==========================================================================
-- KRUNCH · Cartelera digital de la TV (§6.9)
-- La configuración vive en la tabla `configuracion` (clave/valor jsonb,
-- misma forma que en 0002_semilla.sql). La cartelera completa va como UN
-- solo valor JSON bajo la clave 'cartelera': plantilla, título, precios,
-- pantalla de pedidos listos, segundos por pantalla y las SECCIONES con
-- sus platos en orden (los ids son los de la tabla platos).
-- La sección por defecto trae los platos marcados en_tv de la semilla.
-- ==========================================================================

insert into configuracion (clave, valor) values
  ('cartelera', '{
    "plantilla": "grid",
    "titulo": "NUESTRO MENÚ",
    "mostrarPrecios": true,
    "incluirPedidosListos": true,
    "segundosPorPantalla": 9,
    "secciones": [
      {
        "id": "sec-menu",
        "titulo": "Menú",
        "platoIds": [
          "pl-pepito", "pl-burger", "pl-perro", "pl-alitas", "pl-papas",
          "pl-tequenos", "pl-malta", "pl-refresco", "pl-jugo"
        ]
      }
    ]
  }'::jsonb)
on conflict (clave) do nothing;
