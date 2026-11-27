# 01 — Producto

Qué vende KawaProyects3D y bajo qué reglas.

## Fuente oficial

Los PDFs entregados (resumen en `../04-referencias/RESUMEN-PDFS.md`) son la guía:

- **Subsistemas**: S1 Demanda y Presupuestación → S2 Planta y Materiales → S3 Trazabilidad
  y Despacho. Ninguna máquina ni material se compromete sin una orden validada en S1.
- **Promesa al cliente** (SRS págs. 7-9): cotización instantánea y desglosada, visor 3D
  rotatable antes de pagar, trazabilidad en tiempo real y pago fraccionado 50/50.
- **Casos de uso del cliente** (Módulo II, pág. 7): generar IA 3D, pedir presupuesto,
  aceptar cotización y pagar anticipo, consultar avance de la orden.
- **8 requisitos funcionales** (RF1-RF8) y **6 no funcionales** (RNF1-RNF6) listados en
  el resumen de PDFs. Todo lo que falte en el código se mide contra esa lista.

## Qué debe quedar documentado aquí

- **Catálogo**: cada tipo de producto con su descripción comercial y qué incluye.
  Hoy el código maneja: `letrero_neon`, `letrero_pvc`, `letrero_3d`, `llavero`,
  `figura`, `reconocimiento_3d`, `reconocimiento_2d`.
- **Tarifas**: precio por área, precio fijo por unidad, mínimos y descuentos por volumen.
  Hoy están hardcodeadas en `app.js:20-27` y `app.js:244-269`. Deben salir de código.
- **Condiciones**: anticipo (hoy 50%), tiempo de entrega, formas de pago
  (Pago Móvil, Zelle, USDT, efectivo), política de cambios y devoluciones.
- **Flujo del cliente**: cotizar → guardar borrador → confirmar → pagar anticipo →
  aprobar diseño 2D → generar 3D → producir → entregar.
- **Reglas de negocio verificables**: "el precio nunca baja del mínimo operativo",
  "el precio mostrado es estimado y se confirma al aprobar diseño", etc.

## Regla

Si un precio o condición cambia, cambia aquí **y** en el código, en el mismo commit.

## Pendiente de definir con el dueño

- [ ] Tarifas por gramo/material y por hora de máquina (RF2 pide costeo por volumetría;
      el código hoy cotiza por área)
- [ ] Precio de energía y depreciación por hora
- [ ] Modalidades de despacho y costos (RF8: pick-up, express urbano, envíos nacionales)
- [ ] Umbrales de stock mínimo por material/color (RF7)
- [ ] **Cuál conjunto de estados de orden manda**: el del SRS o el del diagrama ER
      (ver ADR-005)
