# 01 — Producto

Qué vende KawaProyects3D y bajo qué reglas.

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
