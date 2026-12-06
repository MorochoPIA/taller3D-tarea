// =====================================================================
// Plantillas de correo (texto plano + HTML mínimo)
// =====================================================================
// El nombre del usuario se escapa antes de meterlo en HTML. Los enlaces
// son los únicos valores que se interpolan sin escapar porque los arma el
// servidor con encodeURIComponent sobre un token aleatorio.
// =====================================================================

const escapar = valor => String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const envolver = contenido => `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#0a1110;font-family:Arial,Helvetica,sans-serif;color:#e7efeb;">
  <div style="max-width:520px;margin:0 auto;background:#0d1715;border:1px solid #2c453c;border-radius:16px;padding:28px;">
    <p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#95baaa;">KawaProyects3D</p>
    ${contenido}
    <hr style="border:none;border-top:1px solid #2c453c;margin:26px 0 16px;">
    <p style="margin:0;font-size:12px;line-height:1.5;color:#94a39c;">Tú lo imaginas, nosotros lo creamos. Barinas, Venezuela.</p>
  </div>
</body>
</html>`;

const boton = (enlace, etiqueta) => `
    <p style="margin:0 0 22px;">
      <a href="${enlace}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:#95baaa;color:#08110d;font-weight:bold;text-decoration:none;">${etiqueta}</a>
    </p>
    <p style="margin:0 0 8px;font-size:13px;color:#94a39c;">Si el botón no abre, copia este enlace en tu navegador:</p>
    <p style="margin:0 0 20px;font-size:12px;word-break:break-all;color:#95baaa;">${enlace}</p>`;

export const texto = {
    confirmacion: ({ nombre, enlace }) => `Hola, ${nombre}:

Gracias por crear tu cuenta en KawaProyects3D.

Para activarla, abre este enlace (vence en 24 horas):
${enlace}

Si no fuiste tú, ignora este correo: la cuenta no se activará.

KawaProyects3D — Tú lo imaginas, nosotros lo creamos.`,

    recuperacion: ({ nombre, enlace }) => `Hola, ${nombre}:

Pediste restablecer la clave de tu cuenta en KawaProyects3D.

Abre este enlace (vence en 1 hora):
${enlace}

Si no pediste el cambio, ignora este correo: tu clave actual sigue igual.

KawaProyects3D — Tú lo imaginas, nosotros lo creamos.`
};

export const html = {
    confirmacion: ({ nombre, enlace }) => envolver(`
    <h1 style="margin:0 0 14px;font-size:22px;color:#f8fafc;">Confirma tu cuenta</h1>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#dbe7e1;">Hola, ${escapar(nombre)}. Gracias por crear tu cuenta en KawaProyects3D. Solo falta un paso.</p>
    ${boton(enlace, 'Confirmar mi cuenta')}
    <p style="margin:0;font-size:13px;line-height:1.6;color:#94a39c;">El enlace vence en 24 horas. Si no fuiste tú, ignora este correo: la cuenta no se activará.</p>`),

    recuperacion: ({ nombre, enlace }) => envolver(`
    <h1 style="margin:0 0 14px;font-size:22px;color:#f8fafc;">Restablece tu clave</h1>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#dbe7e1;">Hola, ${escapar(nombre)}. Pediste cambiar la clave de tu cuenta en KawaProyects3D.</p>
    ${boton(enlace, 'Crear una clave nueva')}
    <p style="margin:0;font-size:13px;line-height:1.6;color:#94a39c;">El enlace vence en 1 hora. Si no pediste el cambio, ignora este correo: tu clave actual sigue igual.</p>`)
};
