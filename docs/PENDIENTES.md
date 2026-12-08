# Pendientes de KawaProyects3D

Lista de lo que queda por hacer o por decidir. Se actualiza a mano. Cuando pidas
"los pendientes", esta es la lista que se responde.

Última actualización: 2026-12-08

## Configuración externa (necesita credenciales o cuentas del dueño)

- [ ] **Acceso con Google (KW-070).** Crear el Client ID de OAuth tipo "Aplicación web"
  en Google Cloud, autorizar los orígenes `http://127.0.0.1:3000`,
  `http://localhost:3000` y el dominio de Render, y cargar `GOOGLE_CLIENT_ID` en `.env`.
  Reiniciar y probar. Si la pantalla de consentimiento queda en *Testing*, agregar los
  correos como usuarios de prueba. Mientras falte, el botón no aparece (es a propósito).
- [ ] **Correo real de confirmación y recuperación (KW-069).** Elegir Gmail SMTP
  (contraseña de aplicación, no la clave normal) o Resend. Cargar `CORREO_MODO`,
  `CORREO_REMITENTE`, `APP_URL` y `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` o `RESEND_API_KEY`.
  Probar registro, confirmación y recuperación con un correo real.
- [ ] **Claves de IA.** `GEMINI_API_KEY` y `HF_TOKEN` siguen vacías: sin ellas no se
  puede probar la generación real de imagen 2D ni el modelo 3D.

## Datos reales del negocio (marcados con `####`)

- [ ] **Redes sociales y contacto (KW-071).** Instagram, Facebook, TikTok, YouTube,
  WhatsApp, correo directo, dirección y horario. Reemplazar cada `href="####"` y el
  texto `####` en la sección `#contacto` de `index.html`, y quitar `data-pendiente`.
- [ ] **Google Maps y reseñas (KW-064).** Enlace real del perfil de Google para el mapa
  de la portada.
- [ ] **Fotos y videos reales.** Colocarlos en `assets/trabajos/` con los nombres que
  indica `assets/README.md`; la galería los toma sola.
- [ ] **Tarifas definitivas, formas de pago y cédulas.** Confirmar precios del catálogo,
  datos de pago y datos fiscales. Hoy son aproximados y salen a revisión humana.

## Funcionalidad pendiente o por decidir

- [ ] **Dashboard de operador y despachador.** Quedó para después por decisión propia;
  hoy esos roles usan el panel del taller, pero falta su vista propia.
- [ ] **Aviso visible de "Google pendiente" en `login.html`.** Opcional: mostrar un aviso
  en vez de que el botón simplemente no aparezca. No se ha decidido.
- [ ] **Pedidos viejos sin datos de entrega.** Los que se crearon antes del ADR-021 no
  tienen receptor ni dirección. Si alguno llega a `Listo para Entrega`, hay que pedírselos
  al cliente por chat o WhatsApp: el despachador ya no edita esos campos.
- [ ] **Cambio de rol fuera de la interfaz.** El admin ya no cambia roles desde el panel.
  Si hace falta, se usa `PATCH /api/usuarios/:id/rol` o SQL. Decidir si se deja así.

## Despliegue y entrega

- [ ] **Autorizar el `push` y subir el repo.** ADR-003 lo prohíbe por ahora. Definir el
  repositorio destino y la fecha de entrega.
- [ ] **Render:** cargar las variables nuevas (`APP_URL`, correo, `GOOGLE_CLIENT_ID`) y
  verificar `https://<servicio>.onrender.com/api/salud`.
- [ ] **Respaldo de Render Free (KW-057).** Postgres Free expira a los 30 días y no tiene
  backups: hacer `pg_dump` y decidir si se paga el plan o se migra la base.
- [ ] **Rate limit distribuido y CSP (KW-058/KW-072).** Solo si se escala o antes de
  producción formal.

## Referencias

- Decisiones: `docs/DECISIONES.md` (ADR-018 a ADR-022).
- Backlog técnico: `docs/BACKLOG.md` (KW-056, KW-073, KW-074 y KW-075 hechos;
  KW-069 a KW-072 abiertos).
- Variables: `.env.example`.
