# Auditoría viva — rama `ver-2`

El inventario completo de **84 hallazgos** quedó en el commit `361cf`. Este archivo es la
versión reducida: solo **lo que ya se corrigió** y **lo que aún falta**, para no arrastrar
una lista imposible de trabajar.

Los IDs `KW-xxx` siguen siendo los de `BACKLOG.md`. Las decisiones abiertas están en
`DECISIONES.md` (ADR-003 y ADR-005).

---

## Corregido en esta ronda

| ID | Antes | Ahora |
|---|---|---|
| I-08 | Precio enviado como string (`"45.00"`) | `calcularCotizacion()` devuelve `Number` y bloquea total 0 |
| I-11 | `taller.html` mostraba #1042, Carlos Andrade y estados de máquina fijos | Se quitaron los datos inventados; si no hay BD, dice que no se pudieron cargar las órdenes |
| S-05 | Login con `select('*')` | `select('id_cliente, nombre, rol')`: la clave no vuelve al navegador |
| S-07 | `innerHTML` con datos de BD en 3 puntos | Todo se construye con `textContent` / `createElement` |
| S-08 | Sesión eterna en `localStorage` | Caduca a las 24 h; valor corrupto se descarta |
| S-09 | `taller.html` no cargaba `app.js` | Carga el módulo, valida sesión y redirige a la portada |
| S-10 / V-08 | Imagen sin validar | Solo JPG/PNG/WebP, máximo 5 MB |
| S-11 | URL del modelo sin validar | Solo `https` de dominios `gradio.live`, `hf.space` o `huggingface.co` |
| S-15 | `console.error` con respuestas crudas | Mensajes genéricos; se quitó el log del `.glb` |
| V-01 | Cédula con `type="number"` | Texto con patrón de 7-9 dígitos |
| V-02 | Clave sin mínimo | Mínimo 6 caracteres |
| V-03 | Teléfono sin formato | Patrón `0424-1234567` |
| V-04 | Nombre sin longitud | Entre 3 y 80 caracteres |
| V-05 | Medidas solo con `min` en HTML | Validación en JS: ≥ 5 cm, máx. 500 |
| V-06 | Cantidad negativa posible | Limitada a 1-1000 en HTML y JS |
| V-07 | Prompt sin límite | Máximo 800 caracteres |
| V-14 | Tipo desconocido caía a tarifa `0.04` | Ahora avisa y no genera precio |
| Q-15 | CSS inválido `var(--bg-base): ...` | Corregido a `--bg-base: ...` |
| N-22 | `taller.html` desconectado | Conectado; datos de máquinas/stock marcados como pendientes |
| S-04 / KW-003 | Clave en texto plano en la tabla `clientes` | Login migrado a Supabase Auth (correo + clave). La app ya no envía ni guarda claves; el SQL deja de exigir la columna |
| S-08 | Sesión propia con `localStorage` y caducidad manual | La sesión la emite y valida Supabase Auth; se borra el perfil viejo al cargar |
| S-06 / KW-005 | Rol admin falsificable desde DevTools | El rol se lee de `clientes` con el token de Auth y el SQL impide que un cliente se lo cambie |
| S-01 / KW-002 | Tokens y RLS sin revisar | Políticas RLS escritas y documentadas en `docs/02-tecnico/supabase-auth-rls.sql` |
| KW-046 | Backend caído sin aviso | `supa.js` corta a los 8 s y la app muestra "no hay conexión" en vez de quedarse colgada |

También: el flujo invitado ya no pierde el formulario al iniciar sesión, el pago muestra
total, anticipo del 50% y saldo del 50%, y `replace('_',' ')` pasó a `replaceAll` (KW-023).

### Verificación hecha

Con el navegador en modo headless: deep link `?tipo=llavero` sigue dando **$3.00 USD**;
una medida de 1 cm da **$0.00 USD** con aviso; un nombre con `<img onerror>` **no crea
ningún elemento**; `taller.html` redirige a la portada sin rol admin. En esta ronda: el
invitado que confirma un pedido abre el modal **sin perder lo escrito**; con el backend
caído el login responde en ~8 s con un mensaje claro; el catálogo rápido cambia total,
anticipo y saldo ($25.00 → $12.50 / $12.50); `node --check` pasa en `app.js`, `auth.js`,
`supa.js` y `galeria.js`.

---

## Modo demostración local (2026-12-02, ADR-008)

Como el proyecto de Supabase está muerto, la entrega inmediata corre con `datos.js`
(`localStorage`) y `sesion.js` (`sessionStorage`). Verificado en headless con dos pestañas:

| Flujo | Resultado |
|---|---|
| Invitado cotiza y confirma pedido | Se crea el pedido, se abre el registro sin perder lo escrito |
| Registro después del pedido | Se vincula el pedido al cliente nuevo y aparece en "Mis Pedidos" |
| Cliente escribe en el chat | El mensaje se guarda y se ve en el panel del admin |
| Admin responde | El cliente lo ve sin recargar (evento `storage`) |
| Operador avanza producción | `Pendiente de Pago → En Cola → Imprimiendo → Control de Calidad → Listo para Entrega` |
| Despachador despacha | `Listo para Entrega → Enviado → Entregado` |
| Admin | Ve todos los pedidos, salta a cualquier estado, crea usuarios y cambia roles |
| Cliente en `taller.html` | Redirige al cotizador; la pestaña de usuarios se oculta a quien no es admin |

Límites que no se deben ocultar: los datos viven en **un solo navegador**, no hay RLS,
precio en servidor, rate limit de IA, Storage ni Realtime; y las escrituras son "el último
que guarda gana". Es una demostración, no el sistema en producción.

## Backend PostgreSQL (2026-12-02, ADR-009)

Aparte de la demo, ya existe la base definitiva: PostgreSQL + API Node/Express en
`server/`, con el esquema en `db/schema.sql` y la semilla en `db/seed.js`. Se levantó en
Docker (PostgreSQL 16, puerto 5433) y se probó con `npm run test:api`: **59 comprobaciones
en verde**, incluyendo login, aislamiento entre clientes, roles, precio en servidor,
pedido de invitado, vinculación al registrarse, transiciones de estado, borradores, chat y
cierre de sesión.

Lo que el backend **sí** corrige frente a la demo:

- El total se recalcula en el servidor (`server/pricing.js`); no se acepta el del navegador.
- Las claves se guardan con `scrypt` y las sesiones solo como hash SHA-256, revocables.
- Un cliente no ve pedidos ajenos; el operador no lista usuarios ni despacha; los estados
  no retroceden para operador y despachador.
- Los cambios de estado quedan con autor y fecha en `historial_estados`.
- Token de invitado por cabecera (no en la URL), límites de intentos por IP y cabeceras
  de seguridad (`ADR-010`).

El frontend **ya consume esta API** cuando está disponible: `config.js` pregunta
`/api/salud` y `datos-fachada.js`/`sesion-fachada.js` eligen PostgreSQL o
`localStorage` sin duplicar pantallas (ADR-011). La píldora de abajo a la derecha indica
el modo. Lo que **todavía no** está: las claves de IA no están cargadas, así que la
generación responde 503 `IA_NO_CONFIGURADA` (KW-054), y los `.GLB` no tienen
almacenamiento estable (KW-055). Los pedidos de la demo
local no se migran a PostgreSQL: son dos fuentes separadas a propósito.

---

## Lo que falta

> Nota: esta tabla es del 2026-12-01, cuando el plan era Supabase. El backend
> PostgreSQL ya existe y está conectado (ADR-009 y ADR-011); las filas que hablan de
> Supabase se conservan como historia, no como tarea vigente. Lo pendiente real está en
> `BACKLOG.md` (KW-054 en adelante).

| Motivo | IDs | Qué se necesita |
|---|---|---|
| **ADR-005: ejecución en backend** | I-01, I-03, I-09, V-09, V-10, N-02 a N-05, N-11, N-23 | Decidido: estados SRS + `Borrador`, Auth con invitado, 3D bajo demanda y costeo híbrido. El cliente y el SQL ya están; falta crear el proyecto y correrlos |
| **Backend inexistente (KW-046)** | Todos los S-01 a S-04, S-06, S-14, KW-039 | El proyecto `inhldccvcdrieqhcmypz` devuelve `NXDOMAIN`. Sin proyecto vivo no hay nada que verificar ni guardar |
| **Estados de máquina (sin decidir)** | I-02, N-06, N-07, KW-033 | ##### |
| **Backend / Supabase real** | S-01 a S-04, S-06, S-14, V-11 a V-13, N-02 a N-14, N-17 a N-19, N-24, KW-030 a KW-039 | Volcar el esquema real, aplicar RLS, Edge Functions para tokens, precio calculado en servidor, Storage y Realtime |
| **Datos reales del negocio** | N-20, N-21, I-10, I-12, S-16, Q-03, Q-04 | ##### Maps · ##### fotos/videos · ##### costeo rotulación · ##### pagos · ##### cédulas PDF · ##### destino repo · ##### fecha de entrega |
| **Cierre y presentación** | Q-01, Q-02, Q-05 a Q-14, Q-16, N-15, N-25 | README, manual, pruebas, CI, accesibilidad en móvil, evidencia y actualización de UML |

---

## Dónde están los marcadores `#####`

- `index.html` → `MAPS_QUERY` y `MAPS_CONFIGURADO` (dirección real de Google Maps).
- `galeria.js` → campo `archivo` de cada trabajo (fotos/videos reales).
- `app.js` → tarifas del motor de costeo (RF2) y registro de pagos (RF3).
- `supa.js` → URL y clave del proyecto nuevo de Supabase (el actual está muerto).
- `docs/DECISIONES.md` → estados de máquina en ADR-005.
- `docs/04-referencias/README.md` → cédulas de los integrantes en los PDFs.

Mientras el marcador siga presente, el dato **no está configurado**.

---

## Conclusión

La seguridad **local** ya no tiene los fallos obvios (XSS, sesión eterna, subida sin
validar, logs con datos crudos). Lo que queda no se arregla editando archivos: necesita
decisiones tuyas, acceso real a Supabase y datos del taller.

ADR-005 ya está cerrada. Mientras RLS no esté verificada y el backend no esté montado,
el sistema todavía **no está listo para entregar**; la portada sí es presentable.
