# Auditoría para entrega — rama `ver-2`

**Fecha:** 2026-12-01
**Alcance:** código heredado (`main@a8d2b`), 3 PDFs, cartel infográfico y portada nueva.
**Estado del inventario:** abierto. Que aparezca aquí no significa que esté resuelto.

Los IDs `KW-xxx` corresponden a `BACKLOG.md`. Las decisiones bloqueantes están en
`DECISIONES.md` (ADR-003, ADR-005, ADR-006).

---

## A. Incongruencias de especificación

| ID | Incongruencia | Consecuencia |
|---|---|---|
| I-01 | **Estados de orden**: SRS RF4 (`Pendiente de Pago`, `En Cola`, `Imprimiendo`, `Control de Calidad`, `Listo para Entrega`, `Enviado`) vs diagrama ER (`Presupuestada`, `Aprobada`, `En Producción`, `Terminada`, `En Despacho`, `Liquidada`) vs código (`Borrador`, `Presupuestada`) | No se puede modelar la tabla ni el timeline. **Bloqueante**, ADR-005 |
| I-02 | **Estados de máquina**: SRS RF5 (`Disponible`, `En Producción`, `Mantenimiento`, `Falla Tecnológica`) vs ER (`Libre`, `Ocupada`, `En Falla`) | Panel de taller inconsistente. ADR-005 |
| I-03 | **Autenticación**: PDFs hablan de usuario registrado/invitado y Supabase Auth; código usa cédula + clave propia en `localStorage` | Rompe RNF5 y el flujo de invitados. ADR-005 |
| I-04 | **RF1**: cartel = "la IA solo muestra imágenes en visor WebGL/Three.js"; SRS = modelo 3D manipulable; código = `.glb` con Hunyuan3D | Se está implementando la variante más costosa sin decidir. ADR-005 |
| I-05 | **Costeo**: RF2 exige volumen, gramos, horas de máquina, energía, desgaste y margen; `app.js:231` usa área × tarifa con mínimo $15 | Precio no trazable. KW-030 |
| I-06 | **Nombres de tablas**: Módulo I usa `bobinas_filamento`, `consumos_produccion`, `mantenimientos_maquina`; ER usa `inventario_materiales`, `gastos_produccion` | Dos modelos de datos incompatibles |
| I-07 | El código toca 3 tablas (`clientes`, `ordenes_trabajo`, `configuracion_api`); los PDFs describen 7 u 8 | Faltan S2 y S3 completos. KW-039 |
| I-08 | `calcularCotizacion()` devuelve string (`"45.00"`) y se inserta en `precio_total_usd`; el ER dice `decimal(10,2)` | Riesgo de casteo y comparación. KW-010 |
| I-09 | Login por cédula no aparece en ningún documento; los PDFs prevén invitado y registro | Flujo de alta inventado en el código |
| I-10 | Catálogo comercial incluye neón y PVC, pero RF2 define cotización por volumetría de modelo 3D | No hay regla de costeo para rotulación |
| I-11 | `taller.html` muestra #1042, Carlos Andrade y máquinas "Libre/Ocupada" como dato fijo | Panel mentiroso frente a RF5. KW-020 |
| I-12 | Se promete 50/50 en portada y SRS, pero no existe ningún registro de pago | Promesa comercial sin respaldo. KW-031 |

---

## B. Seguridad

| ID | Hallazgo | Ubicación / nota |
|---|---|---|
| S-01 | Tokens de OpenRouter y HuggingFace se leen desde el navegador con la anon key | `ai-3d.js:11-22`. KW-001 |
| S-02 | Anon key pública en repo público; RLS real **desconocida** | `supa.js:4`. KW-002/KW-006 |
| S-03 | `clientes` y `ordenes_trabajo` sin RLS verificada: posible fuga de cédulas y teléfonos | KW-002 |
| S-04 | Contraseñas en texto plano | `app.js:194` inserta `clave` tal cual. KW-003 |
| S-05 | Login compara `clave` con `.eq()` y trae `select('*')` | `app.js:184-186`. La clave viaja al cliente |
| S-06 | Rol admin tomado de `localStorage`, sin validación en servidor | `app.js:129-131`. KW-005 |
| S-07 | XSS almacenado por `innerHTML` con datos de BD | `app.js:142`, `486-487`, `506-514`. KW-004 |
| S-08 | Sesión sin expiración ni renovación | `kawa_user` vive forever en `localStorage` |
| S-09 | `taller.html` no valida sesión: con cambiar `localStorage` se entra | KW-005 |
| S-10 | Subida de imagen sin límite de tipo ni tamaño | `index.html` input `accept`, sin validación JS |
| S-11 | URL del modelo 3D se inyecta en `<model-viewer>` sin validar dominio | `app.js:400` |
| S-12 | CDNs sin SRI ni pinning completo | supabase-js, @gradio/client, model-viewer, Tailwind del cartel |
| S-13 | Sin Content-Security-Policy | Ninguna cabecera definida (GitHub Pages tampoco la fija) |
| S-14 | Sin límite de peticiones a IA: cualquiera puede quemar saldo | No hay rate limit ni captcha |
| S-15 | Errores de API con `console.error` de respuestas crudas | `ai-3d.js:108`, `180`, `223`, `255`, `275` |
| S-16 | **Los PDFs contienen cédulas de los integrantes y están en el repo público** | `docs/04-referencias/`. Decidir: anonimizar o no publicar |

---

## C. Validación

| ID | Hallazgo | Ubicación |
|---|---|---|
| V-01 | Cédula con `type="number"`: pierde ceros y se compara como texto | `index.html` / `app.js:174-185` |
| V-02 | Clave sin longitud mínima, sin confirmación | `app.js:175` |
| V-03 | Teléfono sin formato | `app.js:189-190` |
| V-04 | Nombre solo validado como "no vacío", sin longitud | `app.js:191` |
| V-05 | Medidas con `min="5"` solo en HTML; por consola se puede mandar 0 | `app.js:236-237` |
| V-06 | Cantidad: HTML permite negativos, JS los fuerza a 1 | `app.js:238` |
| V-07 | Prompt de IA sin límite de caracteres | `app.js:333` |
| V-08 | Archivo sin validación real (ver S-10) | `app.js:300-312` |
| V-09 | Precio lo calcula y envía el cliente: modificable desde DevTools | `app.js:424-440` |
| V-10 | Estado de orden es texto libre | `app.js:439` |
| V-11 | No se valida stock antes de confirmar pedido (RF6) | `registrarOrden()` |
| V-12 | No hay comprobantes de pago ni validación admin (RF3) | No existe |
| V-13 | Ninguna mutación se valida en servidor | Todas las escrituras son desde el navegador |
| V-14 | Tipo de producto desconocido cae silenciosamente a tarifa 0.04 | `app.js:265` |
| V-15 | Errores de APIs en inglés, sin mensajes consistentes al usuario | `ai-3d.js` varios `throw` |

---

## D. Integración y funcionalidades ausentes

| ID | Requisito | Estado real |
|---|---|---|
| N-01 | RF1 visor/IA | Parcial: imagen 2D + `.glb`; alcance sin decidir |
| N-02 | RF2 motor de costeo | **No existe**. KW-030 |
| N-03 | RF3 pagos Bs./USD | **No existe**. KW-031 |
| N-04 | RF3 comprobantes y aprobación admin | **No existe** |
| N-05 | RF4 timeline del cliente | Solo lista de pedidos. KW-032 |
| N-06 | RF5 registro y estados de máquinas | Texto hardcodeado. KW-033 |
| N-07 | RF5 colas y asignación de trabajo | **No existe** |
| N-08 | RF6 descuento automático de inventario | **No existe**. KW-034 |
| N-09 | RF7 alertas de stock mínimo | Texto hardcodeado. KW-034 |
| N-10 | RF8 despachos, guías y tracking | **No existe**. KW-035 |
| N-11 | RNF2 Supabase Auth | **No existe** |
| N-12 | RNF2 Storage para modelos 3D | Solo URL externa. KW-036 |
| N-13 | RNF2 Edge Functions / serverless | **No existe**; los tokens se leen en cliente |
| N-14 | RNF3 Realtime < 500 ms | **No existe**. KW-037 |
| N-15 | RNF4 responsive y gestos táctiles | CSS responsive presente; **sin probar en móvil**. KW-045 |
| N-16 | RNF6 módulos UI/API/estado | `app.js` sigue monolítico. KW-038 |
| N-17 | S2 odómetro, mantenimientos y mermas | **No existe** |
| N-18 | S3 rentabilidad cobrado vs costo real | **No existe** |
| N-19 | S2→S3: tres acciones atómicas al terminar | **No existe** |
| N-20 | Google Maps real (dirección + reseñas) | Búsqueda genérica; falta dato. KW-044 |
| N-21 | Galería con fotos/videos reales | 6 marcadores vacíos. KW-044 |
| N-22 | `taller.html` conectado a datos | Sin script y con IDs equivocados. KW-020 |
| N-23 | Flujo de invitado (cotizar sin cuenta) | IA sí, guardar orden no |
| N-24 | Tubería IA robusta (timeouts/reintentos) | Reintentos sí; costos, cuotas y modelos sin control |
| N-25 | Notificaciones al cliente por cambio de estado | No está en el SRS; valorar como mejora |

---

## E. Estructura, calidad y entrega

| ID | Hallazgo | Estado |
|---|---|---|
| Q-01 | `README.md` de la raíz dice solo `# kawaproyect3d` | Sin instrucciones de arranque |
| Q-02 | ADR-005 abierto con 4 decisiones bloqueantes | Sin cerrar |
| Q-03 | ADR-003: destino del repo (fork / transferir / descartar) | Sin definir |
| Q-04 | Fecha de entrega del proyecto | Desconocida |
| Q-05 | Pruebas unitarias / end-to-end | Ninguna |
| Q-06 | CI, lint o formateo | Ninguno |
| Q-07 | Configuración por entorno | URLs, keys, número y modelos hardcodeados |
| Q-08 | `.env.example` | No existe (sí hay `.gitignore` en `ver-2`) |
| Q-09 | Matriz de trazabilidad RF/RNF → código | Se agrega en la sección F de este documento |
| Q-10 | Manual de usuario y de despliegue | No existe |
| Q-11 | Respaldo de `ver-2` | Solo local; ningún remoto (ADR-003) |
| Q-12 | Accesibilidad de `cotizar.html` y `taller.html` | Sin revisar (la portada sí tiene base) |
| Q-13 | Diagramas UML de los PDFs vs código final | Divergentes; habrá que actualizarlos al entregar |
| Q-14 | Evidencia de funcionamiento (capturas del sistema) | No disponible aún |
| Q-15 | `taller.html:11` tiene CSS inválido (`var(--bg-base): #0a1110;`) | KW-024 |
| Q-16 | Licencia / propiedad del código heredado | Sin definir; viene de un compañero |

---

## F. Matriz de trazabilidad RF/RNF

| Req. | Estado | Referencia |
|---|---|---|
| RF1 Generación IA y visor | **Parcial** | N-01, I-04 |
| RF2 Cotización dinámica | **No** | N-02, I-05 |
| RF3 Pagos 50/50 y comprobantes | **No** | N-03, N-04, I-12 |
| RF4 Trazabilidad del cliente | **No** | N-05, I-01 |
| RF5 Control de maquinaria | **No** | N-06, N-07, I-02 |
| RF6 Inventario automatizado | **No** | N-08, V-11 |
| RF7 Alertas de stock | **No** | N-09 |
| RF8 Logística y despacho | **No** | N-10 |
| RNF1 Frontend liviano | **Sí** | Sin React/Angular/Vue; CSS inválido en `taller.html` |
| RNF2 Supabase + Storage + Edge | **Parcial** | N-11, N-12, N-13 |
| RNF3 Realtime < 500 ms | **No** | N-14 |
| RNF4 Responsive Mobile-First | **Parcial** | N-15 |
| RNF5 RLS por usuario | **No / sin verificar** | S-02, S-03 |
| RNF6 Modularidad ES6 | **No** | N-16 |

---

## G. Orden recomendado

### P0 — antes de cualquier demostración "de verdad"
1. Cerrar ADR-005 (estados, máquinas, auth y alcance de RF1).
2. Volcar el esquema real de Supabase y compararlo con el ER (KW-039).
3. RLS estricta y tokens fuera del navegador (KW-001, KW-002).
4. Supabase Auth + claves con hash (KW-003, KW-005).
5. Escapar salidas y eliminar XSS (KW-004).
6. Precio calculado en servidor y tipado correcto (KW-010).
7. Decidir qué hacer con las cédulas de los PDFs en un repo público (S-16).
8. Configurar la dirección real de Google Maps (KW-044).

### P1 — para cumplir el SRS
9. Motor de costeo (KW-030).
10. Pagos y comprobantes (KW-031).
11. Timeline del cliente (KW-032).
12. Panel de máquinas e inventario real (KW-033, KW-034).
13. Storage y Realtime (KW-036, KW-037).
14. Cablear o eliminar `taller.html` (KW-020).
15. Modularizar `app.js` (KW-038).
16. Logística y despacho (KW-035).

### P2 — cierre y presentación
17. Fotos/videos reales en la galería.
18. README raíz, manual y matriz de trazabilidad.
19. Pruebas, CI y accesibilidad.
20. Actualizar UML y decidir el destino del repo (ADR-003).

---

## Nota final

No se puede afirmar que el proyecto esté listo para entregar mientras ADR-005 siga abierta
y RLS no esté verificada. La portada nueva es presentable; el sistema todavía no.
