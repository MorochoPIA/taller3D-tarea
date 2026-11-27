# 02 — Técnico

Cómo está armado el sistema hoy y cómo debe quedar.

## Stack actual

- HTML + CSS + JS vanilla, sin build ni dependencias locales.
- Módulos ESM cargados desde CDN: `@supabase/supabase-js@2`, `@gradio/client`,
  `model-viewer/3.4.0`.
- Backend: Supabase (Postgres + PostgREST).
- IA: OpenRouter (Gemini 2.5 Flash / Flash Image) y HuggingFace Space `tencent/Hunyuan3D-2.1`.
- Despliegue: GitHub Pages (`https://kp3d23.github.io/kawaproyect3d/`).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `index.html` | Portal comercial: cotizador, estudio IA, pedidos, modal de login |
| `app.js` | Estado global, cotizador, progreso, auth, CRUD de órdenes |
| `ai-3d.js` | Prompt, imagen 2D, imagen→imagen, modelo 3D, lectura de tokens |
| `supa.js` | Cliente Supabase (URL + publishable key) |
| `taller.html` | Dashboard admin — **hoy no carga ningún script** |

## Qué debe quedar documentado aquí

- [ ] Esquema real de tablas de Supabase con tipos, PK, FK e índices.
- [ ] Dónde viven los tokens de IA y por qué el cliente puede leerlos.
- [ ] Contratos de cada función exportada de `ai-3d.js` (entrada, salida, errores).
- [ ] Límites: tamaños de imagen, timeouts, cuotas de API.
- [ ] Estrategia de despliegue y versionado de la rama `ver-2`.

## Deuda técnica conocida

- `taller.html` sin script y con IDs distintos a los que espera `app.js`.
- `.gitignore` inexistente (riesgo de subir `.env` o `node_modules`).
- Sin entorno local reproducible: todo depende de CDNs y de la red.
- Cotizador, precios y textos de IA mezclados dentro de `app.js`.
