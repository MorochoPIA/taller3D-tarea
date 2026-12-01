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

---

## Brechas contra el SRS (PDF Módulo III)

Estas salieron de cruzar los PDFs con el código. La numeración sigue libre para no
romper los IDs ya asignados.

### KW-030 — Motor de costeo real (RF2)
- Prioridad: **P0**
- El SRS exige volumetría del modelo 3D, peso por densidad del material, horas de
  máquina, energía, desgaste y margen. El código usa área × tarifa con mínimo $15.
- Depende de: definir tarifas (ver `01-producto/README.md`) y decidir ADR-005.

### KW-031 — Pagos multimoneda y comprobantes (RF3)
- Prioridad: **P1**
- Bs. y USD, 50/50, carga de comprobante y aprobación solo por admin. No existe nada.

### KW-032 — Trazabilidad con línea de tiempo (RF4)
- Prioridad: **P1**
- Seis estados documentados; el código solo tiene dos. Depende de ADR-005.

### KW-033 — Panel real de máquinas y colas (RF5)
- Prioridad: **P1**
- Incluye las 4 máquinas del taller y el cambio de estado en tiempo real. Hoy es texto fijo.

### KW-034 — Descuento automático de inventario y alertas (RF6 + RF7)
- Prioridad: **P1**
- Al confirmar fin de impresión: descontar gramos/metros, registrar merma y avisar si
  baja del umbral. Debe ser transaccional (KW-010/KW-011).

### KW-035 — Logística y despachos (RF8)
- Prioridad: **P2**
- Pick-up, express urbano, envíos nacionales, guía y código de rastreo. Falta S3 completo.

### KW-036 — Guardar modelos 3D en Supabase Storage (RNF2)
- Prioridad: **P1**
- Hoy se guarda la URL efímera de HuggingFace en `url_modelo_glb`.

### KW-037 — Supabase Realtime en el panel (RNF3)
- Prioridad: **P1**
- Meta medible: < 500 ms desde el cambio de estado hasta la vista del admin.

### KW-038 — Separar UI / API / estado en módulos ES6 (RNF6)
- Prioridad: **P1**
- `app.js` tiene 545 líneas mezclando las tres capas. Propuesta: `src/ui/`, `src/api/`,
  `src/state/`, `src/domain/`.

### KW-039 — Verificar el esquema real de Supabase contra el diagrama ER
- Prioridad: **P0**
- Los PDFs muestran 7 tablas; el código solo usa 3. Hay que volcar el esquema real antes
  de diseñar migraciones.

### KW-040 — Resolver conflictos de estados y autenticación (ADR-005)
- Prioridad: **P0**
- Tres contradicciones: estados de orden (SRS vs ER), estados de máquina (SRS vs ER) y
  modelo de usuario (Supabase Auth/invitados vs cédula+clave local).

### KW-041 — Cartel infográfico integrado al contexto
- Prioridad: **P2**
- Estado: hecho en `ver-2`. Era un HTML con Tailwind (2 láminas Bond), no un PDF;
  por eso no aparecía en la primera búsqueda. Texto limpio en `cartel_infografico.txt`.

### KW-042 — Decidir el alcance real de RF1 (visor 3D vs imágenes de referencia)
- Prioridad: **P0**
- El cartel dice "la IA solo muestra imágenes del modelo en un visor WebGL/Three.js";
  el SRS pide un modelo 3D manipulable; el código genera `.glb` con Hunyuan3D y usa
  `@gradio/client`.
- Depende de ADR-005. Si manda el cartel, la tubería Hunyuan3D se puede recortar.

---

## Portada (ADR-006)

### KW-043 — Portada comercial con dos temas, línea de tiempo y catálogo
- Prioridad: **P1**
- Estado: hecho en `ver-2`.
- `index.html` es ahora la portada; el cotizador quedó en `cotizar.html`.
- Sin frameworks (cumple RNF1). Temas oscuro/claro con `localStorage`.
- Incluye el panel de presentación `#presentacion`: seis tarjetas tipo dashboard con
  diseño, fabricación, rotulación, cotización, pago y entrega. Sin cifras inventadas.

### KW-044 — Completar datos reales de la portada
- Prioridad: **P0**
- Pendiente: dirección/enlace de Google Maps (`MAPS_QUERY` y `MAPS_CONFIGURADO` en
  `index.html`), fotos y videos en `assets/trabajos/` y sus rutas en `galeria.js`.
- Las reseñas se dejan en Google Maps; no se copian ni se inventan.

### KW-045 — Medir la portada en móvil y con ambos temas
- Prioridad: **P2**
- Verificar navegación, contraste, timeline vertical y el iframe de Maps en pantalla pequeña.
