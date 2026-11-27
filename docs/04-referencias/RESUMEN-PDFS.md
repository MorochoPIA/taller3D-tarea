# Resumen de los 3 PDFs y el cartel entregados

Este archivo existe para **no volver a leer los PDFs**. Si necesitas el detalle, aquí está
la ruta exacta al archivo y al número de página. Los `.txt` al lado son el texto
extraído con `pdftotext -layout`; el OCR de los diagramas está en
`OCR-diagramas-MODULO-II.md`. El cartel (HTML) tiene su texto limpio en
`cartel_infografico.txt`.

## Ficha general

Los tres son trabajos de **Arquitecturas de Software**, UNELLEZ Barinas, VII semestre,
sección T01, docente **Ailicec Bolivar**. Integrantes (aparecen en los 3):

- **Arismendi Luigi** — 31.438.161
- **Andrade Carlos** — 30.099.859
- **Basto José** — 31.012.830

> Esto confirma los dos nombres que faltaban en el proyecto. La fecha de entrega sigue
> sin aparecer en ninguno de los tres documentos.

---

## PDF 1 — `Arquitectura de software-1.pdf` (20 oct 2026, 20 págs)

**Es la propuesta temprana**, todavía con mucho texto teórico de la materia.

Contenido útil:

| Págs. | Qué dice |
|---|---|
| 1-11 | Fundamentos de arquitectura (historia, estilos, ADL, MVC, diferencia arquitectura vs diseño) |
| 12-17 | **Propuesta del sistema** "Sistema Integral de Gestión de Producción, Costeo y Trazabilidad Operativa" |
| 18-19 | Flujo arquitectónico conceptual (5 pasos) y conclusión preliminar |
| 12, 18 | Dos imágenes: flujo S2→S3 y esquema de capas (Presentación / Lógica / Persistencia) |

Ideas clave de la propuesta:

- El problema: tres "islas desconectadas" — captación/cotización por WhatsApp, control
  físico de máquinas e insumos, y despacho/cierre contable sin enlace automático.
- Parque de impresoras citado: **Anycubic i3 Mega, Artillery Sidewinder X2, Creality Ender 3 V2**.
- Tres subsistemas:
  - **S1 — Demanda y Presupuestación**: recibe encargos, parametriza, dispara órdenes validadas.
  - **S2 — Planta y Materiales 3D**: estados de impresoras, inventario de filamentos,
    mantenimiento preventivo/correctivo, cálculo del costo real.
  - **S3 — Trazabilidad y Despacho**: consume el evento de fin de producción, reutiliza
    datos del cliente, gestiona entrega y liquida rentabilidad.
- Regla de integración S2→S3 (pág. 16): al pasar la orden a "Terminado" ocurren **tres
  acciones atómicas**: liberar máquina y sumar horas a su odómetro, descontar gramos
  reales del lote (incluyendo mermas), y crear el registro de despacho sin duplicar
  datos del cliente.
- Estilo arquitectónico elegido: **híbrido** — capas jerárquicas + cliente-servidor BaaS
  + repositorio relacional centralizado con RLS. MVC dentro del cliente.
- Stack: HTML5, CSS3 Grid/Flexbox, JS vanilla ES6+, Supabase (PostgREST, GoTrue,
  Realtime, supabase-js), PostgreSQL, GitHub + GitHub Pages.
- Tablas previstas: `usuarios`, `clientes`, `ordenes_trabajo`, `impresoras_3d`,
  `bobinas_filamento`, `consumos_produccion`, `mantenimientos_maquina`,
  `despachos_logistica`.

---

## PDF 2 — `Arquitectura de Software Modulo  II.pdf` (20 oct 2026, 13 págs)

**Es el de los diagramas.** Págs. 2-5 son teoría de LDA (Acme, AADL, Wright, UML, etc.)
y del pág. 6 al 13 vienen 12 diagramas.

Índice de diagramas (el OCR de cada uno está en `OCR-diagramas-MODULO-II.md`):

| Pág. | Diagrama |
|---|---|
| 6 | General de casos de uso (actores: invitado, registrado, admin, operador; API externa) |
| 7 | Tres casos de uso particulares: Cliente/Invitado, Administrador Maker, Operador |
| 8 | Actividades — ciclo completo |
| 9 | Clases |
| 10 | Secuencias |
| 11 | Estados de impresora 3D y de orden de trabajo |
| 12 | Despliegue (con API externa) y componentes |
| 13 | Entidad-Relación |

Lo que se lee en los casos de uso:

- **Cliente/Invitado**: ingresar parámetros y generar IA 3D, solicitar presupuesto,
  aceptar cotización y pagar anticipo, consultar avance.
- **Administrador**: verificar y aprobar órdenes, asignar orden a impresora libre,
  supervisar alertas de inventario, coordinar despacho, consultar rentabilidad final.
- **Operador**: cambiar máquina a ocupada, reportar falla correctiva, marcar impresión
  terminada, verificar descuento de material, ingresar gastos manuales.

Esquema ER que se alcanza a leer (OCR imperfecto, verificar en el PDF):

```text
ordenes_trabajo
  id_orden int, id_cliente int, id_impresora int,
  parametros_ia text,
  estado enum('Presupuestada','Aprobada','En Produccion','Terminada','En Despacho','Liquidada'),
  precio_total_usd decimal(10,2), fecha_creacion timestamp

impresoras_3d
  id_impresora int, modelo varchar(50), estado_actual enum('Libre','Ocupada','En Falla')

inventario_materiales
  id_material, tipo_material, gramos_filamento decimal(8,2),
  metros_neon decimal(8,2), cantidad_actual, unidad_medida, stock_minimo decimal(10,2)

gastos_produccion
  id_gasto, id_orden, gramos_filamento decimal(8,2),
  metros_neon decimal(8,2), costo_total_usd decimal(10,2)

pagos_recibidos
  id_pago, id_orden, metodo_pago varchar(50), monto decimal(10,2),
  moneda varchar(10), referencia varchar(100)

despachos
  id_despacho, id_orden, metodo_envio varchar(50),
  estado_logistica enum('Pendiente','En Ruta','Entregado'), fecha_entrega timestamp

clientes
  id_cliente int, nombre varchar(100), telefono, direccion, es_invitado bool
```

Despliegue: navegador → HTTPS → GitHub Pages; JSON → PostgREST → PostgreSQL;
API de modelado 3D como tercero. Componentes: frontend → Supabase client → endpoint
REST → accesos RLS → PostgreSQL.

---

## PDF 3 — `Arquitectura de Software Modulo  III (1).pdf` (10 nov 2026, 15 págs)

**Es el más concreto: el SRS.** Págs. 2-6 son teoría de métodos ágiles/heterodoxos
(XP, Scrum, Evo, Crystal, FDD, RUP, DSDM, ASD, Lean). A partir de la pág. 7 está el
**Especificación de Requisitos del Sistema (SRS)**.

### Requisitos Funcionales (págs. 10-14)

| RF | Requisito |
|---|---|
| RF1 | Generación asistida por IA y previsualización 3D manipulable (WebGL/Three.js), entrada por texto y por imagen 2D, usuarios registrados o invitados |
| RF2 | Motor algorítmico de cotización: analizar volumetría del archivo 3D, calcular peso por densidad del material y horas de máquina; desglosar material, energía, desgaste y margen |
| RF3 | Pagos multimoneda (Bs. y USD), 50% anticipo + 50% antes de entrega, carga de comprobantes y validación en panel admin |
| RF4 | Dashboard privado del cliente con línea de tiempo: Pendiente de Pago, En Cola, Imprimiendo, Control de Calidad, Listo para Entrega, Enviado |
| RF5 | Centro de control de hardware: registrar impresoras, estados en tiempo real (Disponible, En Producción, Mantenimiento, Falla Tecnológica) y colas de trabajo |
| RF6 | Descuento automático de inventario (gramos de filamento, metros de neón/resina) al confirmar fin de pieza |
| RF7 | Alertas de stock mínimo configurables por material y color |
| RF8 | Logística: pick-up, express urbano, envíos nacionales, guías de despacho y códigos de rastreo |

### Requisitos No Funcionales (págs. 14-15)

| RNF | Requisito |
|---|---|
| RNF1 | HTML5 semántico, CSS3 (glassmorphism/neumorphism), JavaScript Vanilla ES6+. **Prohibidos React/Angular/Vue** |
| RNF2 | Supabase + PostgreSQL, BaaS para auth, **Storage para archivos 3D** y funciones serverless |
| RNF3 | Cambios de estado en el panel con latencia **< 500 ms** usando Supabase Realtime |
| RNF4 | Responsive Mobile-First, gestos táctiles en el visor 3D |
| RNF5 | RLS estricto: cliente solo lee/escribe sus propios registros |
| RNF6 | Módulos ES6 nativos separando UI, conexión con APIs y estado global |

Perfiles de usuario (págs. 15-16): Cliente (registrado o invitado, nivel técnico bajo),
Operador de Taller (nivel medio), Administrador General (nivel medio-alto, analítico).

---

## El cartel — `cartel_infogr_fico_kawaproyects3d_2_l_minas_bond_eco_tech_claro.html`

Es una **infografía SRS en 2 láminas Bond**, hecha en HTML con Tailwind, Space Grotesk,
Inter y Lucide. Texto limpio en `cartel_infografico.txt`. Autores: José Basto, Luigi
Arismendi y Carlos Andrade; docente Ailicec Bolívar.

Contenido:

- Eslogan: **"Tú lo imaginas, nosotros lo creamos"**.
- Comparativa método tradicional vs KawaProyects3D (WhatsApp/Excel → visor 360°,
  cotización instantánea, trazabilidad, pago 50/50).
- Materiales sostenibles y tres aplicaciones: repuestos descontinuados, regalos/piezas
  únicas y prototipado rápido.
- Flujo del cliente en 6 pasos: exploración IA → personalización → presupuesto → pago
  50% → impresión/monitoreo → calidad y entrega con el 50% restante.
- RF1-RF8 y RNF1-RNF6 en versión resumida, y los 3 perfiles de usuario.
- Stack declarado: HTML5, CSS3, Vanilla JS ES6+, **Three.js**, Supabase PostgreSQL.

### Dato clave del cartel que cambia el alcance

RF1 se titula **"Galería & Visor de Referencia 3D"** y dice textualmente:

> "La IA solo muestra imágenes del modelo en un visor WebGL/Three.js."

O sea: el alcance académico parece conformarse con **imágenes de referencia mostradas en
un visor web**, no con generar un `.glb` real. El PDF Módulo III, en cambio, pide
"renderizar en pantalla un modelo tridimensional manipulable". El código actual implementa
la versión pesada (Hunyuan3D → `.glb` → model-viewer). Esto tiene que decidirse antes de
seguir invirtiendo en la tubería 3D (ver ADR-005).

RNF2 del cartel nombra explícitamente **Edge Functions**, además de Auth y Storage 3D.

---

## Choques detectados entre los PDFs y el código actual

Esto es lo importante para `ver-2`. La web hoy implementa **una parte de S1 y un panel
admin falso**; el resto del sistema documentado no existe.

| Documento dice | Código hoy | Consecuencia |
|---|---|---|
| RF2: cotizar por volumetría, gramos, horas de máquina, energía y desgaste | `app.js:231` cotiza área × tarifa con mínimo $15 | Falta el motor de costeo real |
| RF3: pagos Bs/USD, comprobantes, validación admin | No hay nada de pagos | Bloqueante para producción |
| RF4: 6 estados con línea de tiempo | Solo `Borrador` / `Presupuestada` | Falta trazabilidad |
| RF5: máquinas con 4 estados y colas | Lista hardcodeada en `app.js:517` | Panel decorativo |
| RF6/RF7: inventario y alertas | Texto hardcodeado en `app.js:530` | Sin descuentos reales |
| RF8: despachos y rastreo | No existe | Falta S3 completo |
| RNF2: Storage para modelos 3D | Solo se guarda una URL externa de HuggingFace | Modelos efímeros |
| RNF3: Realtime < 500 ms | No se usa Supabase Realtime | Panel no se actualiza solo |
| RNF5: RLS por usuario | Login con cédula/clave desde el cliente y `localStorage` | Ver KW-001 a KW-005 |
| RNF6: módulos separados | `app.js` de 545 líneas con todo mezclado | Hay que dividir |

### Conflicto interno entre documentos (hay que decidir)

- **Estados de orden**: el SRS (RF4) dice `Pendiente de Pago, En Cola, Imprimiendo,
  Control de Calidad, Listo para Entrega, Enviado`; el diagrama ER dice
  `Presupuestada, Aprobada, En Produccion, Terminada, En Despacho, Liquidada`.
  Son dos conjuntos distintos. El código usa `Borrador` y `Presupuestada`.
- **Estados de máquina**: el SRS (RF5) dice `Disponible, En Producción, Mantenimiento,
  Falla Tecnológica`; el diagrama ER dice `Libre, Ocupada, En Falla`.
- **Autenticación**: los PDFs hablan de usuario registrado/invitado y de Supabase Auth;
  el código usa cédula + clave propia y no permite invitados a cotizar ni a usar IA
  (sí permite usar la IA sin login, pero no guardar pedidos).
- **RF1**: el cartel reduce el visor a "imágenes del modelo en visor WebGL/Three.js";
  el SRS pide un modelo 3D manipulable; el código genera un `.glb` con Hunyuan3D.

Estos cuatro puntos tienen que resolverse en una ADR antes de tocar la base de datos.
