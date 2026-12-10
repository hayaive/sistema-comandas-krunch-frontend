-- ==========================================================================
-- KRUNCH · Semilla (la misma que trae la app local, §12)
-- Usuarios de ejemplo — PIN con SHA-256 (pgcrypto):
--   Ana 1111 (Mesero) · Luis 2222 (Caja) · María 3333 (Admin)
--   José 4444 (pedidos+cobrar, DESACTIVADO)
-- Reemplazar menú y usuarios por los reales del cliente antes de entregar.
-- ==========================================================================

insert into categorias (id, nombre, orden) values
  ('cat-comidas', 'Comidas', 1),
  ('cat-extras',  'Extras',  2),
  ('cat-bebidas', 'Bebidas', 3)
on conflict (id) do nothing;

insert into platos (id, nombre, categoria_id, precio_usd, foto_url, disponible, en_tv, orden) values
  ('pl-pepito',   'Pepito Krunch especial', 'cat-comidas', 6.50, '/platos/plato-pepito.jpg',   true, true, 1),
  ('pl-burger',   'Hamburguesa Krunch',     'cat-comidas', 5.00, '/platos/plato-burger.jpg',   true, true, 2),
  ('pl-perro',    'Perro caliente full',    'cat-comidas', 3.50, '/platos/plato-perro.jpg',    true, true, 3),
  ('pl-alitas',   'Alitas BBQ (8 pzas)',    'cat-comidas', 7.00, '/platos/plato-alitas.jpg',   true, true, 4),
  ('pl-papas',    'Papas rústicas',         'cat-extras',  2.50, '/platos/plato-papas.jpg',    true, true, 5),
  ('pl-tequenos', 'Tequeños (6 und)',       'cat-extras',  3.00, '/platos/plato-tequenos.jpg',  true, true, 6),
  ('pl-malta',    'Malta 355 ml',           'cat-bebidas', 1.50, '/platos/plato-malta.jpg',    true, true, 7),
  ('pl-refresco', 'Refresco 1.5 L',         'cat-bebidas', 2.00, '/platos/plato-refresco.jpg', true, true, 8),
  ('pl-jugo',     'Jugo de parchita',       'cat-bebidas', 2.50, '/platos/plato-jugo.jpg',     true, true, 9)
on conflict (id) do nothing;

insert into usuarios (id, nombre, permisos, pin_hash, activo) values
  ('us-ana',   'Ana',   array['pedidos'],
   encode(digest('1111','sha256'),'hex'), true),
  ('us-luis',  'Luis',  array['cocina','cobrar','cierre'],
   encode(digest('2222','sha256'),'hex'), true),
  ('us-maria', 'María', array['pedidos','cocina','cobrar','cierre','cifras','platos','tasa','tv','usuarios'],
   encode(digest('3333','sha256'),'hex'), true),
  ('us-jose',  'José',  array['pedidos','cobrar'],
   encode(digest('4444','sha256'),'hex'), false)
on conflict (id) do nothing;

insert into metodos_pago (id, clave, nombre, moneda, activo) values
  ('mp-efectivo-usd', 'efectivo_usd', 'Efectivo $', 'usd', true),
  ('mp-efectivo-bs',  'efectivo_bs',  'Efectivo Bs', 'bs', true),
  ('mp-pago-movil',   'pago_movil',   'Pago móvil',  'bs', true)
on conflict (id) do nothing;

insert into configuracion (clave, valor) values
  ('nombre_negocio',        '"Krunch"'::jsonb),
  ('datos_ticket',          '"Puesto de comida"'::jsonb),
  ('tasa_bcv',              '124.50'::jsonb),
  ('ticket_ancho_mm',       '80'::jsonb),
  ('tv_activa',             'true'::jsonb),
  ('tv_destacado_plato_id', '"pl-pepito"'::jsonb),
  ('jornada_actual',        '1'::jsonb)
on conflict (clave) do nothing;
