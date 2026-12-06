# PostgreSQL + Render — cómo levantar y desplegar

Estado: **backend probado y frontend conectado** (ADR-011). El frontend detecta la API
por `GET /api/salud`; si responde, usa PostgreSQL, y si no, cae a `localStorage` para que
la demo de la presentación no se rompa.

## Qué hay

```
server/
  index.js     API Express + sirve el frontend estático
  db.js        pool de PostgreSQL
  auth.js      scrypt, sesiones y permisos
  correo.js    envío de correo (consola, SMTP o Resend)
  correo-plantillas.js  texto y HTML de los correos
  google.js    validación del ID token de Google (RS256 + JWKS)
  tokens-correo.js  tokens de un solo uso (confirmar / recuperar)
  pricing.js   precios: la fuente de verdad (no la del navegador)
  test-api.sh  prueba de humo con curl
db/
  schema.sql   tablas e índices (idempotente)
  seed.js      cuentas demo y 3 pedidos de ejemplo
.env.example   variables necesarias
render.yaml    blueprint de Render (servicio + Postgres free)
```

Tablas: `usuarios`, `ordenes`, `historial_estados`, `mensajes`, `sesiones` y
`tokens_correo`. `usuarios` tiene `email_verificado` y `google_sub`; los tokens de
correo se guardan solo como SHA-256.

## 1. PostgreSQL local (Docker)

No hace falta instalar nada; el equipo ya tiene Docker. El PostgreSQL del sistema
(`/var/run/postgresql:5432`) no se toca porque no tiene rol para el usuario `buuu`.

```bash
docker run -d --name kawa-pg \
  -e POSTGRES_USER=kawa -e POSTGRES_PASSWORD=kawa -e POSTGRES_DB=kawa \
  -p 5433:5432 postgres:16-alpine
```

Si el contenedor ya existe: `docker start kawa-pg`.

## 2. Variables y esquema

```bash
cp .env.example .env      # .env está en .gitignore
npm install
npm run db:schema         # aplica db/schema.sql
npm run db:seed           # cuentas demo + pedidos de ejemplo
npm start                 # http://127.0.0.1:3000
```

`AUTO_MIGRAR` viene activo: al arrancar, el servidor vuelve a pasar `schema.sql` (no
borra datos). Para apagarlo: `AUTO_MIGRAR=0`.

Cuentas de la semilla (mismas de la demo):

| Correo | Clave | Rol |
|---|---|---|
| `admin@kawa.local` | `admin123` | admin |
| `operador@kawa.local` | `operador123` | operador |
| `despachador@kawa.local` | `despacho123` | despachador |
| `cliente@kawa.local` | `cliente123` | cliente |

## 3. Probar la API

```bash
npm run test:api                                   # contra localhost:3000
BASE=http://127.0.0.1:3100 bash server/test-api.sh # contra otro puerto
```

La prueba cubre: salud, cabeceras, cotización, rechazo de medidas inválidas y de totales
exagerados, login bueno y malo, usuario inexistente, clave corta, pedido de invitado,
permisos para verlo, id inválido, token por URL rechazado, chat del invitado, vinculación
al registrarse, aislamiento entre clientes, roles (el operador no lista usuarios ni crea
usuarios), transiciones de estado (sin retrocesos, despachador no envía si no está listo),
chat del operador, borrador con sesión, borrador de invitado rechazado, resumen, estáticos
privados, cierre de sesión y token revocado. También cubre el flujo de cuenta: registro
sin abrir sesión, bloqueo por correo sin confirmar, reenvío, recuperación, tokens
inválidos, Google sin configurar y completar perfil.
**87 comprobaciones, todas en verde** el 2026-12-06 contra PostgreSQL 16 en Docker.

## 4. Endpoints

Todas las respuestas son JSON. La sesión va en `Authorization: Bearer <token>`.

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| GET | `/api/salud` | público | estado del servicio y la base |
| GET | `/api/tarifas` | público | tipos y estados válidos |
| POST | `/api/cotizar` | público | precio autoritativo (`tipo`, `cantidad`, `ancho`, `alto`) |
| GET | `/api/auth/config` | público | modo de correo y si Google está configurado (sin secretos) |
| POST | `/api/auth/registro` | público | crea cliente **sin sesión** y envía confirmación |
| POST | `/api/auth/login` | público | correo + clave → token; 403 `CORREO_SIN_VERIFICAR` si falta confirmar |
| POST | `/api/auth/verificar` | público | consume el token de correo, verifica y abre sesión |
| POST | `/api/auth/reenviar-verificacion` | público | reenvía el enlace; siempre responde 200 |
| POST | `/api/auth/recuperar` | público | envía enlace de clave nueva; siempre responde 200 |
| POST | `/api/auth/restablecer` | público | cambia la clave y cierra las sesiones de la cuenta |
| POST | `/api/auth/google` | público | valida el `credential` de Google y entra o crea la cuenta |
| POST | `/api/auth/salir` | sesión | borra la sesión |
| GET | `/api/yo` | sesión | perfil actual |
| PATCH | `/api/yo/perfil` | sesión | completa nombre, teléfono y cédula (cuentas de Google) |
| GET | `/api/usuarios` | admin | lista usuarios |
| POST | `/api/usuarios` | admin | crea usuario con rol (nace verificado) |
| PATCH | `/api/usuarios/:id/rol` | admin | cambia rol (nunca deja el sistema sin admin) |
| GET | `/api/ordenes` | sesión | cliente: las suyas; taller: todas |
| GET | `/api/ordenes/:id` | dueño o taller | detalle con historial y chat |
| POST | `/api/ordenes` | público (invitado) o cliente | crea pedido; el servidor calcula el total; `Borrador` solo con sesión |
| PATCH | `/api/ordenes/:id/estado` | según rol | mueve el pedido (permisos por rol) |
| POST | `/api/ordenes/vincular` | cliente | adopta pedidos de invitado |
| GET | `/api/ordenes/:id/mensajes` | dueño o taller | chat del pedido |
| POST | `/api/ordenes/:id/mensajes` | dueño o taller | escribe en el chat |
| GET | `/api/resumen` | taller | conteo por estado |

Notas de seguridad ya aplicadas:

- La clave nunca se guarda ni se devuelve; `scrypt` con sal por usuario.
- En `sesiones` se guarda solo el **SHA-256** del token. Quien lea la tabla no puede
  suplantar a nadie. Cerrar sesión borra la fila.
- El total se recalcula en el servidor. Si mandan `total` en el cuerpo, se ignora.
- Límite por IP real (`trust proxy` en Render): login 15/min, registro 10/min, cotizar
  60/min, crear pedido 10/min, mensajes 20/min. Es en memoria: una sola instancia.
- Un cliente no puede leer ni escribir pedidos de otro; el invitado necesita su token, y
  ese token va por la cabecera `X-Invitado-Token`, no por la URL. Al vincular el pedido
  el token queda anulado.
- El operador no puede enviar pedidos ni tocar usuarios; el despachador no produce.
- Los estados solo avanzan para operador y despachador: `Enviado` exige
  `Listo para Entrega` y `Entregado` exige `Enviado`. El admin corrige cualquier cosa.
- Ids, cantidades (1 a 1000), medidas (5 a 500 cm), URL del modelo (solo `http(s)`),
  correo (máx. 160) y clave (8 a 200) se validan en el servidor.
- Los tokens de correo se guardan como SHA-256, vencen (24 h confirmar, 1 h recuperar),
  sirven una sola vez y se consumen en una transacción. Al restablecer la clave se
  borran todas las sesiones de esa cuenta.
- Recuperar y reenviar responden siempre 200, exista o no el correo, para no enumerar
  cuentas. Login valida la clave antes de avisar `CORREO_SIN_VERIFICAR`.
- Google se valida en el servidor: firma RS256 contra el JWKS, `aud`, `iss`, `exp` y
  `email_verified`. El correo sale del token, nunca de un campo del formulario.
- Cabeceras `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y
  `Cache-Control: no-store` en `/api`. Los directorios `server/`, `db/`, `docs/` y
  `node_modules/` no se publican.
- Pendiente: CSP (hay scripts inline y CDNs) y rate limit distribuido (KW-058, KW-072).

## 5. Desplegar en Render

1. Subir el repo a GitHub (cuando el dueño lo autorice; ADR-003 prohíbe `push` por ahora).
2. En Render: **New → Blueprint**, elegir el repo. `render.yaml` crea:
   - `kawaproyect3d` (Web Service, Node 22, plan free)
   - `kawa-postgres` (PostgreSQL 16, plan free)
3. En el panel del servicio, completar a mano:
   - `GEMINI_API_KEY`
   - `HF_TOKEN`
   - `APP_URL` con el dominio real (para los enlaces del correo)
   - Correo: `CORREO_MODO` (`smtp` o `resend`), `CORREO_REMITENTE` y las credenciales
     (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` o `RESEND_API_KEY`). Ver KW-069.
   - `GOOGLE_CLIENT_ID` con el Client ID de Google Cloud y los orígenes autorizados
     (`https://<servicio>.onrender.com`). Ver KW-070.
4. `DATABASE_URL` la conecta el blueprint. El esquema se aplica solo al arrancar.
5. Para cargar las cuentas demo en la nube, correr una vez desde local:
   ```bash
   DATABASE_URL="<External Database URL>" node db/seed.js
   ```
6. Verificar `https://<servicio>.onrender.com/api/salud`.

### Límites del plan gratuito (verificados en la documentación de Render)

- **Postgres Free expira a los 30 días**; quedan 14 días de gracia para exportar. No hay
  backups automáticos. Para producción hay que pagar o mover la base a otro proveedor
  (Neon, Supabase, Railway, un VPS con Docker).
- **Web Service Free se duerme a los 15 minutos** sin tráfico y tarda cerca de 1 minuto
  en despertar. La primera visita después de un rato puede fallar por timeout.
- 750 horas de servicio al mes; alcanza para un solo servicio encendido.
- El disco es efímero: nada de guardar archivos ahí. Los `.GLB` generados necesitan
  almacenamiento externo (pendiente, KW-055).

## 6. Cómo consume el frontend la API (ADR-011)

No hay dos frontends: hay uno solo con dos fuentes intercambiables.

| Archivo | Qué hace |
|---|---|
| `config.js` | Pregunta `/api/salud` (tope 4 s), elige `api` o `local`, permite forzar por URL y pinta la píldora de modo |
| `api.js` | Cliente `fetch` de la API; guarda el token de sesión en `sessionStorage` y el de invitado en `localStorage` |
| `datos-fachada.js` | Misma interfaz que `datos.js`, pero asíncrona: API o local |
| `sesion-fachada.js` | Misma interfaz que `sesion.js`, pero asíncrona: API o local |
| `app.js` / `panel.js` | Consumen las fachadas; ya no importan `datos.js` ni `sesion.js` directamente |

Cómo alternar sin tocar código:

- `cotizar.html` → automático (API si está arriba).
- `cotizar.html?datos=local` → demo en `localStorage`, aunque la API esté arriba.
- `cotizar.html?datos=api` → exige la API; si no responde, las pantallas muestran el
  error en vez de caer a local.
- `cotizar.html?api=https://mi-servicio.onrender.com` → apunta a otro origen.
- La píldora de abajo a la derecha y `document.documentElement.dataset.modoDatos` dicen
  cuál está activo.

Lo que **no** hace: migrar pedidos entre fuentes. Un pedido creado en `localStorage` no
aparece en PostgreSQL ni al revés. Cambiar de modo recarga la página y cada fuente
conserva lo suyo.

Orden recomendado para una instalación nueva:

1. Levantar PostgreSQL y correr `npm run db:schema` + `npm run db:seed`.
2. `npm start` y abrir `http://127.0.0.1:3000/cotizar.html` (la API sirve el frontend).
3. Verificar la píldora "● PostgreSQL".
4. Probar con dos pestañas, igual que la demo, y después `npm run test:api`.

## 7. Operación

- **Respaldo:** `pg_dump "$DATABASE_URL" -Fc -f kawa-$(date +%F).dump`.
  En Render Free no hay backups automáticos; hacerlo a mano antes de cada entrega.
- **Restaurar:** `pg_restore -d "$DATABASE_URL" --clean --if-exists kawa-2026-12-02.dump`.
- **Reiniciar datos de demo:** `npm run db:seed` no duplica usuarios ni pedidos; para
  empezar de cero, borrar las tablas y volver a correr esquema + semilla.
- **Ver sesiones activas:** `select count(*) from sesiones where expira > now();`
- **Limpiar sesiones vencidas:** `delete from sesiones where expira <= now();`
- **Limpiar tokens de correo vencidos o usados:**
  `delete from tokens_correo where usado or expira <= now();`
- **Correo en desarrollo:** con `CORREO_MODO=consola` el enlace de confirmación o
  recuperación sale en el log del servicio (`/tmp/opencode/kawa-api.log` si se redirige).
