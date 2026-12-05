# 03 — Calidad: validación, seguridad e integridad

Tres frentes separados. Cada hallazgo aquí debe convertirse en un `KW-xxx` del BACKLOG.

---

## 1. Validación (¿el dato que entra es correcto?)

### Hoy no se valida casi nada

| Dato | Dónde | Problema |
|---|---|---|
| Cédula | `index.html:460` + `app.js:174` | `input type="number"` pierde ceros a la izquierda; se compara como texto contra la columna |
| Clave | `app.js:175` | Sin longitud mínima, sin confirmación, sin medidor |
| Nombre / teléfono | `app.js:189-191` | Solo se exige que el nombre no esté vacío; el teléfono es libre |
| Medidas | `app.js:236-237` | `min="5"` en HTML, pero nada impide enviar 0 por consola |
| Cantidad | `app.js:238` | Se fuerza a ≥1 en JS, pero el HTML permite negativos |
| Prompt IA | `app.js:333` | Sin límite de longitud |

### Regla propuesta

Validar **dos veces**: en el navegador (UX) y en la base de datos (verdad).
En Postgres: `CHECK`, `NOT NULL`, `UNIQUE` y tipos correctos.
Nunca confiar en el `min`/`max` de un `<input>`.

---

## 2. Seguridad (¿quién puede hacer qué?)

### Hallazgos confirmados

- **Tokens de IA legibles por cualquiera.** `ai-3d.js:11` lee `configuracion_api` con la
  anon key. Si RLS permite `SELECT` a `anon`, cualquier visitante se lleva las llaves de
  OpenRouter y HuggingFace.
  → **Resuelto en `ver-2` (ADR-016, KW-054):** la IA pasa por `/api/ia/...` y las claves
  viven en el servidor. Este hallazgo se conserva como historia de la auditoría.
- **Claves de clientes en texto plano** y comparadas con `.eq('clave', clave)`
  (`app.js:184-186`).
- **Rol admin falsificable.** `app.js:129-131` confía en `localStorage`; no hay sesión real.
- **XSS almacenado.** `app.js:142`, `486-487`, `506-514` interpolan datos de la BD en
  `innerHTML` sin escapar. Un cliente puede inyectar script en el panel del admin.
- **`configuracion_api` en el cliente**: aunque se arregle RLS, el diseño sigue expuesto;
  la IA debe pasar por una función del servidor (Supabase Edge Function).

### Reglas mínimas antes de producción

1. RLS activo y probado en **todas** las tablas, sin excepciones.
2. `configuracion_api`: cero permisos para `anon` y `authenticated`.
3. Contraseñas con hash (bcrypt/argon2) o migrar a Supabase Auth.
4. Escapar toda salida dinámica (`textContent` > `innerHTML`).
5. Secretos nunca en el repo, ni siquiera "publishable" si dan acceso a datos sensibles.

---

## 3. Integridad (¿los datos siguen siendo coherentes?)

### Hallazgos confirmados

- **Precio guardado como texto.** `calcularCotizacion()` retorna `"45.00"` (string) y se
  inserta en `precio_total_usd` (`app.js:424,438`). Si la columna es `numeric`, depende
  del cast de Postgres. Debe ser `number` y la columna `numeric(10,2)`.
- **Total recalculado en el cliente.** Un usuario puede alterar el precio desde la consola
  antes de guardar. El precio final debe recalcularse en el servidor.
- **`parametros_ia` mezcla todo**: cantidad, medidas y notas en un solo texto libre
  (`app.js:430`). Imposible consultar o validar por separado.
- **Estados sin control.** `Borrador` y `Presupuestada` son textos libres; no hay
  transiciones válidas ni auditoría de cambios.
- **`url_modelo_glb` puede ser `null`** y no hay campo que diga si el diseño fue aprobado.
- **Referencia a `usuarioActual.id_cliente`** asumida; no se valida que exista.

### Reglas mínimas

1. Tipos correctos en la BD: `numeric` para dinero, `integer` para cédula si aplica,
   `enum` o `CHECK` para estados.
2. Un solo responsable del precio: el servidor.
3. Campos separados (`ancho_cm`, `alto_cm`, `cantidad`) en vez de texto concatenado.
4. Historial de cambios de estado en una tabla aparte.

---

## Criterios formales que exigen los PDFs

| RNF | Criterio verificable |
|---|---|
| RNF1 | Cero frameworks pesados en el frontend (React/Angular/Vue) |
| RNF2 | Modelos 3D en Supabase Storage, auth y funciones serverless en Supabase |
| RNF3 | Cambio de estado visible en el panel en **< 500 ms** con Realtime |
| RNF4 | Mobile-First; visor 3D responde a pinch-to-zoom y arrastre con un dedo |
| RNF5 | RLS: un cliente solo ve/escribe **sus** registros; probado con dos cuentas |
| RNF6 | Módulos ES6 separando UI / APIs / estado global |

Además, RF6 y RF7 exigen comprobar que al marcar una pieza terminada se descuentan los
gramos/metros exactos y salta la alerta si el stock baja del umbral. RF3 exige que un
comprobante de pago subido por el cliente solo sea aprobado por el admin.

## Checklist de aceptación

- [ ] Todas las tablas con RLS probada desde `anon` y con dos cuentas de cliente
- [ ] Login que no expone claves
- [ ] Precio calculado en servidor (RF2: material + energía + desgaste + margen)
- [ ] Cero `innerHTML` con datos de usuario
- [ ] `taller.html` funcional o eliminado
- [ ] Latencia del panel medida (< 500 ms)
- [ ] Probado en móvil con gestos táctiles
- [ ] Flujo completo probado: cotizar → pagar → producir → descontar stock → despachar
