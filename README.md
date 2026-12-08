# KawaProyects3D

Cotizador y panel de taller para un estudio boutique de manufactura digital e impresión
3D en Barinas. HTML5 + CSS3 + JavaScript Vanilla con módulos ES6 (sin React, Angular ni
Vue), más una API Node/Express con PostgreSQL para producción.

**Tú lo imaginas, nosotros lo creamos.**

## Dos formas de ejecutarlo

### 1. Demo sin backend (la de la presentación)

```bash
python3 -m http.server 8765
# abrir http://127.0.0.1:8765/cotizar.html
```

Todo se guarda en `localStorage` de ese navegador. Es la demo que funciona sin internet.
Cuentas (`@kawa.local`):

| Correo | Clave | Rol |
|---|---|---|
| `admin@kawa.local` | `admin123` | admin |
| `operador@kawa.local` | `operador123` | operador |
| `despachador@kawa.local` | `despacho123` | despachador |
| `cliente@kawa.local` | `cliente123` | cliente |

Cada pestaña mantiene su propia sesión, así que se puede abrir el cliente y el admin a la
vez en el mismo navegador.

### 2. Con PostgreSQL y la API

Requiere Node 22+, Docker y PostgreSQL 16 (o una base en Render).

```bash
docker run -d --name kawa-pg \
  -e POSTGRES_USER=kawa -e POSTGRES_PASSWORD=kawa -e POSTGRES_DB=kawa \
  -p 5433:5432 postgres:16-alpine

cp .env.example .env      # .env no se sube al repositorio
npm install
npm run db:schema
npm run db:seed
npm start                 # http://127.0.0.1:3000
```

La API sirve también el frontend: abrir `http://127.0.0.1:3000/cotizar.html`. La píldora
de abajo a la derecha debe decir **● PostgreSQL**.

## Cómo elige el frontend entre API y demo

Al arrancar se pregunta `GET /api/salud` (tope 4 s). Si responde `postgresql`, se usa la
API; si no, se cae a `localStorage`. Se puede forzar por URL:

- `?datos=local` → demo, aunque la API esté arriba.
- `?datos=api` → exige la API; si no responde, muestra el error.
- `?api=https://mi-servicio.onrender.com` → apunta a otro despliegue.

Los datos de un modo **no** se migran al otro. Detalle en
`docs/02-tecnico/POSTGRES-RENDER.md` y ADR-011 en `docs/DECISIONES.md`.

## Panel del cliente

Al entrar, un cliente aterriza en `cliente.html` (los roles de taller siguen yendo a
`taller.html`). El panel muestra:

- Resumen con pedidos, en proceso, listos o enviados y entregados.
- Cada pedido entra como una tarjeta plegada con lo esencial (número, estado, tipo y
  total). Al tocarla se abre la línea de tiempo, el historial, los datos de pago, el chat
  y el atajo a WhatsApp; se vuelve a tocar para cerrarla y ahorrar espacio.
- Filtros por etapa y refresco automático cada 20 s (se pausa si hay foco en un chat).
- Chat por pedido con el operador, más un atajo a WhatsApp del taller.
- Accesos directos para agendar un pedido nuevo o abrir el cotizador.
- En teléfonos, el resumen y los filtros se desplazan en horizontal y las tarjetas de
  contacto quedan en dos columnas para no alargar tanto la página.

No necesita endpoints nuevos: usa `GET /api/ordenes`, `GET /api/ordenes/:id` y
`POST /api/ordenes/:id/mensajes`. En modo demo funciona igual contra `localStorage`.
Detalle en ADR-020.

## Entrega y panel del despachador

Al **confirmar** un pedido, el cotizador exige **nombre de quien recibe** y
**dirección de entrega**. Es el único estado inicial que acepta la API; también rechaza
con 400 el confirmar sin ellos, para que no entren pedidos sin datos de despacho. Se guardan en la
orden y el panel del despachador los muestra en cada pedido junto al teléfono y la cédula
del cliente, más "Pasó a despacho" (fecha en que el pedido entró a `Listo para Entrega`).

El despachador **solo consulta**: no tiene botón para editar receptor ni dirección. Si
hay un error se corrige por el chat del pedido o por WhatsApp. El admin tampoco cambia
roles desde el panel; la columna `Rol` es texto. En **Usuarios** el admin ve además si el
correo está confirmado (solo lectura): eso lo confirma el propio cliente desde el enlace
del correo, o llega confirmado si entra con Google. Detalle en ADR-021.

## Correo y acceso con Google

El registro pide confirmar el correo antes de abrir sesión, y "olvidé mi contraseña"
funciona con un enlace de un solo uso. Sin proveedor configurado se usa el **modo
consola**: el enlace se imprime en el log del servidor y sirve igual para probar.

### Opción rápida: modo consola (desarrollo)

```bash
# En .env
APP_URL=http://127.0.0.1:3000
CORREO_MODO=consola
```

Al registrarte, el enlace de confirmación aparece en la salida de `npm start` (o en
`/tmp/opencode/kawa-api.log` si lo redirigiste). Ábrelo para confirmar la cuenta.

### Gmail por SMTP

1. Activa la verificación en dos pasos en la cuenta de Gmail.
2. Crea una **contraseña de aplicación** (no uses la clave normal).
3. Completa `.env`:

```env
CORREO_MODO=smtp
CORREO_REMITENTE=KawaProyects3D <tu-correo@gmail.com>
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SEGURO=0
SMTP_USER=tu-correo@gmail.com
SMTP_PASS=la-contraseña-de-aplicación
APP_URL=https://tu-dominio
```

### Resend (alternativa)

```env
CORREO_MODO=resend
CORREO_REMITENTE=KawaProyects3D <no-reply@tu-dominio>
RESEND_API_KEY=re_...
APP_URL=https://tu-dominio
```

### Google

1. En Google Cloud, crea un Client ID de tipo **Aplicación web**.
2. Autoriza los orígenes: `http://127.0.0.1:3000` y el dominio real.
3. Carga `GOOGLE_CLIENT_ID` en `.env` y reinicia. El botón aparece solo en `login.html`.
   La cuenta de Google entra ya verificada y pide teléfono y cédula antes de seguir.

Si falta `GOOGLE_CLIENT_ID`, el botón no se muestra y `POST /api/auth/google` responde
503 `GOOGLE_NO_CONFIGURADO`; el resto del acceso sigue funcionando.

## Pruebas

```bash
npm run test:api                                   # contra localhost:3000
BASE=http://127.0.0.1:3100 bash server/test-api.sh # contra otro puerto
```

La prueba de humo cubre salud, cotización, login, roles, aislamiento entre clientes,
pedido de invitado, vinculación al registrarse, transiciones de estado, rechazo del
borrador retirado, chat, cierre de sesión, confirmación de correo, recuperación de clave,
acceso con Google sin configurar y los contratos de IA (estado, prompt, 2D sin clave, 3D
sin sesión): **91 comprobaciones**. El frontend también se probó en navegador real en los dos modos
(cliente y admin en pestañas separadas, chat y avance de estado).

## Estructura

```
index.html / cotizar.html / taller.html   portada, cotizador y panel por roles
cliente.html                              panel del cliente: pedidos, historial y chat
login.html / verificar.html / restablecer.html  acceso, confirmación y nueva clave
app.js / panel.js / cliente.js            pantallas
config.js / api.js                        detección de modo y cliente HTTP
datos-fachada.js / sesion-fachada.js      fachadas API o localStorage
datos.js / sesion.js                      demo en localStorage
ai-3d.js                                  puente del navegador a la IA del servidor
server/                                   API Express + sesiones + precios + proxy de IA
server/correo.js, server/google.js        correo (SMTP/Resend/consola) y validación de Google
db/                                       esquema PostgreSQL y semilla
docs/                                     contexto oficial: producto, técnico, calidad, ADR
```

`docs/README.md` es la entrada a la documentación. `docs/BACKLOG.md` tiene lo que falta y
`docs/DECISIONES.md` el porqué de cada decisión.

## Pendiente conocido

- Las claves de IA aún no están cargadas en `.env` ni en Render: la generación responde
  503 `IA_NO_CONFIGURADA` hasta que se pongan (KW-054). El flujo y los topes ya están.
- Los `.GLB` no tienen almacenamiento estable: el disco de Render es efímero (KW-055).
- Render Free Postgres expira a los 30 días y no tiene backups (KW-057).
- El correo real y Google están sin credenciales: en local se usa el modo consola y el
  botón de Google no aparece (KW-069 y KW-070).
- Faltan datos reales del negocio: redes, dirección, horario, correo de contacto, fotos,
  videos, tarifas definitivas, pagos, cédulas y fecha de entrega. Están marcados con
  `####` o `#####` (KW-064 y KW-071).

Trabajo local en la rama `ver-2`, sin `push` (ADR-003).
