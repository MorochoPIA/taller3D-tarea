# BACKLOG — ver-2

Formato pensado para migrar 1:1 a GitHub Issues cuando definamos el repo.
Estados: `abierto`, `en_progreso`, `hecho`, `descartado`.
Prioridad: `P0` bloquea producción · `P1` importante · `P2` mejora.

Las incidencias `KW-001` a `KW-0xx` salen de la auditoría del commit `a8d2b`.

---

## Seguridad

### KW-001 — Proteger `configuracion_api` con RLS y sacar los tokens del navegador
- Prioridad: **P0**
- Evidencia: `ai-3d.js:11-22` lee tokens desde el cliente con la anon key.
- Riesgo: cualquiera se lleva las llaves de OpenRouter y HuggingFace y quema el saldo.
- Propuesta: RLS `deny all` para `anon`/`authenticated` + Edge Function como proxy de IA.

### KW-002 — Revisar y blindar RLS de `clientes` y `ordenes_trabajo`
- Prioridad: **P0**
- Riesgo: fuga de cédulas, teléfonos y nombres de todos los clientes.
- Propuesta: cada usuario solo ve sus filas; el admin solo vía rol verificado en servidor.

### KW-003 — Dejar de guardar contraseñas en texto plano
- Prioridad: **P0**
- Evidencia: `app.js:184-186` compara `clave` directamente en la consulta; `app.js:194`
  la inserta tal cual.
- Propuesta: hash en el servidor, o migrar a Supabase Auth.

### KW-004 — Eliminar el XSS almacenado en el render de pedidos
- Prioridad: **P0**
- Evidencia: `app.js:142`, `486-487`, `506-514` usan `innerHTML` con datos de la BD.
- Propuesta: escapar o construir nodos con `textContent`.

### KW-005 — Rol admin verificado en servidor, no en `localStorage`
- Prioridad: **P0**
- Evidencia: `app.js:129-131`.
- Propuesta: guardar solo el id de sesión y consultar el rol al cargar.

### KW-006 — Vigilar la exposición de la anon key en el repo público
- Prioridad: **P1**
- Nota: la key publishable es pública por diseño; el problema es lo que RLS permita.
  Se resuelve en KW-001/KW-002.

---

## Integridad de datos

### KW-010 — Guardar el precio como número y recalcularlo en servidor
- Prioridad: **P1**
- Evidencia: `app.js:424,438` inserta un string; el total viene del cliente.
- Propuesta: columna `numeric(10,2)`, validación y recálculo en servidor.

### KW-011 — Separar medidas, cantidad y notas en columnas propias
- Prioridad: **P1**
- Evidencia: `app.js:430` concatena todo en `parametros_ia`.

### KW-012 — Estados de orden con `CHECK`/enum y transiciones válidas
- Prioridad: **P1**
- Evidencia: `'Borrador'` y `'Presupuestada'` son texto libre.

### KW-013 — Auditoría de cambios de estado
- Prioridad: **P2**
- Propuesta: tabla `ordenes_historial` con quién, cuándo y de qué a qué.

---

## Funcionalidad y estructura

### KW-020 — Cablear `taller.html` (o eliminarlo)
- Prioridad: **P1**
- Evidencia: no tiene `<script>`; `app.js:499-545` busca IDs que no existen
  (`tabla-ordenes-taller`, `lista-maquinas`, `lista-filamento`, `lista-neones`).
- Estado actual: dashboard estático con datos inventados.

### KW-021 — Extraer tarifas y catálogo fuera de `app.js`
- Prioridad: **P2**
- Propuesta: `config.js` o tabla `tarifas` en Supabase.

### KW-022 — Unificar validación de formularios
- Prioridad: **P1**
- Evidencia: ver `03-calidad/README.md`, sección Validación.

### KW-023 — Corregir `replace('_',' ')` que solo reemplaza el primer guion
- Prioridad: **P2**
- Evidencia: `app.js:486`.

### KW-024 — Corregir el CSS inválido de `taller.html`
- Prioridad: **P2**
- Evidencia: `taller.html:11` → `var(--bg-base): #0a1110;`.

### KW-025 — Revisar parámetros de `@gradio/client` y del Space Hunyuan3D
- Prioridad: **P2**
- Evidencia: `ai-3d.js:236` usa `hf_token`; versiones recientes usan `hfToken`.
  Además `mv_image_*: null` puede ser rechazado según versión del Space.

### KW-026 — `finalizarProgreso(false)` no resetea la barra
- Prioridad: **P2**
- Evidencia: `app.js:101-103`.

### KW-027 — Agregar `.gitignore`
- Prioridad: **P2**
- Estado: hecho en `ver-2`.
