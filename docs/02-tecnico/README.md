# 02 — Técnico

Cómo está armado el sistema hoy y cómo debe quedar.

## Restricción oficial de la materia (RNF1)

Los PDFs **prohíben explícitamente React, Angular y Vue**. La capa frontend debe ser
HTML5 semántico + CSS3 (glassmorphism/neumorphism) + JavaScript Vanilla ES6+, organizado
en módulos ES6 nativos que separen UI, conexión con APIs y estado global (RNF6).

El stack actual cumple lo esencial, pero `app.js` aún no separa esas tres capas.

## Stack actual

- HTML + CSS + JS vanilla, sin build ni dependencias locales.
- Módulos ESM cargados desde CDN: `@supabase/supabase-js@2`, `@gradio/client`,
  `model-viewer/3.4.0`.
- Backend: Supabase (Postgres + PostgREST). **El proyecto actual está muerto** (ADR-007):
  hay que crear uno nuevo y pegar URL/clave en `supa.js`.

- IA: OpenRouter (Gemini 2.5 Flash / Flash Image) y HuggingFace Space `tencent/Hunyuan3D-2.1`.
- Despliegue: GitHub Pages (`https://kp3d23.github.io/kawaproyect3d/`).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `index.html` | **Portada comercial**: hero, línea de tiempo, catálogo, portafolio, Maps y CTA |
| `cotizar.html` | Cotizador, estudio IA, pedidos, modal de login (antes era `index.html`) |
| `app.js` | Estado global, cotizador, progreso, pedidos y arranque de la sesión |
| `auth.js` | Supabase Auth: registro, login, perfil en `clientes` y cierre de sesión |
| `ai-3d.js` | Prompt, imagen 2D, imagen→imagen, modelo 3D, lectura de tokens |
| `galeria.js` | Configuración y render del portafolio (archivos en `assets/trabajos/`) |
| `supa.js` | Cliente Supabase (URL + publishable key) y corte de 8 s si el backend no responde |
| `taller.html` | Dashboard admin — carga `app.js`, valida la sesión y muestra órdenes reales o un aviso de error; máquinas e inventario siguen pendientes (KW-033/KW-034) |
| `docs/02-tecnico/supabase-auth-rls.sql` | Políticas RLS de `clientes` y `ordenes_trabajo` listas para pegar |
| `docs/02-tecnico/SUPABASE-SETUP.md` | Montaje del proyecto nuevo y migración del login |

La portada usa CSS variables con dos temas (`dark` = paleta del proyecto, `light` =
paleta del cartel infográfico) y guarda la preferencia en `localStorage.kawa_theme`.
El enlace `cotizar.html?tipo=<producto>` deja el select del cotizador preseleccionado.

## Qué debe quedar documentado aquí

- [ ] Esquema real de tablas de Supabase con tipos, PK, FK e índices.
- [ ] Dónde viven los tokens de IA y por qué el cliente puede leerlos.
- [ ] Contratos de cada función exportada de `ai-3d.js` (entrada, salida, errores).
- [ ] Límites: tamaños de imagen, timeouts, cuotas de API.
- [ ] Estrategia de despliegue y versionado de la rama `ver-2`.

## Esquema propuesto en los PDFs (no verificado en la BD real)

Tablas del diagrama ER (Módulo II, pág. 13): `clientes`, `ordenes_trabajo`,
`impresoras_3d`, `inventario_materiales`, `gastos_produccion`, `pagos_recibidos`,
`despachos`. La propuesta del Módulo I menciona además `usuarios`, `bobinas_filamento`,
`consumos_produccion` y `mantenimientos_maquina`. El detalle de columnas y enums está en
`../04-referencias/RESUMEN-PDFS.md`.

**No dar por bueno hasta compararlo con el esquema real de Supabase.** Hoy el código
solo toca `clientes`, `ordenes_trabajo` y `configuracion_api`.

## Deuda técnica conocida

- `taller.html` sin script y con IDs distintos a los que espera `app.js`.
- Sin uso de Supabase Storage: el modelo 3D queda como URL externa de HuggingFace (RNF2).
- Sin Supabase Realtime, aunque RNF3 exige < 500 ms en cambios de estado.
- Sin entorno local reproducible: todo depende de CDNs y de la red.
- Cotizador, precios y textos de IA mezclados dentro de `app.js` (RNF6).
- `.gitignore` inexistente en `main` (ya corregido en `ver-2`).
