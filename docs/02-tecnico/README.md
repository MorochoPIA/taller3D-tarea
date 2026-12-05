# 02 — Técnico

Cómo está armado el sistema hoy y cómo debe quedar.

## Restricción oficial de la materia (RNF1)

Los PDFs **prohíben explícitamente React, Angular y Vue**. La capa frontend debe ser
HTML5 semántico + CSS3 (glassmorphism/neumorphism) + JavaScript Vanilla ES6+, organizado
en módulos ES6 nativos que separen UI, conexión con APIs y estado global (RNF6).

El stack actual cumple lo esencial, pero `app.js` aún no separa esas tres capas.

## Stack actual

- HTML + CSS + JS vanilla, sin build ni dependencias locales.
- Módulos ESM cargados desde CDN: `@gradio/client`, `model-viewer/3.4.0`.
- **Backend nuevo: Node + Express + PostgreSQL** (`server/`, `db/`), servido junto al
  frontend. **El frontend ya lo consume** si está disponible; si no, cae a la demo de
  `localStorage` (ADR-011). Ver `POSTGRES-RENDER.md`.
- Supabase quedó descartado (ADR-007): su proyecto está muerto y no se va a recrear.
- IA: **Gemini directo y Hunyuan3D detrás del backend** (ADR-016). El navegador
  (`ai-3d.js`) pide a `/api/ia/...`; `server/ia.js` guarda las claves (`GEMINI_API_KEY`,
  `HF_TOKEN`) y aplica topes por IP y por día. La imagen 2D es pública para invitados; el
  modelo 3D exige sesión. Ver `IA-GEMINI.md`.
- Despliegue previsto: Render (`render.yaml`), no GitHub Pages para la parte con API.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `index.html` | **Portada comercial**: hero, línea de tiempo, catálogo, portafolio, Maps y CTA |
| `cotizar.html` | Cotizador, estudio IA, pedidos, modal de login (antes era `index.html`) |
| `app.js` | Estado global, cotizador, progreso, pedidos y arranque de la sesión |
| `auth.js` | Supabase Auth (legado): registro, login, perfil en `clientes` y cierre de sesión |
| `datos.js` | Capa de datos de la demo en `localStorage` (usuarios, pedidos, chat) |
| `sesion.js` | Login/registro local con la misma interfaz que `auth.js` |
| `config.js` | Detección del modo de datos (API o local), `?datos=` / `?api=` y píldora de estado |
| `api.js` | Cliente HTTP de la API, tokens de sesión e invitado y perfil normalizado |
| `datos-fachada.js` | Fachada asíncrona: API si responde, `localStorage` si no |
| `sesion-fachada.js` | Fachada de sesión: API o local con la misma interfaz |
| `panel.js` | Panel del taller por roles: pedidos, usuarios, estados y chat |
| `ai-3d.js` | Puente a la IA: prompt, imagen 2D, imagen→imagen y modelo 3D vía `/api/ia` |
| `galeria.js` | Configuración y render del portafolio (archivos en `assets/trabajos/`) |
| `supa.js` | Cliente Supabase (legado) y corte de 8 s si el backend no responde |
| `taller.html` | Dashboard por roles; carga `panel.js` |
| `server/` | API Express, sesiones, precios, proxy de IA y conexión a PostgreSQL |
| `db/schema.sql` | Esquema PostgreSQL idempotente |
| `db/seed.js` | Cuentas demo y pedidos de ejemplo |
| `render.yaml` | Blueprint de Render: servicio web + Postgres free |
| `docs/02-tecnico/POSTGRES-RENDER.md` | Cómo levantar, probar y desplegar la base |
| `docs/02-tecnico/IA-GEMINI.md` | Cuotas, precios y claves de Gemini y Hugging Face |
| `docs/02-tecnico/supabase-auth-rls.sql` | RLS de referencia (legado, no usar) |
| `docs/02-tecnico/SUPABASE-SETUP.md` | Montaje de Supabase (legado, no usar) |

La portada usa CSS variables con dos temas (`dark` = paleta del proyecto, `light` =
paleta del cartel infográfico) y guarda la preferencia en `localStorage.kawa_theme`.
El enlace `cotizar.html?tipo=<producto>` deja el select del cotizador preseleccionado.

## Qué debe quedar documentado aquí

- [x] Esquema de la base definitiva (`db/schema.sql`) con PK, FK e índices.
- [x] Dónde viven los tokens de IA: variables de entorno del servidor (`IA-GEMINI.md`).
- [ ] Contratos de cada función exportada de `ai-3d.js` (entrada, salida, errores).
- [x] Límites: timeouts, cuotas de API y precios (`IA-GEMINI.md`).
- [x] Estrategia de despliegue (`POSTGRES-RENDER.md`, `render.yaml`).
- [ ] Contratos de la API (`POSTGRES-RENDER.md` los resume; falta OpenAPI si se publica).

## Esquema propuesto en los PDFs (no verificado en la BD real)

Tablas del diagrama ER (Módulo II, pág. 13): `clientes`, `ordenes_trabajo`,
`impresoras_3d`, `inventario_materiales`, `gastos_produccion`, `pagos_recibidos`,
`despachos`. La propuesta del Módulo I menciona además `usuarios`, `bobinas_filamento`,
`consumos_produccion` y `mantenimientos_maquina`. El detalle de columnas y enums está en
`../04-referencias/RESUMEN-PDFS.md`.

**No dar por bueno hasta compararlo con el esquema real de Supabase.** Hoy el código
solo toca `clientes`, `ordenes_trabajo` y `configuracion_api`.

## Deuda técnica conocida

- El modo demo (`localStorage`) y la API conviven por diseño (ADR-011); no migran datos
  entre sí. Para producción hay que decidir cuándo se apaga la demo.
- Sin almacenamiento externo: el modelo 3D queda como URL externa de HuggingFace y el
  disco de Render es efímero (KW-055).
- Sin Realtime: los cambios de estado se ven al refrescar o por sondeo, no en < 500 ms.
- Las claves de IA ya no están en el navegador: viven en el servidor y la generación pasa
  por `/api/ia/...` (ADR-016). Falta cargarlas en `.env`/Render para probar una generación
  real; sin ellas la API responde 503 `IA_NO_CONFIGURADA` (KW-054).
- Cotizador, precios y textos de IA mezclados dentro de `app.js` (RNF6); el precio ya
  está duplicado a propósito en `server/pricing.js` y hay que mantener ambos.
- `.gitignore` inexistente en `main` (ya corregido en `ver-2`).
