# Documentación — KawaProyects3D (ver-2)

Esta carpeta es el **contexto oficial del proyecto**. Antes de tocar código se lee esto.
Si algo aquí contradice al código, gana este documento y el código se corrige.

## Regla de uso

1. Todo material nuevo (PDFs, capturas, chats del compañero, notas de reunión) entra en
   `04-referencias/` o en la carpeta temática que corresponda. **No se borra nada.**
2. Cada decisión técnica relevante queda escrita en `DECISIONES.md` con fecha y motivo.
3. Cada tarea pendiente entra en `BACKLOG.md`. Cuando el repo lo permita, se migra a
   GitHub Issues con el mismo ID (`KW-001`, `KW-002`, ...).
4. Los documentos que yo genere (auditorías, esquemas SQL, planes) también viven aquí,
   no en la raíz del repo.

## Estructura

| Carpeta / archivo | Qué va aquí |
|---|---|
| `01-producto/` | Qué vende el taller, catálogo, precios, reglas de negocio, flujo del cliente |
| `02-tecnico/` | Arquitectura, stack, esquema de base de datos, contratos de API |
| `03-calidad/` | Validación, seguridad, integridad de datos, checklist de pruebas |
| `04-referencias/` | Material crudo: capturas, PDFs, mensajes, versiones anteriores |
| `04-referencias/RESUMEN-PDFS.md` | **Leer esto primero**: síntesis de los 3 PDFs del proyecto y choques con el código |
| `04-referencias/OCR-diagramas-MODULO-II.md` | OCR de los 12 diagramas, para no reabrir el PDF |
| `04-referencias/cartel_infografico.txt` | Texto limpio del cartel SRS (era HTML, no PDF) |
| `BACKLOG.md` | Tareas e incidencias numeradas (futuras issues) |
| `DECISIONES.md` | Registro de decisiones de arquitectura (ADR ligero) |

Los PDFs también tienen su texto extraído en `.txt` al lado, generado con
`pdftotext -layout`. Regla: se lee el `.md` resumido; el PDF se abre solo si el resumo
no basta.

## Estado

- Rama de trabajo: `ver-2` (creada desde `main` sincronizado con `origin/main`).
- **Trabajo solo local:** sin `push`, sin issues y sin tocar el remoto (ver ADR-003).
  El remoto `origin/main` queda como respaldo del estado heredado.
- El proyecto viene del repo de un compañero: `https://github.com/KP3D23/kawaproyect3d`.
- Origen del código revisado: commit `a8d2b` de `main`.
- **Demo local (ADR-008):** con Supabase caído, `datos.js` guarda todo en el navegador.
  Cuentas (`@kawa.local`): `admin` / `admin123`, `operador` / `operador123`,
  `despachador` / `despacho123`, `cliente` / `cliente123`. Cada pestaña mantiene su
  sesión, así que se puede abrir cliente y admin a la vez en el mismo navegador.
- **Base definitiva (ADR-009):** PostgreSQL propio + API Node/Express en `server/`.
  Probada en local (`npm run test:api`, 87 comprobaciones) y lista para Render
  (`render.yaml`). Guía: `02-tecnico/POSTGRES-RENDER.md`.
- **Frontend conectado con retroceso (ADR-011):** `app.js` y `panel.js` usan fachadas
  asíncronas que eligen API o `localStorage`. Si `GET /api/salud` responde, se trabaja
  contra PostgreSQL; si no, la demo sigue igual. Se fuerza con `?datos=api` o
  `?datos=local` (y `?api=<origen>` para otro despliegue). Una píldora abajo a la derecha
  indica "● PostgreSQL" o "● Local (demo)". Los datos de un modo no se mezclan con el otro.
- **IA:** texto gratis, imágenes de pago y 3D limitado a ~5 modelos/día en Hugging Face
  gratis. Detalle y claves en `02-tecnico/IA-GEMINI.md`.

## Contenido pendiente de llenar por el dueño

- [x] `04-referencias/`: 3 PDFs + cartel infográfico HTML, con resumen, OCR y texto limpio
- [x] Integrantes: Luigi Arismendi, Carlos Andrade y José Basto (según los PDFs y el cartel)
- [ ] `01-producto/`: tarifas definitivas y condiciones de pago y entrega
- [x] `02-tecnico/`: esquema de la base definitiva en `db/schema.sql` (PostgreSQL)
- [ ] `03-calidad/`: criterios de aceptación por módulo
- [ ] Fecha de entrega del proyecto
- [ ] Resolver los 4 conflictos de especificación (ver ADR-005)
