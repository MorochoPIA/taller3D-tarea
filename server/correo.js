// =====================================================================
// KawaProyects3D — envío de correo (confirmación y recuperación)
// =====================================================================
// Tres modos, elegidos por variables de entorno:
//
//   CORREO_MODO=consola   (por defecto) imprime el enlace en el log.
//   CORREO_MODO=smtp      usa SMTP (Gmail, Zoho, el proveedor que sea).
//   CORREO_MODO=resend    usa la API HTTP de Resend.
//
// Si CORREO_MODO no está definido se deduce: Resend si hay
// RESEND_API_KEY; SMTP si hay SMTP_HOST; consola en cualquier otro caso.
//
// Las plantillas son texto plano y HTML sencillo. Nada de datos del
// usuario sin escapar: el nombre viene del formulario de registro.
// =====================================================================

import { texto, html } from './correo-plantillas.js';

const MODO_VALIDO = ['consola', 'smtp', 'resend'];

function modoCorreo() {
    const pedido = String(process.env.CORREO_MODO || '').trim().toLowerCase();
    if (MODO_VALIDO.includes(pedido)) return pedido;
    if (process.env.RESEND_API_KEY) return 'resend';
    if (process.env.SMTP_HOST) return 'smtp';
    return 'consola';
}

export function remitente() {
    return process.env.CORREO_REMITENTE
        || 'KawaProyects3D <no-reply@kawaproyect3d.local>';
}

/** Estado público (sin secretos) para que el frontend sepa qué mostrar. */
export function estadoCorreo() {
    const modo = modoCorreo();
    return {
        modo,
        configurado: modo !== 'consola',
        remitente: remitente()
    };
}

let transporte = null;

async function transporteSmtp() {
    if (transporte) return transporte;
    const { default: nodemailer } = await import('nodemailer');
    const puerto = Number(process.env.SMTP_PORT || 587);
    transporte = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: puerto,
        secure: process.env.SMTP_SEGURO === '1' || puerto === 465,
        auth: process.env.SMTP_USER
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
            : undefined
    });
    return transporte;
}

async function enviarResend({ para, asunto, texto: cuerpoTexto, html: cuerpoHtml }) {
    const respuesta = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'content-type': 'application/json'
        },
        body: JSON.stringify({
            from: remitente(),
            to: [para],
            subject: asunto,
            text: cuerpoTexto,
            html: cuerpoHtml
        }),
        signal: AbortSignal.timeout(15000)
    });
    if (!respuesta.ok) {
        const detalle = await respuesta.text().catch(() => '');
        throw new Error(`Resend respondió ${respuesta.status}: ${detalle.slice(0, 200)}`);
    }
}

/**
 * Envía un correo. En modo consola no sale de la máquina: deja el asunto
 * y el cuerpo en el log, con el enlace bien visible para probar.
 */
export async function enviarCorreo({ para, asunto, texto: cuerpoTexto, html: cuerpoHtml }) {
    const modo = modoCorreo();

    if (modo === 'consola') {
        console.log(`[correo:consola] Para: ${para}`);
        console.log(`[correo:consola] Asunto: ${asunto}`);
        for (const linea of String(cuerpoTexto).split('\n')) {
            console.log(`[correo:consola] ${linea}`);
        }
        return { modo, enviado: true };
    }

    if (modo === 'resend') {
        await enviarResend({ para, asunto, texto: cuerpoTexto, html: cuerpoHtml });
        return { modo, enviado: true };
    }

    const smtp = await transporteSmtp();
    await smtp.sendMail({
        from: remitente(),
        to: para,
        subject: asunto,
        text: cuerpoTexto,
        html: cuerpoHtml
    });
    return { modo, enviado: true };
}

export async function enviarVerificacion({ usuario, enlace }) {
    const nombre = usuario.nombre || 'vecino';
    return enviarCorreo({
        para: usuario.email,
        asunto: 'Confirma tu cuenta en KawaProyects3D',
        texto: texto.confirmacion({ nombre, enlace }),
        html: html.confirmacion({ nombre, enlace })
    });
}

export async function enviarRecuperacion({ usuario, enlace }) {
    const nombre = usuario.nombre || 'vecino';
    return enviarCorreo({
        para: usuario.email,
        asunto: 'Recupera tu clave de KawaProyects3D',
        texto: texto.recuperacion({ nombre, enlace }),
        html: html.recuperacion({ nombre, enlace })
    });
}
