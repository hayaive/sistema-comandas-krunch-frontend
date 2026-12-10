-- ==========================================================================
-- KRUNCH · Esquema (DOCUMENTO-SISTEMA-KRUNCH.md §9)
-- Aplicar en el SQL Editor de Supabase o con `supabase db push`.
-- Incluye las extensiones v1 de las decisiones recomendadas del §15:
-- notas por plato, anulaciones registradas, métodos configurables,
-- jornada operativa del cierre y control de la vista TV.
-- ==========================================================================

create extension if not exists pgcrypto;

create table if not exists categorias (
  id     text primary key,
  nombre text not null,
  orden  int  not null default 0
);

create table if not exists platos (
  id          text primary key,
  nombre      text not null,
  categoria_id text not null references categorias(id),
  precio_usd  numeric(10,2) not null check (precio_usd >= 0),
  foto_url    text not null default '',
  disponible  boolean not null default true,
  en_tv       boolean not null default true,
  orden       int not null default 0,
  creado_el   timestamptz not null default now()
);

create table if not exists usuarios (
  id        text primary key,
  nombre    text not null,
  -- Claves combinables por usuario (§6.8): pedidos, cocina, cobrar,
  -- cierre, cifras, platos, tasa, tv, usuarios. El atajo Admin = todas.
  permisos  text[] not null default '{}',
  pin_hash  text not null,           -- SHA-256 del PIN, nunca en claro
  activo    boolean not null default true,  -- se desactiva, no se borra
  creado_el timestamptz not null default now()
);

create table if not exists pedidos (
  id               text primary key,
  numero_dia       int  not null,    -- correlativo por jornada (§7.4)
  jornada          int  not null default 1,
  estado           text not null default 'cocina'
                     check (estado in ('cocina','cobrar','pagado','anulado')),
  tipo             text not null default 'mostrador'
                     check (tipo in ('mostrador','para llevar')),
  referencia       text not null default '',
  nota_general     text not null default '',
  tomado_por_id    text references usuarios(id),
  tomado_por_nombre text not null,
  total_usd        numeric(10,2) not null,
  creado_el        timestamptz not null default now(),
  listo_el         timestamptz,
  cobrado_el       timestamptz,
  anulado_por      text,
  motivo_anulacion text
);

create table if not exists pedido_items (
  id           text primary key,
  pedido_id    text not null references pedidos(id) on delete cascade,
  plato_id     text,
  nombre_plato text not null,        -- copia: el pedido de hoy no cambia (§9)
  precio_usd   numeric(10,2) not null, -- copia
  cantidad     int not null check (cantidad > 0),
  nota         text not null default ''  -- nota por plato (§15.7)
);

create table if not exists metodos_pago (
  id      text primary key,
  clave   text not null unique,
  nombre  text not null,
  moneda  text not null default 'bs' check (moneda in ('usd','bs')),
  activo  boolean not null default true
);

create table if not exists pagos (
  id            text primary key,
  pedido_id     text not null references pedidos(id),
  metodo_id     text references metodos_pago(id),
  metodo_nombre text not null,
  monto_usd     numeric(10,2) not null,
  monto_bs      numeric(14,2),
  tasa_bcv      numeric(14,4) not null,  -- la usada en ESE cobro (§7.2)
  cobrado_por   text not null,
  creado_el     timestamptz not null default now()
);

create table if not exists cierres (
  id              text primary key,
  jornada         int not null unique,
  fecha           text not null,
  total_usd       numeric(12,2) not null,
  num_pedidos     int not null,
  ticket_promedio numeric(10,2) not null,
  desglose_metodos jsonb not null default '[]',
  cerrado_por     text not null,
  creado_el       timestamptz not null default now()
);

create table if not exists tasa_historial (
  id            text primary key,
  tasa_anterior numeric(14,4) not null,
  tasa_nueva    numeric(14,4) not null,
  cambiado_por  text not null,
  creado_el     timestamptz not null default now()
);

-- El historial de tasa es INMUTABLE (§7.9): ni UPDATE ni DELETE.
create or replace function krunch_bloquear_tasa_historial()
returns trigger language plpgsql as $$
begin
  raise exception 'tasa_historial es inmutable: solo se agregan registros';
end $$;

drop trigger if exists trg_tasa_hist_sin_update on tasa_historial;
create trigger trg_tasa_hist_sin_update
  before update or delete on tasa_historial
  for each row execute function krunch_bloquear_tasa_historial();

create table if not exists configuracion (
  clave text primary key,
  valor jsonb not null
);

-- ---------------------------------------------------------------------------
-- RLS: habilitada con políticas abiertas para la llave anon de la app del
-- puesto (un solo negocio, equipos propios). ENDURECER antes de exponer la
-- app fuera de la red del local: restringir por rol de servicio o por
-- autenticación de Supabase Auth si el despliegue lo exige.
-- ---------------------------------------------------------------------------
alter table categorias    enable row level security;
alter table platos        enable row level security;
alter table usuarios      enable row level security;
alter table pedidos       enable row level security;
alter table pedido_items  enable row level security;
alter table metodos_pago  enable row level security;
alter table pagos         enable row level security;
alter table cierres       enable row level security;
alter table tasa_historial enable row level security;
alter table configuracion enable row level security;

do $$
declare t text;
begin
  foreach t in array array['categorias','platos','usuarios','pedidos','pedido_items',
                           'metodos_pago','pagos','cierres','tasa_historial','configuracion']
  loop
    execute format('drop policy if exists krunch_acceso_total on %I', t);
    execute format('create policy krunch_acceso_total on %I for all using (true) with check (true)', t);
  end loop;
end $$;

-- Realtime para el tablero de cocina (pedido enviado → aparece en Caja).
do $$
begin
  alter publication supabase_realtime add table pedidos;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table pagos;
exception when duplicate_object then null;
end $$;
