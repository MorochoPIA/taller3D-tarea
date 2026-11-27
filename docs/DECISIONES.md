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
