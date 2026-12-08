# DECISIONES — Registro de arquitectura (ADR ligero)

Una entrada por decisión relevante. No se borran: si se cambia de opinión, se agrega
otra entrada que la reemplace y se marca la anterior como `reemplazada`.

Formato:

```
## ADR-000 — Título
- Fecha: AAAA-MM-DD
- Estado: propuesta | aceptada | reemplazada por ADR-xxx
- Contexto: por qué hay que decidir
- Decisión: qué se decidió
- Consecuencias: qué implica, qué se gana y qué se pierde
```

---

## ADR-001 — Rama de trabajo `ver-2` desde `main`
- Fecha: 2026-11-27
- Estado: aceptada
- Contexto: el proyecto viene de un repo de un compañero y hay que reestructurarlo sin
  romper lo que ya existe en `main` (que es lo publicado en GitHub Pages).
- Decisión: todo el trabajo de reestructuración vive en `ver-2`. `main` queda como
  referencia del estado heredado.
- Consecuencias: `main` no recibe cambios hasta que `ver-2` esté estable. Los cambios
  grandes se revisan antes de fusionar.

## ADR-002 — La carpeta `docs/` es la fuente de contexto
- Fecha: 2026-11-27
- Estado: aceptada
- Contexto: hace falta un lugar único donde vivir la documentación del proyecto y el
  material que dejó el compañero.
- Decisión: `docs/` con cuatro áreas (producto, técnico, calidad, referencias) más
  `BACKLOG.md` y `DECISIONES.md`. El código no define la verdad: la definen estos
  documentos.
- Consecuencias: cualquier cambio de regla de negocio o de seguridad se documenta antes
  o junto con el código.

## ADR-003 — Trabajo solo local, sin remoto ni issues por ahora
- Fecha: 2026-11-27
- Estado: aceptada
- Contexto: el repo original es de un compañero (`KP3D23/kawaproyect3d`). Todavía no está
  claro si este proyecto se queda, se publica aparte o se descarta y se deja el del
  compañero como versión oficial. Abrir issues o pushear ahora ataría el trabajo a una
  decisión que aún no está tomada.
- Decisión: toda la `ver-2` vive **solo en local**. No se hace `push`, no se crean issues,
  no se toca el repo remoto. El seguimiento se hace en `docs/BACKLOG.md` con los IDs
  `KW-xxx`.
- Consecuencias:
  - El remoto `origin/main` queda intacto y sirve de respaldo del estado heredado.
  - El único respaldo del trabajo nuevo es este disco: hay que commitear seguido.
  - Si más adelante se decide migrar a GitHub, los `KW-xxx` se convierten en issues con
    el mismo número, sin reescribir el backlog.
  - Si se decide descartar, no queda nada publicado que haya que limpiar.

## ADR-004 — Los PDFs entregados son la especificación de referencia
- Fecha: 2026-11-27
- Estado: aceptada
- Contexto: llegaron 3 PDFs de Arquitecturas de Software con propuesta, diagramas y SRS.
  El código heredado del compañero implementa solo una fracción de eso.
- Decisión: los PDFs mandan sobre el código. Se abstracten en
  `04-referencias/RESUMEN-PDFS.md` y sus hallazgos se vuelcan a `01-producto`,
  `02-tecnico`, `03-calidad` y `BACKLOG.md`.
- Consecuencias:
  - No se releen los PDFs: se lee el resumen y el OCR de diagramas.
  - El ER de los PDFs es una **propuesta**, no un esquema desplegado confirmado (KW-039).
  - Todo RF/RNF sin implementar queda como incidencia numerada.

## ADR-005 — Estados, autenticación, RF1 y costeo
- Fecha: 2026-11-27 · aceptada: 2026-12-01
- Estado: **aceptada** (salvo estados de máquina, que siguen en `#####`)
- Contexto: hay tres contradicciones entre documentos y código:

  1. **Estados de orden.** SRS RF4: `Pendiente de Pago`, `En Cola`, `Imprimiendo`,
     `Control de Calidad`, `Listo para Entrega`, `Enviado`. Diagrama ER:
     `Presupuestada`, `Aprobada`, `En Produccion`, `Terminada`, `En Despacho`,
     `Liquidada`. Código: `Borrador`, `Presupuestada`.
  2. **Estados de máquina.** SRS RF5: `Disponible`, `En Producción`, `Mantenimiento`,
     `Falla Tecnológica`. Diagrama ER: `Libre`, `Ocupada`, `En Falla`.
  3. **Autenticación.** Los PDFs describen cliente registrado/invitado y Supabase Auth;
     el código usa cédula + clave propia guardada en `localStorage`.
  4. **RF1 / visor 3D.** El cartel dice "la IA solo muestra imágenes del modelo en un
     visor WebGL/Three.js"; el SRS pide un modelo tridimensional manipulable; el código
     genera un `.glb` real con Hunyuan3D vía Gradio.

- Decisión (dueño, 2026-12-01):
  1. **Estados de orden:** `Borrador` para cotizaciones + los seis estados del SRS RF4:
     `Pendiente de Pago`, `En Cola`, `Imprimiendo`, `Control de Calidad`,
     `Listo para Entrega` y `Enviado`.
  2. **Autenticación:** Supabase Auth con flujo invitado. Se puede cotizar sin cuenta y
     se pide login solo al confirmar el pedido.
  3. **RF1:** imagen 2D + modelo `.glb` manipulable. El 3D se genera **bajo demanda y con
     confirmación previa** para no gastar créditos de IA de forma accidental. Si el costo
     se sale de control, se cambia a 2D siempre y 3D opcional.
  4. **Costeo:** esquema híbrido. Área × tarifa para rotulación; volumetría real
     (gramos, horas de máquina, energía, desgaste y margen) para piezas 3D. El dueño
     además quiere un catálogo de ideas rápidas con precio fijo.
  5. **Estados de máquina:** ##### (sin decidir; RF5 y el panel del taller siguen pendientes).
- Opciones:
  1. Mandan los estados del SRS por ser el documento más reciente (10 nov 2026) y
     adoptar Supabase Auth.
  2. Manda el diagrama ER por ser el modelo de datos ya dibujado, y adaptar el SRS.
  3. Hacer un conjunto nuevo que conserve `Borrador` para cotizaciones y use los
     estados del SRS para producción.
- Consecuencias: afecta directamente KW-002, KW-012, KW-032, KW-033, KW-040 y KW-042.
  El punto 4 define si se conserva o se recorta la integración con Hunyuan3D.
- Ejecución (2026-12-01): login migrado a Supabase Auth en `auth.js`, estados
  centralizados en `ESTADOS_ORDEN`, 3D con confirmación previa y catálogo rápido de 5
  ideas. El SQL de RLS y la guía están en `docs/02-tecnico/`. No se pudo probar contra la
  base porque el proyecto está muerto (ADR-007).

## ADR-007 — Recrear el proyecto de Supabase
- Fecha: 2026-12-01
- Estado: **aceptada (forzada por los hechos)**
- Contexto: `inhldccvcdrieqhcmypz.supabase.co` devuelve `NXDOMAIN` en Cloudflare y en
  Google DNS; no hay servidor al que conectarse. Login, pedidos y taller no guardan nada.
- Decisión: crear un proyecto nuevo y pegar su URL y clave pública en `supa.js`, siguiendo
  `docs/02-tecnico/SUPABASE-SETUP.md`. Después correr `supabase-auth-rls.sql`.
- Consecuencias: los clientes viejos y sus órdenes no vuelven solos. Si existe un respaldo
  `.sql` del proyecto anterior, cargarlo antes de las políticas; si no, se arranca de cero.
  El repo no guarda credenciales de base de datos: solo la clave pública.

## ADR-006 — Portada nueva en `index.html`, cotizador en `cotizar.html`
- Fecha: 2026-12-01
- Estado: aceptada
- Contexto: hacía falta una página de entrada que convenza al cliente antes de mandarlo
  al cotizador. El `index.html` heredado era directamente la aplicación.
- Decisión: `index.html` pasa a ser la portada comercial y el contenido original se
  muda a `cotizar.html` con `git mv`. Los enlaces del catálogo usan `?tipo=...` y `app.js`
  lee ese parámetro para preseleccionar el producto.
- Consecuencias:
  - Se conserva el historial del archivo original: `git mv` no rompe el blame.
  - El contenido de la portada sale del cartel y del SRS (6 pasos, RF1-RF8, 50/50).
  - Modo oscuro = paleta del proyecto; modo claro = paleta mint del cartel.
  - Fotos, videos, dirección y reseñas **no se inventan**: hay marcadores y una
    configuración explícita en `index.html` y `galeria.js`.
  - Falta pegar la dirección real de Google Maps (`MAPS_QUERY` / `MAPS_CONFIGURADO`).
  - El "panel de presentación" (`#presentacion`) es un resumen tipo dashboard con seis
    tarjetas (diseño, fabricación, rotulación, precio, pago y entrega). No muestra cifras
    ni datos inventados: es la presentación comercial, no el panel de producción.

## ADR-008 — Modo demostración local, roles de taller y chat por pedido
- Fecha: 2026-12-02
- Estado: **aceptada (provisional, hasta que Supabase reviva)**
- Contexto: hay que presentar el cotizador y el panel mañana y el proyecto de Supabase
  está muerto (ADR-007). No se puede depender de la red ni de un backend que no existe.
- Decisión:
  - `datos.js` guarda usuarios, pedidos, historial y mensajes en `localStorage`
    (`kawa_demo_v1`). `sesion.js` mantiene la misma interfaz que `auth.js`.
  - La sesión va en `sessionStorage`: cada pestaña tiene su propio usuario. Así se abre el
    cotizador como cliente en una pestaña y el panel como admin en otra, compartiendo los
    pedidos. `sincronizar()` relee `localStorage` en cada cambio y en el evento `storage`.
  - Roles: `cliente`, `operador`, `despachador`, `admin`. El admin lo puede todo; el
    operador mueve producción hasta `Listo para Entrega`; el despachador confirma
    `Enviado` y `Entregado`. El cliente no entra al panel.
  - Estado `Entregado` agregado a `ESTADOS` y a `ESTADOS_ORDEN`.
  - Invitado: puede pedir sin cuenta; al registrarse, `vincularInvitado()` le asocia sus
    pedidos y el sistema lo avisa.
  - Chat cliente ↔ taller por pedido, con autor, rol y fecha.
- Consecuencias:
  - Los datos viven en un solo navegador: no se comparten entre equipos ni entre perfiles
    distintos, y se pierden al borrar los datos del sitio. No hay RLS, ni precio en
    servidor, ni rate limit de IA, ni Storage.
  - Las escrituras son "el último que guarda gana": no hay control de concurrencia real.
  - Para volver a Supabase: cambiar el import de `sesion.js` a `auth.js` en `app.js` y
    `panel.js`, correr `docs/02-tecnico/supabase-auth-rls.sql` y sustituir el cuerpo de
    `datos.js` por consultas a Supabase. Las pantallas no cambian.
  - **No** se puede afirmar que el sistema esté listo para producción: es una demostración.

## ADR-009 — Base definitiva PostgreSQL y despliegue en Render
- Fecha: 2026-12-02
- Estado: aceptada
- Contexto: Supabase está muerto (ADR-007) y la demo vive en `localStorage` (ADR-008).
  El proyecto necesita una base compartida entre equipos, con precios calculados en el
  servidor y con un despliegue que el dueño pueda pagar. La idea es publicarlo en Render.
- Decisión:
  - **PostgreSQL** como base definitiva. Sin Supabase Auth: las cuentas y los roles viven
    en la tabla `usuarios`; las claves se guardan con `scrypt` (sal por usuario).
  - **Node + Express + `pg`** en `server/`, con el mismo frontend estático servido desde
    la raíz. Un solo servicio web en Render.
  - La API replica las reglas de la demo: roles `cliente`, `operador`, `despachador`,
    `admin`; los estados y sus permisos; el invitado; el chat por pedido; el pago 50/50.
  - **El precio se recalcula en el servidor** (`server/pricing.js`), nunca se confía en el
    `total` que manda el navegador.
  - Sesión con token opaco (`Authorization: Bearer`) guardado en la tabla `sesiones`, no
    en el navegador como JWT sin firma.
  - `db/schema.sql` es idempotente y se aplica al arrancar (`AUTO_MIGRAR=1`). La semilla
    (`npm run db:seed`) crea las cuatro cuentas demo y tres pedidos.
  - `render.yaml` define el servicio web y el Postgres gratuito con `DATABASE_URL`
    conectada sola.
- Consecuencias:
  - La demo de `localStorage` **se queda como está** para la presentación: la migración
    del frontend a la API (`datos.js` → `fetch`) es un paso aparte (KW-053).
  - Render Free Postgres **expira a los 30 días** (14 de gracia) y no tiene backups.
    Render Free Web se duerme a los 15 min y tarda ~1 min en despertar.
  - Las claves de IA (`GEMINI_API_KEY`, `HF_TOKEN`) pasan a variables de entorno del
    servidor. Ya no se leen de `configuracion_api` en el navegador.
  - Sin rate limit distribuido ni Storage: el límite de login es en memoria, suficiente
    para una demo, insuficiente para producción con varias instancias.
  - No hay verificación de correo ni recuperación de clave. Queda en el backlog.

## ADR-010 — Endurecimiento de la API (auditoría del 2026-12-02)
- Fecha: 2026-12-02
- Estado: aceptada
- Contexto: con el backend ya funcionando, se revisó como si fuera a producción. La
  primera versión tenía fallas reales: tokens de sesión en claro, límite de intentos
  aplicado a la IP del proxy en Render, transiciones de estado sin orden, ids sin validar
  y token de invitado viajando en la URL.
- Decisión:
  - **Sesiones hasheadas:** en `sesiones` se guarda el SHA-256 del token, no el token.
    `schema.sql` migra la columna vieja `token` a `token_hash` sin perder la tabla.
  - **Límite por IP real:** `trust proxy` se activa en Render (`RENDER`) o con
    `TRUST_PROXY=1`; sin eso, todo el tráfico comparte un solo contador.
  - **Transiciones con orden:** el operador y el despachador solo avanzan; no devuelven
    un pedido a un estado anterior. `Enviado` exige `Listo para Entrega` y `Entregado`
    exige `Enviado`. El admin puede corregir cualquier estado.
  - **Validaciones:** ids numéricos, cantidad entera de 1 a 1000, URL de modelo solo
    `http(s)`, correo con tope de 160 caracteres, clave de 8 a 200, total máximo
    $100.000 (también como `check` en la base).
  - **Token de invitado por cabecera** (`X-Invitado-Token`), no por URL: evita que quede
    en logs, historial o `Referer`. Tras vincular el pedido, el token deja de servir.
  - **Último admin:** la degradación bloquea las filas de todos los admin, así que dos
    cambios simultáneos no pueden dejar el sistema sin administrador.
  - **Login sin pistas:** mismo mensaje para correo inexistente y clave mala, y se
    verifica contra un hash de relleno para igualar el tiempo de respuesta.
  - **Cabeceras:** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
    `Permissions-Policy` y `Cache-Control: no-store` en `/api`.
  - **Estáticos:** se bloquean `/server`, `/db`, `/docs`, `/node_modules` y `/.git`,
    también con la ruta codificada (`%73erver`).
  - **Límites de uso:** login 15/min, registro 10/min, cotizar 60/min, crear pedido
    10/min, mensajes 20/min. Son en memoria: sirven para una instancia, no para varias.
  - La semilla ya no usa un token de invitado fijo.
- Consecuencias:
  - **55 comprobaciones** en `server/test-api.sh`, todas en verde (hoy son 59 tras ADR-011).
  - Sigue faltando: CSP (hay scripts inline y CDNs), rate limit distribuido, verificación
    de correo, recuperación de clave y almacenamiento de los `.GLB`.
  - El frontend **no está conectado** a esta API todavía en el momento de este ADR;
    eso lo resuelve ADR-011. Todo texto que venga del servidor debe insertarse con
    `textContent`, no `innerHTML` (KW-059).


## ADR-011 — Modo API o local en el mismo frontend
- Fecha: 2026-12-03
- Estado: aceptada
- Contexto: la API con PostgreSQL ya está probada (ADR-009 y ADR-010), pero la
  presentación no puede depender de que el backend esté encendido: Render Free se duerme
  y cualquier falla de red dejaría el cotizador inservible. Al mismo tiempo, mantener dos
  copias del frontend (una con `fetch` y otra con `localStorage`) garantiza que se
  desincronicen.
- Decisión:
  - **Una sola interfaz, dos fuentes.** `datos-fachada.js` y `sesion-fachada.js` exponen
    las mismas funciones asíncronas que ya usaban `app.js` y `panel.js`; por debajo
    eligen `api.js` (PostgreSQL) o `datos.js`/`sesion.js` (localStorage).
  - **Detección automática.** `config.js` pregunta `GET /api/salud` con un tope de 4 s.
    Si la respuesta dice `base: 'postgresql'`, se usa la API; si no, se usa el modo local.
    El resultado se cachea para no repetir la pregunta en cada pantalla.
  - **Modo forzado por URL o por preferencia.** `?datos=api` y `?datos=local` fuerzan el
    modo solo para esa carga; `?api=<origen>` apunta a otro despliegue (por ejemplo el de
    Render). La preferencia opcional se guarda en `localStorage`, pero la URL manda.
  - **Tokens.** El de sesión vive en `sessionStorage` (una sesión por pestaña, igual que
    la demo) y se manda como `Authorization: Bearer`. El de invitado vive en
    `localStorage` y viaja en `X-Invitado-Token`, nunca en la URL. Cerrar sesión borra el
    token del servidor y del navegador.
  - **Indicador visible.** Una píldora discreta abajo a la derecha muestra
    "● PostgreSQL" o "● Local (demo)" y expone `document.documentElement.dataset.modoDatos`.
    Sirve para demostrar en la presentación contra qué se está trabajando.
  - **Borradores.** `POST /api/ordenes` acepta `estado: 'Borrador'` solo con sesión; el
    invitado y cualquier otro estado inicial se rechazan. El resto de transiciones las
    sigue poniendo el taller con `PATCH /api/ordenes/:id/estado`.
  - **Sin mezcla de datos.** Los pedidos de `localStorage` no se migran a PostgreSQL ni
    al revés. Cambiar de modo implica recargar la página; cada fuente conserva lo suyo.
- Consecuencias:
  - La demo sigue funcionando sin backend y la API se usa cuando está disponible, sin
    duplicar pantallas.
  - `server/test-api.sh` sube a **59 comprobaciones** (borrador con sesión, borrador de
    invitado rechazado y estado inicial inválido).
  - Probado en navegador real por CDP en los dos modos: login, pedido de invitado,
    registro con vinculación, panel admin, chat bidireccional y avance de estado.
  - El token en `sessionStorage` es legible por JavaScript: un XSS podría robarlo. Por eso
    KW-059 (todo con `textContent`) es obligatorio y KW-058 (CSP) sigue pendiente.
  - La IA sigue fuera de esta decisión: `ai-3d.js` continúa leyendo claves de Supabase y
    falla en el navegador (KW-054).


## ADR-012 — Catálogo de pedidos rápidos y cotizador solo oscuro
- Fecha: 2026-12-04
- Estado: aceptada
- Contexto: el cotizador mostraba siempre el mismo catálogo de siete tipos y obligaba
  a escribir medidas y detalles incluso para productos que ya tienen precio y tamaño
  definidos. La portada anterior mezclaba modo claro y oscuro, lo que duplicaba reglas
  de estilo y hacía más lenta la demostración. El taller necesitaba una forma de cargar
  productos con foto sin tocar código.
- Decisión:
  - **Un solo tema.** `cotizar.html` queda en modo oscuro fijo: se elimina el botón de
    tema, `kawa_theme` y todas las reglas `[data-theme="light"]`. `color-scheme: dark`
    evita que los controles nativos se pinten claros.
  - **El admin no pasa por el cotizador.** Al iniciar sesión con rol `admin`, el
    cotizador redirige a `taller.html`. El resto de roles sigue entrando al cotizador
    normalmente.
  - **Catálogo administrable.** La tabla `catalogo` (PostgreSQL) y el arreglo
    `catalogo` de `localStorage` guardan `nombre`, `tipo`, `tamano`, `precio`,
    `descripcion`, `imagen`, `extras`, `activo`, `creado` y `actualizado`.
  - **Semilla compartida.** `catalogo-semilla.js` define los siete productos con imagen
    SVG, precio fijo y extras. La usan `datos.js` (modo local), `db/seed.js` y el
    arranque del servidor (si la tabla está vacía). Así los tres caminos parten igual.
  - **Pedido rápido sin medidas.** El botón "Ver catálogo" despliega las tarjetas. Al
    elegir una, el cliente solo ajusta cantidad, marca detalles opcionales y escribe
    notas; las medidas propias se ocultan. La cotización libre con el `<select>` de tipos
    sigue disponible debajo y limpia el producto elegido si se cambia de tipo.
  - **Precio fijo + extras.** Cada extra suma al precio base. En modo API el servidor
    recibe `productoId` y los nombres de los extras, busca el producto en la base,
    verifica que siga activo y **recalcula el total**; ignora cualquier precio que mande
    el navegador. En modo local el total lo calcula `app.js` con la misma regla.
  - **Fotos del admin.** `taller.html` agrega la pestaña "Catálogo" (solo admin). El
    formulario permite subir JPG, PNG o WebP; `panel.js` las comprime en canvas a 700 px
    (WebP 0.82), con respaldo de 560 px y 0.72 si pesan más de 850 KB. Se guardan como
    data URL y el límite del cuerpo JSON sube a 2 MB.
  - **Ocultar en vez de borrar.** "Eliminar" un producto lo marca `activo = false`.
    No se borra la fila: el historial de pedidos no depende de la tabla, pero se evita
    que un reseed duplique productos que el admin ya había bajado.
  - **Sin `innerHTML`.** Tarjetas, producto elegido, tabla del panel y vista previa se
    construyen con `createElement` y `textContent`.
- Consecuencias:
  - El flujo de pedido rápido queda en tres pasos: ver catálogo → elegir producto →
    confirmar. La cotización libre sigue para medidas especiales.
  - `server/test-api.sh` conserva sus **59 comprobaciones** en verde; además se probó a
    mano `GET/POST/PATCH /api/catalogo` y una orden con `productoId` cuyo total salió de
    la base (2 × ($6.00 + $1.50) = $15.00).
  - Probado por CDP en modo API y local: desplegar catálogo, elegir, marcar extras,
    cambiar cantidad, pedido de invitado y alta/edición/ocultado desde el panel. Sin
    errores de consola ni desbordes a 1366, 1024, 768 y 390 px.
  - Pendiente: la foto subida pesa hasta ~900 KB por producto y viaja en cada listado;
    si el catálogo crece conviene moverla a un bucket (KW-055).


## ADR-013 — Pantalla de acceso propia y admin fuera del cotizador
- Fecha: 2026-12-04
- Estado: aceptada
- Contexto: el acceso vivía dentro del cotizador (`cotizar.html?auth=login`). Eso obligaba
  al admin a cargar una pantalla que no usa y hacía que "Entrar" pareciera parte del
  pedido. El panel del taller además tenía un enlace "Cotizador" que repetía la entrada
  al mismo sitio.
- Decisión:
  - **`login.html` independiente.** Página de acceso normal con correo, clave, registro
    (nombre, teléfono y cédula) y cuentas de demostración. Usa `sesion-fachada.js` y
    `datos-fachada.js`, así que funciona igual en modo API y local.
  - **Destino según rol.** Al entrar:
    - `admin`, `operador` y `despachador` → `taller.html`;
    - `cliente` → el `next` pedido (solo rutas internas y nunca el panel) o
      `cotizar.html`.
    - El admin ignora `next`: aunque el enlace pida el cotizador, termina en el taller.
  - **El admin no ve el cotizador.** `app.js` redirige a `taller.html` si detecta una
    sesión de admin al cargar, y `aplicarSesion` hace lo mismo después del login. Los
    enlaces viejos `cotizar.html?auth=login` y `?auth=register` se redirigen a
    `login.html` conservando el destino.
  - **Acceso desde el sitio.** Los botones del encabezado de `index.html` y el modal de
    pedido apuntan a `login.html` (con `modo=registro` y `next` cuando corresponde).
    El botón "Entrar" del cotizador también es un enlace normal, no un modal.
  - **Panel sin cotizador.** Se quita el enlace "Cotizador" del encabezado de
    `taller.html`. Si la sesión vence, el rol deja de ser de taller o el usuario sale,
    `panel.js` redirige a `login.html`, no al cotizador.
- Consecuencias:
  - El cliente sigue usando `cotizar.html`; el personal entra por `login.html` y trabaja
    en `taller.html`.
  - Un admin ya no puede previsualizar el cotizador con su sesión; si se necesita, hay
    que hacerlo en una pestaña de invitado o con una cuenta de cliente.
  - Probado por CDP en modo API y local: login de admin, operador y cliente, registro,
    `next`, logout del panel, enlace viejo `?auth=login`, admin abriendo el cotizador y
    cliente intentando abrir el taller. Sin errores de consola ni desbordes a 390 px.


## ADR-014 — Retiro del cotizador web para todos los roles
- Fecha: 2026-12-04
- Estado: **revertida por ADR-015** el mismo día.
- Contexto: se propuso eliminar `cotizar.html` también para los clientes y dejar la web
  como portada comercial con pedidos por WhatsApp.
- Decisión original: borrar `cotizar.html`, mandar los botones de pedido a WhatsApp y
  devolver a los clientes a `index.html` después del login.
- Motivo de la reversión: el dueño aclaró que **no era lo que quería**. El cotizador es
  parte de la demo y de la propuesta del proyecto; el primer contacto no debe depender
  solo de WhatsApp.


## ADR-015 — Se revierte el retiro del cotizador
- Fecha: 2026-12-04
- Estado: aceptada
- Contexto: el commit `7104a` aplicó ADR-014 y eliminó `cotizar.html`. Al revisarlo, el
  dueño pidió volver atrás.
- Decisión:
  - Se revierte `7104a` completo (`git revert`). `cotizar.html` vuelve a existir y la
    ruta responde 200.
  - `index.html` recupera sus enlaces al cotizador, el `?tipo=<producto>` del catálogo y
    el modal de acceso para pedidos.
  - Los clientes vuelven a `cotizar.html` después de iniciar sesión o registrarse.
  - Se mantiene lo acordado en ADR-013: `login.html` es la pantalla de acceso normal y
    el admin, operador y despachador entran directo a `taller.html` sin ver el
    cotizador.
  - La documentación técnica vuelve a describir `cotizar.html` y `app.js` como parte del
    sistema.
- Consecuencias:
  - El cotizador sigue disponible para clientes e invitados; el personal de taller no lo
    usa.
  - `cotizar.html` no se vuelve a eliminar sin una decisión explícita nueva.

### KW-066 — Retirar el cotizador web
- Prioridad: **P0**
- Estado: **revertido** el 2026-12-04. El commit `7104a` se deshizo y `cotizar.html`
  volvió. Ver ADR-015.


## ADR-016 — Cotizador para invitados: 2D gratis con IA, 3D solo con cuenta
- Fecha: 2026-12-05
- Estado: aceptada
- Contexto: quien entra por primera vez debe poder hacerse una idea real del precio y del
  producto sin crear cuenta. La imagen 2D de Gemini es la opción más barata y sirve para
  eso; el modelo 3D consume cuota de GPU y tarda más, así que no se regala a cualquiera.
  Además, las claves de IA no pueden volver al navegador (KW-054).
- Decisión:
  - **El cotizador se usa sin cuenta.** `cotizar.html` muestra un aviso de
    "Modo invitado" y deja calcular el precio y generar el diseño 2D.
  - **La imagen 2D es pública pero acotada.** `POST /api/ia/imagen-2d` no pide sesión:
    tiene 8 peticiones por IP cada 10 minutos (`limitar`) y un tope diario de
    `IA_MAX_IMAGENES_DIA` (40 por defecto). Se descuenta el intento, no solo el éxito.
  - **El modelo 3D exige sesión.** `POST /api/ia/modelo-3d` pasa por `requireAuth`,
    permite 3 intentos por IP cada 30 minutos y tiene tope diario de `IA_MAX_3D_DIA`
    (5 por defecto, alineado con los 5 minutos de GPU gratis de ZeroGPU).
  - **El botón 3D no se esconde.** Queda visible con la etiqueta
    "Convertir a 3D · requiere cuenta"; al pulsarlo, el invitado ve el modal de registro
    con el motivo y, después de entrar, se retoma la acción (`accionPendiente`) sin
    perder el 2D ya generado. Al cliente con sesión el botón le dice solo "Convertir a 3D".
  - **Las claves viven solo en el servidor.** `server/ia.js` es el proxy a Gemini
    (texto e imagen) y a Hunyuan3D por Gradio HTTP. El navegador (`ai-3d.js`) solo llama
    a `/api/ia/...`; nunca ve `GEMINI_API_KEY` ni `HF_TOKEN`.
  - **Sin clave no se promete nada.** `GET /api/ia/estado` informa qué está configurado.
    Si falta la clave, el cotizador lo avisa desde que carga y la generación responde 503
    con código `IA_NO_CONFIGURADA`. El pulido del prompt tiene respaldo local, así que la
    demo no se rompe por eso.
  - **En modo demo local no hay IA.** Si `config.js` no detecta la API, el botón explica
    que la generación necesita el servidor encendido, en vez de quedarse cargando.
- Consecuencias:
  - El invitado obtiene precio y boceto 2D sin fricción; el 3D queda como incentivo para
    registrarse o iniciar sesión.
  - El gasto de imágenes y de GPU queda acotado por IP y por día. Los contadores viven en
    memoria: se reinician al reiniciar el servidor y no se comparten entre instancias
    (Render Free corre una sola).
  - Los errores de IA llevan `codigo` y un mensaje pensado para el cliente; el manejador
    central ya no los convierte en "Error interno".
  - `server/test-api.sh` sube a **87 comprobaciones** (estado de IA, prompt, 2D sin
    clave, 3D sin sesión y 3D con sesión sin `HF_TOKEN`). Las pruebas no gastan cuota
    real: si las claves están puestas, solo validan el contrato.
  - Probado por CDP en `http://127.0.0.1:3000`: invitado cotiza, pulsa 2D y recibe el
    aviso de IA no configurada, pulsa 3D y cae en el registro, el cliente entra sin salir
    del cotizador y el aviso desaparece. Móvil a 390 px sin desbordes.
  - Falta cargar `GEMINI_API_KEY` y `HF_TOKEN` en `.env`/Render para probar una
    generación real (sigue como pendiente de KW-054).


## ADR-017 — Botón "Cotizar" en la portada y precios aproximados con margen
- Fecha: 2026-12-05
- Estado: aceptada
- Contexto: el invitado tiene que encontrar el cotizador sin buscarlo y entender que el
  monto que ve es un estimado. Un precio presentado como definitivo genera reclamos
  cuando el maker revisa la pieza; uno inflado espanta al cliente.
- Decisión:
  - **Acceso directo.** El encabezado de `index.html` muestra "Cotizar" como botón
    principal antes de "Iniciar sesión" y "Registrarse". `login.html` agrega un enlace
    "Prefiero cotizar sin cuenta", para no perder a quien llegó al acceso solo.
  - **El precio se presenta como aproximado.** El cotizador cambia "Inversión Estimada"
    por "Precio aproximado" y muestra una nota fija bajo el total: el monto incluye un
    margen para no sobreestimar, se ajusta al revisar la pieza y el anticipo del 50% se
    recalcula sobre el precio final.
  - **Para un precio justo, cuenta y agenda.** La misma nota enlaza a
    `login.html?next=cotizar.html` y al WhatsApp del taller con el texto de agendar una
    cotización. En el catálogo, "Precio fijo" pasa a "Precio publicado" para no prometer
    un monto cerrado antes de la revisión.
  - **El cálculo no se toca.** Las tarifas de `pricing.js` y `app.js` siguen iguales;
    el margen ya está dentro de las tarifas del taller. No se inventa un porcentaje
    nuevo ni se sube el precio para "cubrirse".
- Consecuencias:
  - El invitado ve precio y 2D sin cuenta, con una salida clara a la revisión humana.
  - El precio final y el anticipo quedan sujetos a la aprobación del maker, como ya
    ocurre con el diseño.
  - La nota usa el WhatsApp real del taller (`584245040671`), el mismo que ya estaba en
    la portada y en el botón de pedido.


## ADR-018 — Confirmación de correo, recuperación de clave y acceso con Google
- Fecha: 2026-12-06
- Estado: aceptada
- Contexto: el registro abría sesión de inmediato y no comprobaba que el correo fuera real.
  Eso permite cuentas con correos inventados y deja sin salida a quien olvida la clave.
  También se pidió entrar con Google sin exponer secretos ni confiar en datos del navegador.
- Decisión:
  - **El registro no abre sesión.** `POST /api/auth/registro` crea la cuenta con
    `email_verificado = false`, genera un token de un solo uso y envía un enlace a
    `verificar.html`. Solo al confirmar se crea la sesión. El login de una cuenta sin
    confirmar responde 403 con código `CORREO_SIN_VERIFICAR` (después de validar la clave,
    para no delatar cuentas).
  - **Los tokens no se guardan en claro.** La tabla `tokens_correo` almacena el SHA-256
    del token, su tipo (`verificar` o `recuperar`), la expiración y si ya se usó. La
    verificación vence en 24 horas y la recuperación en 1 hora. Se consumen dentro de una
    transacción: si el cambio falla, el token no se quema.
  - **Recuperar no revela si el correo existe.** `POST /api/auth/recuperar` y
    `POST /api/auth/reenviar-verificacion` responden siempre 200 con el mismo mensaje.
    Están limitados a 5 intentos cada 10 minutos por IP.
  - **Al restablecer se cierran las sesiones.** El cambio de clave actualiza el hash
    `scrypt` y borra todas las sesiones abiertas de esa cuenta.
  - **El correo sale del servidor.** `server/correo.js` soporta tres modos:
    `consola` (desarrollo: imprime el enlace en el log), `smtp` (nodemailer) y `resend`
    (API HTTP). Las credenciales viven en variables de entorno, nunca en el navegador.
    `APP_URL` arma los enlaces; en Render se usa `RENDER_EXTERNAL_URL` si falta.
  - **Google se valida en el servidor.** `POST /api/auth/google` recibe el `credential` de
    Google Identity Services y valida la firma RS256 contra el JWKS de Google, además de
    `aud`, `iss`, `exp` y `email_verified`. El correo y el nombre salen del token
    verificado, no de un campo del formulario.
  - **Las cuentas de Google quedan verificadas.** Se vinculan por `sub` o por correo
    (Google ya demostró que el correo es de esa persona), se guarda un hash aleatorio
    como clave y se pide teléfono y cédula en un paso de "completar perfil"
    (`PATCH /api/yo/perfil`). Mientras falten esos datos, `perfil_completo` es `false`
    y el frontend muestra el formulario antes de seguir.
  - **Las cuentas existentes no se rompen.** La migración marca como verificadas las
    cuentas que ya estaban (demo, seed y las creadas por el admin). El seed y el alta de
    usuarios desde el panel también nacen verificados.
- Consecuencias:
  - Un correo inventado ya no sirve para entrar; el enlace de confirmación es obligatorio.
  - El modo consola permite probar todo el flujo sin proveedor de correo: el enlace queda
    en `/tmp/opencode/kawa-api.log` (o el log del servicio).
  - Para producción faltan credenciales reales: SMTP de Gmail (contraseña de aplicación),
    Resend o el proveedor que se elija, y el Client ID de Google Cloud con los orígenes
    autorizados. Sin ellos, el correo sale por consola y el botón de Google no aparece.
  - La suite de API cubre registro sin sesión, bloqueo por correo sin confirmar, reenvío,
    recuperación, tokens inválidos, Google sin configurar y completar perfil.


## ADR-019 — Sección "Contáctanos" en la portada con enlaces pendientes
- Fecha: 2026-12-06
- Estado: aceptada
- Contexto: la portada no tenía un lugar claro para redes sociales ni datos de contacto.
  Los enlaces reales todavía no existen y no se deben inventar.
- Decisión:
  - Se agrega `#contacto` antes del cierre, con seis tarjetas (Instagram, Facebook,
    TikTok, YouTube, WhatsApp y correo), iconos SVG propios, un panel con dirección,
    horario y correo directo, y un botón para cotizar.
  - **Todo dato faltante queda como `####`** y cada enlace lleva `data-pendiente`.
    Mientras no se configuren, el clic no navega: no se manda al usuario a una URL falsa.
  - La sección usa las variables de tema (`--surface`, `--border`, `--fresh`) para verse
    bien en claro y oscuro, y pasa a una columna en móvil.
- Consecuencias:
  - Cambiar un enlace real es editar el `href` y quitar `data-pendiente`; no hay que tocar
    el diseño.
  - Quedan pendientes los datos reales del negocio (redes, dirección, horario y correo),
    igual que Maps y las fotos de KW-064.


## ADR-020 — Panel principal del cliente y retiro de "Volver al inicio"
- Fecha: 2026-12-06
- Estado: aceptada
- Contexto: el cliente entraba al cotizador y solo veía sus pedidos en una columna
  lateral. No tenía un lugar propio para seguir el estado, revisar el historial de cada
  pedido ni conversar con el operador. Además, varias pantallas del área del cliente
  mostraban "Volver al inicio", que competía con la marca y estorbaba en móvil.
- Decisión:
  - Se crea `cliente.html` como panel principal del cliente, con saludo, resumen de
    pedidos, filtros por etapa, tarjetas con línea de tiempo, historial desplegable,
    chat por pedido, atajo a WhatsApp y accesos a "agendar nuevo pedido" y cotizador.
  - Reutiliza los endpoints existentes (`GET /api/ordenes`, `GET /api/ordenes/:id`,
    `POST /api/ordenes/:id/mensajes`); no se agrega backend nuevo.
  - Tras iniciar sesión, el cliente va a `cliente.html` salvo que traiga un `next`
    explícito (por ejemplo `cotizar.html`). El staff sigue yendo a `taller.html`.
  - La confirmación de correo ofrece "Ir a mi panel" al cliente y "Ir al taller" al staff.
  - El nav del cotizador muestra "Mi panel" para clientes y "Panel del taller" para staff.
  - Se quita el enlace "Volver al inicio" de `login.html`, `cotizar.html` y
    `verificar.html`; la marca de cada pantalla sigue llevando a la portada.
  - Todo el texto que viene del servidor se pinta con `textContent`. El refresco
    automático (20 s) se pausa si la pestaña está oculta o hay foco en un chat, y los
    borradores se guardan en memoria para no perder lo escrito.
- Consecuencias:
  - El cliente tiene un solo lugar para seguimiento y contacto; el cotizador queda como
    herramienta de creación, no como panel.
  - No hay ruta nueva en la API ni migración de datos.
  - El chat por pedido sigue siendo el canal formal con el taller; WhatsApp queda como
    atajo para urgencias.

## ADR-021 — Los datos de entrega los pone el cliente y el despachador solo consulta
- Fecha: 2026-12-07
- Estado: aceptada. La parte del borrador quedó sustituida por ADR-022.
- Contexto: el despachador no tenía a quién ni dónde entregar porque el pedido no
  guardaba receptor ni dirección. Se probó un botón "Entrega" para que el taller los
  escribiera, pero eso duplicaba responsabilidades: el despachador podía inventar una
  dirección distinta a la que dio el cliente. Al mismo tiempo, el panel de admin todavía
  ofrecía cambiar el rol de un usuario, algo que se quería quitar.
- Decisión:
  - El cotizador pide **Nombre de quien recibe** y **Dirección de entrega**. Son
    obligatorios al confirmar el pedido y opcionales al guardar borrador.
  - Se guardan en la orden (`nombre_receptor`, `direccion_entrega`) al crearla. La API
    devuelve además el teléfono y la cédula del cliente (`left join usuarios`) para que
    el despachador lo contacte.
  - `POST /api/ordenes` rechaza con 400 cualquier pedido confirmado sin receptor o sin
    dirección; el estado `Borrador` sigue sin exigirlos.
  - El despachador solo ve pedidos en `Listo para Entrega`, `Enviado` o `Entregado`, y en
    cada fila consulta: receptor, pedido de quién es, teléfono, cédula, dirección,
    "Creado" y "Pasó a despacho" (la fecha del historial cuando entró a `Listo para
    Entrega`).
  - **No hay botón ni endpoint para que el taller edite la entrega.** Se elimina
    `PATCH /api/ordenes/:id/entrega` y los helpers `actualizarEntrega` de `api.js`,
    `datos.js` y `datos-fachada.js`. Si hay un error, se corrige por el chat del pedido o
    por WhatsApp.
  - El admin ya no cambia roles desde el panel: la columna `Rol` es texto plano.
    `PATCH /api/usuarios/:id/rol` sigue existiendo y protegido con `requireAdmin` para
    operaciones puntuales por API, pero sin interfaz.
- Consecuencias:
  - Un solo dueño del dato: el cliente. El despachador no puede inventar direcciones.
  - Los pedidos creados antes de este cambio muestran `#### (pendiente)` en la dirección
    hasta que el cliente la dé.
  - Cambiar un rol ya no se hace desde la interfaz; requiere llamar la API o tocar la base.

## ADR-022 — Retiro del borrador del cotizador y de los paneles
- Fecha: 2026-12-07
- Estado: aceptada
- Contexto: el borrador ("Guardar para después") confundía al cliente: dejaba pedidos
  a medias en su panel, con una nota pidiéndole confirmarlos desde el cotizador, y el
  botón quedaba al lado de "Confirmar Pedido". En la práctica nadie los retomaba y
  ensuciaban los paneles del taller y del admin. El flujo real es cotizar y confirmar;
  si el cliente no está listo, coordina por WhatsApp.
- Decisión:
  - Se elimina el botón **"Guardar para después"** de `cotizar.html` y la función
    `registrarOrden(estadoInicial)` queda como `registrarOrden()` sin estado.
  - Se retira `Borrador` de los estados válidos en `datos.js` (demo) y en
    `server/index.js` (API). `POST /api/ordenes` solo acepta
    `estado: 'Pendiente de Pago'` (o sin estado, que es el valor por defecto); cualquier
    otro devuelve 400.
  - Los paneles (`cliente.js`, `panel.js`) filtran cualquier pedido viejo en `Borrador`
    para no mostrarlo. Las filas existentes se conservan en la base: no se borran datos.
  - El `CHECK` de `db/schema.sql` mantiene `Borrador` porque hay filas históricas; no se
    fuerza una migración destructiva.
  - La entrega (ADR-021) sigue siendo obligatoria al confirmar; ya no hay un camino que
    la omita.
- Consecuencias:
  - Un solo camino para crear pedidos: confirmar con receptor y dirección.
  - Los pedidos guardados como borrador antes de este cambio dejan de aparecer en los
    paneles, pero siguen en PostgreSQL por si se necesitan.
  - `server/test-api.sh` cambia los casos de borrador por rechazos 400 y queda en
    **91 comprobaciones**.
