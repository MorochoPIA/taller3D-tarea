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

## Pruebas

```bash
npm run test:api                                   # contra localhost:3000
BASE=http://127.0.0.1:3100 bash server/test-api.sh # contra otro puerto
```

La prueba de humo cubre salud, cotización, login, roles, aislamiento entre clientes,
pedido de invitado, vinculación al registrarse, transiciones de estado, borradores, chat,
cierre de sesión y los contratos de IA (estado, prompt, 2D sin clave, 3D sin sesión):
**65 comprobaciones**. El frontend también se probó en navegador real en los dos modos
(cliente y admin en pestañas separadas, chat y avance de estado).

## Estructura

```
index.html / cotizar.html / taller.html   portada, cotizador y panel por roles
app.js / panel.js                         pantallas
config.js / api.js                        detección de modo y cliente HTTP
datos-fachada.js / sesion-fachada.js      fachadas API o localStorage
datos.js / sesion.js                      demo en localStorage
ai-3d.js                                  puente del navegador a la IA del servidor
server/                                   API Express + sesiones + precios + proxy de IA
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
- Faltan datos reales del negocio: dirección de Maps, fotos/videos, tarifas definitivas,
  pagos, cédulas y fecha de entrega. Están marcados con `#####`.

Trabajo local en la rama `ver-2`, sin `push` (ADR-003).
