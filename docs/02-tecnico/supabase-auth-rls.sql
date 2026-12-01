-- =====================================================================
-- KawaProyects3D — Supabase Auth + RLS
-- ADR-005: correo + clave (Supabase Auth) y perfil en `clientes`.
--
-- CÓMO USARLO
--   1. Crear el proyecto en https://supabase.com/dashboard
--   2. Authentication → Providers → Email: activar.
--   3. SQL Editor → New query → pegar TODO este archivo → Run.
--   4. Copiar la URL y la clave pública a `supa.js`.
--
-- Es idempotente: se puede correr dos veces sin romper nada.
-- ANTES DE CORRER: revisar el nombre real de las tablas y de la columna
-- `id_cliente`. Este archivo asume `public.clientes(id_cliente)` y
-- `public.ordenes_trabajo(id_cliente)`, que es lo que usa app.js.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PERFIL DE CLIENTE ENLAZADO AL USUARIO DE AUTH
-- ---------------------------------------------------------------------
alter table public.clientes
    add column if not exists auth_id uuid references auth.users (id) on delete cascade;

alter table public.clientes
    add column if not exists email text;

-- Un usuario de Auth = un perfil. Un correo = un perfil.
create unique index if not exists clientes_auth_id_key on public.clientes (auth_id);
create unique index if not exists clientes_email_key on public.clientes (lower(email));

-- La clave ya no vive aquí: la maneja Supabase Auth con hash.
alter table public.clientes alter column clave drop not null;

-- Cuando todos los clientes viejos estén migrados o descartados, borrar la
-- columna con clave en texto plano (S-04). Descomentar solo después de revisar:
-- alter table public.clientes drop column clave;

-- ---------------------------------------------------------------------
-- 2. ROL ADMIN: SOLO LO CAMBIA EL TALLER, NO EL CLIENTE
-- ---------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1 from public.clientes
        where auth_id = auth.uid() and rol = 'admin'
    );
$$;

revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 3. PERMISOS DE TABLA
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert on public.clientes to authenticated;
grant select, insert on public.ordenes_trabajo to authenticated;
grant update on public.ordenes_trabajo to authenticated;

-- El rol `anon` no debe poder leer clientes ni órdenes.
revoke all on public.clientes from anon;
revoke all on public.ordenes_trabajo from anon;

-- ---------------------------------------------------------------------
-- 4. RLS EN `clientes`
-- ---------------------------------------------------------------------
alter table public.clientes enable row level security;

drop policy if exists "clientes_ver_propio" on public.clientes;
create policy "clientes_ver_propio"
    on public.clientes for select to authenticated
    using (auth_id = auth.uid() or public.es_admin());

drop policy if exists "clientes_crear_propio" on public.clientes;
create policy "clientes_crear_propio"
    on public.clientes for insert to authenticated
    with check (auth_id = auth.uid() and rol = 'cliente');

-- Sin política de UPDATE para el cliente: no puede cambiarse el rol a admin.
drop policy if exists "clientes_admin_actualiza" on public.clientes;
create policy "clientes_admin_actualiza"
    on public.clientes for update to authenticated
    using (public.es_admin()) with check (public.es_admin());

-- ---------------------------------------------------------------------
-- 5. RLS EN `ordenes_trabajo`
-- ---------------------------------------------------------------------
alter table public.ordenes_trabajo enable row level security;

drop policy if exists "ordenes_ver_propias" on public.ordenes_trabajo;
create policy "ordenes_ver_propias"
    on public.ordenes_trabajo for select to authenticated
    using (
        public.es_admin()
        or id_cliente = (
            select c.id_cliente from public.clientes c where c.auth_id = auth.uid()
        )
    );

drop policy if exists "ordenes_crear_propias" on public.ordenes_trabajo;
create policy "ordenes_crear_propias"
    on public.ordenes_trabajo for insert to authenticated
    with check (
        id_cliente = (
            select c.id_cliente from public.clientes c where c.auth_id = auth.uid()
        )
        and estado in ('Borrador', 'Pendiente de Pago')
        and precio_total_usd > 0
    );

-- Solo el taller cambia estados, precio o cualquier otro campo.
drop policy if exists "ordenes_admin_actualiza" on public.ordenes_trabajo;
create policy "ordenes_admin_actualiza"
    on public.ordenes_trabajo for update to authenticated
    using (public.es_admin()) with check (public.es_admin());

-- ---------------------------------------------------------------------
-- 6. COMPROBACIÓN RÁPIDA
-- ---------------------------------------------------------------------
-- Después de correr esto, entrar a la app, registrarse y revisar:
--   select id_cliente, email, rol, auth_id from public.clientes;
--   select id_orden, id_cliente, estado, precio_total_usd from public.ordenes_trabajo;
-- Y en la consola del navegador, con sesión de cliente:
--   supabase.from('ordenes_trabajo').select('*')  → solo las suyas
--
-- SIGUE PENDIENTE (no lo arregla este archivo):
--   * El precio se calcula en el navegador: un cliente puede enviar otro
--     monto. Falta recalcularlo en el servidor (Edge Function).
--   * El rol admin se comprueba aquí, pero la UI del taller sigue siendo
--     del lado del cliente.
--   * No hay rate limit para las llamadas de IA.
