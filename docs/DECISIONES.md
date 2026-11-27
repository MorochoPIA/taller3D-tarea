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

## ADR-003 — Pendiente: cómo manejar issues viniendo de otro repo
- Fecha: 2026-11-27
- Estado: propuesta
- Contexto: el repo original es de un compañero (`KP3D23/kawaproyect3d`); los issues
  podrían ir allí, en un fork, o quedarse locales.
- Opciones:
  1. Fork propio + issues en el fork. Simple, pero el historial se separa del original.
  2. Transferir el repo a la cuenta del dueño y trabajar ahí. Conserva historial y issues.
  3. Mantener `BACKLOG.md` local y migrar a issues solo cuando el repo esté definido.
- Decisión: (por definir)
