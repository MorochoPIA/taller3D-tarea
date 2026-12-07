-- =====================================================================
-- KawaProyects3D — Esquema PostgreSQL (ADR-009)
-- =====================================================================
-- Pensado para Render Postgres, pero corre en cualquier PostgreSQL >= 14.
-- Es idempotente: se puede correr varias veces sin romper nada.
--
--   psql "$DATABASE_URL" -f db/schema.sql
--
-- Las claves NO se guardan en texto plano: se guarda scrypt (ver server/auth.js).
-- Los precios NO se confían del navegador: se recalculan en el servidor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. USUARIOS (clientes, operadores, despachadores y admin)
-- ---------------------------------------------------------------------
create table if not exists usuarios (
    id          serial primary key,
    nombre      text        not null check (length(trim(nombre)) > 2),
    email       text        not null,
    telefono    text        not null default '',
    cedula      text        not null default '',
    rol         text        not null default 'cliente'
                            check (rol in ('cliente', 'operador', 'despachador', 'admin')),
    clave_hash  text        not null,
    email_verificado boolean not null default false,
    google_sub  text,
    creado      timestamptz not null default now()
);

-- Un correo = un usuario, sin importar mayúsculas.
create unique index if not exists usuarios_email_key on usuarios (lower(email));

-- Migración desde la versión sin verificación de correo.
-- Las cuentas que ya existían (demo, seed, admin) quedan verificadas para no
-- dejar fuera a nadie; las nuevas nacen sin verificar y confirman por correo.
-- `add column ... default true` solo rellena las filas viejas la primera vez.
alter table usuarios add column if not exists email_verificado boolean not null default true;
alter table usuarios alter column email_verificado set default false;

alter table usuarios add column if not exists google_sub text;
create unique index if not exists usuarios_google_sub_key
    on usuarios (google_sub) where google_sub is not null;

-- ---------------------------------------------------------------------
-- 2. ÓRDENES DE TRABAJO
-- ---------------------------------------------------------------------
create table if not exists ordenes (
    id             serial primary key,
    cliente_id     integer references usuarios (id) on delete set null,
    invitado_token text,                    -- pedido sin registrar; se vincula al registrarse
    cliente_nombre text        not null default 'Invitado',
    nombre_receptor text       not null default '',
    direccion_entrega text     not null default '',
    tipo           text        not null,
    detalle        text        not null default '',
    ancho_cm       numeric(8,2),
    alto_cm        numeric(8,2),
    cantidad       integer     not null default 1 check (cantidad between 1 and 1000),
    url_modelo     text,
    total_usd      numeric(10,2) not null check (total_usd > 0 and total_usd <= 1000000),
    estado         text        not null default 'Pendiente de Pago'
                               check (estado in (
                                   'Borrador', 'Pendiente de Pago', 'En Cola',
                                   'Imprimiendo', 'Control de Calidad',
                                   'Listo para Entrega', 'Enviado', 'Entregado'
                               )),
    creado         timestamptz not null default now(),
    actualizado    timestamptz not null default now()
);

create index if not exists ordenes_cliente_idx on ordenes (cliente_id);
create index if not exists ordenes_estado_idx on ordenes (estado);
create index if not exists ordenes_invitado_idx on ordenes (invitado_token)
    where invitado_token is not null;

-- Migración: datos de entrega para despacho.
alter table ordenes add column if not exists nombre_receptor text not null default '';
alter table ordenes add column if not exists direccion_entrega text not null default '';

-- ---------------------------------------------------------------------
-- 3. HISTORIAL DE ESTADOS (quién movió el pedido y cuándo)
-- ---------------------------------------------------------------------
create table if not exists historial_estados (
    id       serial primary key,
    orden_id integer     not null references ordenes (id) on delete cascade,
    estado   text        not null,
    por      text        not null default 'Sistema',
    fecha    timestamptz not null default now()
);

create index if not exists historial_orden_idx on historial_estados (orden_id, fecha);

-- ---------------------------------------------------------------------
-- 4. MENSAJES (chat cliente <-> taller, por pedido)
-- ---------------------------------------------------------------------
create table if not exists mensajes (
    id       serial primary key,
    orden_id integer     not null references ordenes (id) on delete cascade,
    autor    text        not null,
    rol      text        not null check (rol in ('cliente', 'operador', 'despachador', 'admin')),
    texto    text        not null check (length(trim(texto)) > 0),
    fecha    timestamptz not null default now()
);

create index if not exists mensajes_orden_idx on mensajes (orden_id, fecha);

-- ---------------------------------------------------------------------
-- 5. SESIONES (se guarda el HASH del token, no el token)
-- ---------------------------------------------------------------------
-- El navegador recibe un token aleatorio; en la base solo queda su SHA-256.
-- Así, si alguien lee la tabla, no puede suplantar sesiones.
create table if not exists sesiones (
    token_hash text        primary key,
    usuario_id integer     not null references usuarios (id) on delete cascade,
    creado     timestamptz not null default now(),
    expira     timestamptz not null
);

-- Migración desde la primera versión, que guardaba el token en claro.
do $$
begin
    if exists (
        select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'sesiones' and column_name = 'token'
    ) then
        alter table sesiones rename column token to token_hash;
    end if;
end $$;

create index if not exists sesiones_usuario_idx on sesiones (usuario_id);
create index if not exists sesiones_expira_idx on sesiones (expira);

-- ---------------------------------------------------------------------
-- 5b. TOKENS DE CORREO (confirmar cuenta y recuperar clave)
-- ---------------------------------------------------------------------
-- Igual que las sesiones, solo se guarda el SHA-256 del token. El enlace
-- que recibe el usuario lleva el token original; si alguien lee la tabla,
-- no puede usarlo. Cada token sirve una sola vez.
create table if not exists tokens_correo (
    id         serial primary key,
    usuario_id integer     not null references usuarios (id) on delete cascade,
    tipo       text        not null check (tipo in ('verificar', 'recuperar')),
    token_hash text        not null unique,
    expira     timestamptz not null,
    usado      boolean     not null default false,
    creado     timestamptz not null default now()
);

create index if not exists tokens_correo_usuario_idx
    on tokens_correo (usuario_id, tipo, expira);
create index if not exists tokens_correo_expira_idx on tokens_correo (expira);

-- ---------------------------------------------------------------------
-- 6. CATÁLOGO DE PRODUCTOS (pedidos rápidos con precio fijo)
-- ---------------------------------------------------------------------
-- Cada producto tiene un precio fijo y extras opcionales que suman.
-- `imagen` guarda un data URL (máx. ~900 KB) o una URL https.
create table if not exists catalogo (
    id          serial primary key,
    nombre      text        not null check (length(trim(nombre)) > 1),
    tipo        text        not null check (tipo in (
                    'letrero_neon', 'letrero_pvc', 'letrero_3d', 'llavero',
                    'reconocimiento_3d', 'reconocimiento_2d', 'figura'
                )),
    tamano      text        not null default '',
    descripcion text        not null default '',
    precio_usd  numeric(10,2) not null check (precio_usd > 0 and precio_usd <= 100000),
    imagen      text        not null default '',
    extras      jsonb       not null default '[]'::jsonb,
    activo      boolean     not null default true,
    creado      timestamptz not null default now(),
    actualizado timestamptz not null default now()
);

create index if not exists catalogo_activo_idx on catalogo (activo, id);
