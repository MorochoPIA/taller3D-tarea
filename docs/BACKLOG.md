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
- Estado: **en_progreso**. Las políticas están escritas en
  `docs/02-tecnico/supabase-auth-rls.sql` (dueño de la fila, admin por función
  `security definer` y sin `UPDATE` de `rol` para el cliente). Falta ejecutarlas en un
  proyecto vivo: el actual ya no existe (KW-046).
- Riesgo: fuga de cédulas, teléfonos y nombres de todos los clientes.
- Propuesta: cada usuario solo ve sus filas; el admin solo vía rol verificado en servidor.

### KW-003 — Dejar de guardar contraseñas en texto plano
- Prioridad: **P0**
- Estado: **en_progreso (código listo)**. El login pasó a Supabase Auth (correo + clave):
  la clave la hashea Auth y `clientes` ya no la recibe. El SQL deja de exigir la columna
  `clave` e indica cuándo borrarla. Falta ejecutarlo en la base real.
- Evidencia original: `app.js:184-186` comparaba `clave` directamente y `app.js:194`
  la insertaba tal cual.
- Propuesta: hash en el servidor, o migrar a Supabase Auth (ADR-005).

### KW-004 — Eliminar el XSS almacenado en el render de pedidos
- Prioridad: **P0**
- Estado: **hecho en `ver-2`**. Saludo del nav, lista de pedidos y tabla del taller
  construyen nodos con `textContent`; ya no queda `innerHTML` en `app.js`.
- Evidencia original: `app.js:142`, `486-487`, `506-514` usaban `innerHTML` con datos de la BD.
- Verificación: se inyectó un nombre con `<img onerror>` y no se creó ningún elemento.

### KW-005 — Rol admin verificado en servidor, no en `localStorage`
- Prioridad: **P0**
- Estado: **en_progreso (mejorado)**. La sesión ya no se guarda a mano: se valida con
  Supabase Auth y el rol se lee de `clientes` en la base. El SQL impide que un cliente
  se cambie el rol. Sigue en el cliente el redirect de `taller.html`, pero la UI no es
  la que protege los datos.
- Evidencia original: `app.js:129-131`.
- Propuesta: guardar solo el id de sesión y consultar el rol al cargar (ADR-005).

### KW-006 — Vigilar la exposición de la anon key en el repo público
- Prioridad: **P1**
- Nota: la key publishable es pública por diseño; el problema es lo que RLS permita.
  Se resuelve en KW-001/KW-002.

---

## Integridad de datos

### KW-010 — Guardar el precio como número y recalcularlo en servidor
- Prioridad: **P1**
- Estado: **en_progreso**. `calcularCotizacion()` ya devuelve `Number` y se bloquea un
  total de 0; el precio todavía lo calcula el navegador.
- Evidencia original: `app.js:424,438` insertaba un string; el total venía del cliente.
- Propuesta: recálculo en servidor y validación con el esquema real (KW-039).

### KW-011 — Separar medidas, cantidad y notas en columnas propias
- Prioridad: **P1**
- Evidencia: `app.js:430` concatena todo en `parametros_ia`.

### KW-012 — Estados de orden con `CHECK`/enum y transiciones válidas
- Prioridad: **P1**
- Estado: **decisión tomada (ADR-005)**. Seis estados del SRS RF4; el `Borrador` se
  retiró después (ADR-022). Están centralizados en `app.js` y `server/index.js`. Falta el
  `CHECK`/enum completo y las transiciones en la BD real.
- Evidencia original: `'Borrador'` y `'Presupuestada'` eran texto libre.

### KW-013 — Auditoría de cambios de estado
- Prioridad: **P2**
- Propuesta: tabla `ordenes_historial` con quién, cuándo y de qué a qué.

---

## Funcionalidad y estructura

### KW-020 — Cablear `taller.html` (o eliminarlo)
- Prioridad: **P1**
- Estado: **hecho en la estructura (`ver-2`)**. Ahora carga `app.js`, tiene los IDs
  correctos, el CSS inválido está corregido y ya no muestra la orden #1042 ni estados
  de máquina y stock inventados. Si Supabase falla, dice explícitamente que no se
  pudieron cargar las órdenes.
- Pendiente: datos reales de máquinas e inventario → KW-033 / KW-034.

### KW-021 — Extraer tarifas y catálogo fuera de `app.js`
- Prioridad: **P2**
- Propuesta: `config.js` o tabla `tarifas` en Supabase.

### KW-022 — Unificar validación de formularios
- Prioridad: **P1**
- Estado: **hecho en cliente (`ver-2`)**. Cédula como texto con patrón de 7-9 dígitos,
  clave mínima 6, teléfono `0424-1234567`, nombre 3-80, medidas ≥5 cm, cantidad 1-1000,
  prompt máx. 800 e imagen JPG/PNG/WebP hasta 5 MB. Falta la validación en servidor.
- Evidencia original: ver `03-calidad/README.md`, sección Validación.

### KW-023 — Corregir `replace('_',' ')` que solo reemplaza el primer guion
- Prioridad: **P2**
- Estado: **hecho en `ver-2`**. Ahora usa `replaceAll('_', ' ')`.
- Evidencia original: `app.js:486`.

### KW-024 — Corregir el CSS inválido de `taller.html`
- Prioridad: **P2**
- Estado: **hecho en `ver-2`**. Ahora es `--bg-base: #0a1110;`.
- Evidencia original: `taller.html:11` → `var(--bg-base): #0a1110;`.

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
- Estado: **en_progreso**. ADR-005 aceptó el esquema híbrido: área × tarifa para
  rotulación y volumetría para piezas 3D. Falta definir densidades, $/kWh, $/hora y
  margen (#####) antes de tocar las tarifas actuales.
- El SRS exige volumetría del modelo 3D, peso por densidad del material, horas de
  máquina, energía, desgaste y margen. El código usa área × tarifa con mínimo $15.
- Depende de: tarifas reales (ver `01-producto/README.md`).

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
- Estado: **bloqueado**. El proyecto `inhldccvcdrieqhcmypz` ya no existe (NXDOMAIN
  verificado el 2026-12-01), así que no hay esquema que volcar. Con el proyecto nuevo,
  correr `docs/02-tecnico/SUPABASE-SETUP.md` y comparar contra el diagrama ER.
- Los PDFs muestran 7 tablas; el código solo usa 3.

### KW-046 — El proyecto de Supabase está muerto: hay que crear otro
- Prioridad: **P0**
- Evidencia: `inhldccvcdrieqhcmypz.supabase.co` devuelve `NXDOMAIN` en Cloudflare y en
  Google DNS, y `curl` no conecta. Sin backend no hay login, pedidos ni taller.
- Impacto: la app falla con mensaje claro, pero no guarda nada.
- Acción: seguir `docs/02-tecnico/SUPABASE-SETUP.md`, pegar URL y clave nuevas en
  `supa.js` y correr `supabase-auth-rls.sql`.

### KW-040 — Resolver conflictos de estados y autenticación (ADR-005)
- Prioridad: **P0**
- Estado: **decisión tomada (ADR-005, 2026-12-01)**. Estados SRS (sin `Borrador` desde
  ADR-022) y Supabase Auth con invitado. Falta ejecutar en Supabase: Auth, RLS y
  migración de la tabla `clientes`.
- Sigue abierto: estados de máquina (#####, KW-033).

### KW-041 — Cartel infográfico integrado al contexto
- Prioridad: **P2**
- Estado: hecho en `ver-2`. Era un HTML con Tailwind (2 láminas Bond), no un PDF;
  por eso no aparecía en la primera búsqueda. Texto limpio en `cartel_infografico.txt`.

### KW-042 — Decidir el alcance real de RF1 (visor 3D vs imágenes de referencia)
- Prioridad: **P0**
- Estado: **decisión tomada (ADR-005)**. Se mantiene imagen 2D + `.glb` manipulable,
  pero el 3D se genera bajo demanda con confirmación para controlar el gasto de tokens.
- Queda pendiente: cupo/cuota de IA por usuario (#####, requiere backend, ver S-14).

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

---

## Modo demostración y roles (ADR-008)

### KW-047 — Capa de datos local para presentar sin backend
- Prioridad: **P0**
- Estado: hecho (provisional). `datos.js` guarda usuarios, pedidos, historial y mensajes en
  `localStorage`; `sesion.js` imita la interfaz de `auth.js`. Se elimina al conectar Supabase.
- Límite: un solo navegador, sin RLS ni concurrencia real.

### KW-048 — Roles operador, despachador y admin en el panel
- Prioridad: **P0**
- Estado: hecho. Cada rol ve los pedidos que le tocan y solo puede aplicar los estados
  permitidos (`PERMISOS_ESTADO`). El admin además cambia roles y crea usuarios.
- Verificado en headless: operador `Pendiente de Pago → … → Listo para Entrega`,
  despachador `Enviado → Entregado`, admin con selector libre y pestaña de usuarios.

### KW-049 — Chat cliente ↔ taller por pedido
- Prioridad: **P0**
- Estado: hecho. Mensajes con autor, rol y fecha, en el cotizador y en el panel.
  Se refresca por intervalo y por el evento `storage`; se conserva lo que se está
  escribiendo al refrescar.
- Verificado con dos pestañas: el mensaje del admin llega al cliente y viceversa sin recargar.

### KW-050 — Invitado que formaliza su pedido al registrarse
- Prioridad: **P0**
- Estado: hecho. El invitado pide sin cuenta, ve su pedido y el registro le vincula los
  pedidos de ese navegador (`vincularInvitado`). Corregido el id de perfil (`id_cliente`).

### KW-051 — Sesión por pestaña para simular dos usuarios
- Prioridad: **P1**
- Estado: hecho (solo demostración). `sessionStorage` por pestaña + datos compartidos en
  `localStorage`, para abrir cliente y admin a la vez en el mismo navegador.

### KW-052 — Migrar el modo demostración a Supabase y quitar la doble fuente
- Prioridad: **P0**
- Estado: reemplazado por KW-053. Supabase quedó descartado (ADR-007) y la base
  definitiva es PostgreSQL propio (ADR-009). No volver a Supabase salvo que el dueño lo
  pida.

### KW-053 — Conectar el frontend a la API de PostgreSQL
- Prioridad: **P0**
- Estado: hecho (ADR-011). El frontend elige la fuente al arrancar:
  - pregunta `GET /api/salud`; si responde `postgresql`, trabaja contra la API;
  - si no responde, cae a `localStorage` sin romper la demo.
  - Se puede forzar con la URL: `?datos=api`, `?datos=local` o
    `?api=https://mi-servicio.onrender.com`.
- Archivos nuevos: `config.js` (detección y píldora de modo), `api.js` (cliente HTTP,
  token de sesión en `sessionStorage` y de invitado en `localStorage`),
  `datos-fachada.js` y `sesion-fachada.js` (misma interfaz asíncrona para ambos modos).
- `app.js` y `panel.js` ya consumen las fachadas: auth, cotizador, "Mis Pedidos", chat,
  panel por roles, refresco periódico y manejo de 401.
- Criterio de aceptación cumplido:
  - modo API probado con navegador real (CDP): login, pedido de invitado, registro y
    vinculación, panel admin, chat bidireccional y avance de estado;
  - modo local probado con dos pestañas: chat y estados siguen sincronizando;
  - el total guardado es el que calcula el servidor;
  - `server/test-api.sh` en **59 comprobaciones**, todas en verde.

### KW-054 — Mover la IA al servidor: Gemini directo y sin filtrar claves
- Prioridad: **P0**
- Estado: **hecho el 2026-12-05** (ADR-016). `ai-3d.js` ya no toca OpenRouter ni
  Supabase: llama a `/api/ia/...` y las claves `GEMINI_API_KEY` y `HF_TOKEN` viven solo
  en el servidor (`server/ia.js`).
  - `POST /api/ia/prompt` → Gemini directo con respaldo local si no hay clave.
  - `POST /api/ia/imagen-2d` → público (invitados), con límite por IP y tope diario.
  - `POST /api/ia/modelo-3d` → `requireAuth`, Gradio HTTP contra Hunyuan3D.
  - Modelo de imagen por defecto: `gemini-3.1-flash-lite-image`.
- Falta para cerrar del todo: cargar las claves reales en `.env` y en Render; hasta
  entonces las rutas responden 503 `IA_NO_CONFIGURADA` (probado, no es un fallo).

### KW-055 — Almacenamiento para los `.GLB` e imágenes generadas
- Prioridad: **P1**
- Pendiente. El disco de Render es efímero; los archivos se pierden al reiniciar. Hace
  falta un bucket (S3, Cloudflare R2, Supabase Storage) o guardar solo la URL externa.
- Sin esto, no prometer que el modelo 3D queda disponible para siempre.

### KW-056 — Verificación de correo y recuperación de clave
- Prioridad: **P1**
- Estado: **hecho el 2026-12-06** (ADR-018). El registro crea la cuenta sin sesión y
  envía un enlace de confirmación (token hasheado, 24 h, un solo uso). El login bloquea
  con `CORREO_SIN_VERIFICAR` hasta confirmar. "Olvidé mi contraseña" envía un enlace de
  1 hora y, al restablecer, cierra las sesiones anteriores.
- Falta configurar el proveedor real de correo (SMTP de Gmail, Resend u otro) y `APP_URL`
  en producción. En desarrollo funciona en modo consola, con el enlace en el log.

### KW-057 — Respaldo y expiración de Render Free
- Prioridad: **P1**
- Pendiente. Render Postgres Free expira a los 30 días y no tiene backups. Antes de
  entregar: hacer `pg_dump`, guardarlo fuera de Render y decidir si se paga el plan o se
  migra la base a otro proveedor.

### KW-058 — CSP y límite de peticiones distribuido
- Prioridad: **P2**
- Pendiente. La API tiene cabeceras básicas, pero no Content-Security-Policy porque las
  páginas usan scripts inline y CDNs; hay que mover scripts a archivos y declarar los
  orígenes permitidos. El rate limit es en memoria: con más de una instancia hace falta
  Redis o una tabla de contadores.

### KW-059 — Escapar HTML al conectar el frontend
- Prioridad: **P0** (cuando se haga KW-053)
- Estado: hecho con KW-053. Todo texto que viene de la API (`detalle`, mensajes,
  nombres, estados) se pinta con `textContent` y `document.createElement`; no hay
  `innerHTML` ni en `app.js` ni en `panel.js`. La búsqueda no encuentra
  `innerHTML`/`insertAdjacentHTML` en los módulos del frontend.

---

## Catálogo de pedidos rápidos (ADR-012)

### KW-060 — Catálogo administrable con precio fijo y foto
- Prioridad: **P0**
- Estado: **hecho**. Productos con `nombre`, `tipo`, `tamano`, `precio`, `descripcion`,
  `imagen`, `extras` y `activo` en PostgreSQL y en `localStorage`. La semilla vive en
  `catalogo-semilla.js` y la comparten el modo local, `db/seed.js` y el arranque del
  servidor.
- El cotizador despliega el catálogo con "Ver catálogo", el cliente elige un producto y
  solo ajusta cantidad, extras y notas. El servidor recalcula el total desde la base y
  rechaza productos inactivos.
- El panel admin (`taller.html` → Catálogo) permite crear, editar, ocultar y mostrar
  productos con foto comprimida a 700 px.

### KW-061 — Aligerar las fotos del catálogo
- Prioridad: **P1**
- Pendiente. Cada producto guarda la foto como data URL dentro de la tabla y la envía en
  cada listado. Con muchos productos eso infla la respuesta. Mover las imágenes a un
  bucket (S3, R2 o similar) y guardar solo la URL, igual que KW-055 para los `.GLB`.

### KW-062 — Historial de precios del catálogo
- Prioridad: **P2**
- Pendiente. Si el admin cambia el precio, los pedidos viejos conservan su total, pero no
  queda registro de cuándo cambió. Agregar una tabla de versiones o columnas de auditoría
  si se necesita explicar una diferencia de precio.

### KW-063 — Reordenar productos del catálogo
- Prioridad: **P2**
- Pendiente. Hoy se muestran por `id`. Agregar una columna `orden` y botones de subir/bajar
  en el panel para que el admin decida qué productos salen primero.

### KW-064 — Más datos reales del catálogo
- Prioridad: **P1**
- Pendiente. Los siete productos de la semilla usan SVG genéricos y precios de ejemplo.
  Reemplazarlos por las fotos, medidas y tarifas definitivas del taller antes de publicar.

### KW-065 — Pantalla de acceso independiente
- Prioridad: **P0**
- Estado: **hecho**. `login.html` concentra login y registro; `index.html` y el cotizador
  apuntan ahí. El admin y el personal de taller van directo a `taller.html`, y el panel ya
  no muestra el enlace al cotizador. El logout y las sesiones vencidas vuelven a
  `login.html`.

### KW-067 — Cotizador para invitados: 2D gratis y 3D con cuenta
- Prioridad: **P0**
- Estado: **hecho el 2026-12-05** (ADR-016). El invitado calcula su precio y genera el
  diseño 2D sin cuenta; el botón "Convertir a 3D · requiere cuenta" abre el registro y,
  tras entrar, retoma el 3D sin perder el 2D. La IA pasa por `/api/ia/...`, con límites
  por IP y topes diarios (`IA_MAX_IMAGENES_DIA=40`, `IA_MAX_3D_DIA=5`).
- Falta: probar con `GEMINI_API_KEY` y `HF_TOKEN` reales. Sin ellas las rutas responden
  503 `IA_NO_CONFIGURADA`, que es el comportamiento esperado en la demo local.

### KW-068 — Botón "Cotizar" en la portada y aviso de precio aproximado
- Prioridad: **P0**
- Estado: **hecho el 2026-12-05** (ADR-017). El encabezado de `index.html` tiene
  "Cotizar" como botón principal; `login.html` enlaza a cotizar sin cuenta. El cotizador
  rotula "Precio aproximado" y explica el margen, el ajuste al revisar la pieza y el
  anticipo del 50%; invita a iniciar sesión y agendar con el maker por WhatsApp.
- Sin cambios de tarifas: el margen ya vive en los precios del taller.

### KW-069 — Configurar el correo real de confirmación y recuperación
- Prioridad: **P0**
- Pendiente. El código ya soporta `smtp` y `resend`, pero no hay credenciales. Antes de
  publicar: elegir proveedor, crear la contraseña de aplicación (Gmail) o la API key
  (Resend), poner `CORREO_MODO`, `CORREO_REMITENTE`, `APP_URL` y las credenciales en
  Render, y probar registro, confirmación y recuperación con un correo real.
- Ojo con Gmail: usar contraseña de aplicación, no la clave normal de la cuenta.

### KW-070 — Configurar el acceso con Google
- Prioridad: **P1**
- Pendiente. Crear el Client ID de tipo "Aplicación web" en Google Cloud, autorizar los
  orígenes (`http://127.0.0.1:3000` y el dominio de Render) y cargar `GOOGLE_CLIENT_ID`.
  Probar que el botón aparece, que crea la cuenta y que pide teléfono/cédula.
- Sin Client ID el botón no se muestra y `/api/auth/google` responde 503
  `GOOGLE_NO_CONFIGURADO`; no rompe el resto del acceso.

### KW-071 — Datos reales de la sección Contáctanos
- Prioridad: **P1**
- Pendiente. Las seis redes y el panel de dirección, horario y correo usan `####`.
  Reemplazar cada `href="####"` por el enlace real, quitar `data-pendiente` y actualizar
  los textos. Ver ADR-019.

### KW-072 — Límite de intentos compartido entre instancias
- Prioridad: **P2**
- Pendiente. El límite de registro, login, recuperación y reenvío vive en memoria
  (`limitar` en `server/index.js`). Con varias instancias cada una lleva su cuenta.
  Moverlo a Postgres o a Redis si se escala; hoy Render Free corre una sola.

### KW-073 — Panel principal del cliente
- Prioridad: **P1**
- Estado: **hecho el 2026-12-06** (ADR-020). `cliente.html` muestra resumen, pedidos con
  estado y línea de tiempo, historial, filtros, chat por pedido y atajos a cotizador y
  WhatsApp. Reutiliza los endpoints de pedidos y mensajes; el login y la confirmación de
  correo llevan al cliente a este panel y se retiró el enlace "Volver al inicio".

### KW-074 — Datos de entrega y panel del despachador
- Prioridad: **P1**
- Estado: **hecho el 2026-12-07** (ADR-021). El cotizador pide receptor y dirección
  (obligatorios al confirmar), la orden los guarda en `nombre_receptor` y
  `direccion_entrega`, y `GET /api/ordenes` devuelve además el teléfono y la cédula del
  cliente. El panel del despachador muestra esos datos y la hora en que el pedido pasó a
  `Listo para Entrega`, sin botón para editar la entrega.

### KW-075 — Retirar el borrador del cotizador y de los paneles
- Prioridad: **P1**
- Estado: **hecho el 2026-12-07** (ADR-022). Se quitó "Guardar para después", el estado
  `Borrador` de `datos.js` y `server/index.js`, y los paneles filtran pedidos viejos en
  ese estado. `POST /api/ordenes` solo acepta `Pendiente de Pago`. Las filas históricas
  se conservan en PostgreSQL.
