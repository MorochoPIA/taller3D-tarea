// =====================================================================
// KawaProyects3D — validación del ID token de Google
// =====================================================================
// El navegador obtiene un `credential` (JWT firmado por Google) con Google
// Identity Services. Aquí se valida la firma RS256 contra las llaves
// públicas de Google y se revisan emisor, audiencia y expiración.
//
// Nunca se confía en el correo que manda el navegador: el correo sale del
// token ya verificado. Así nadie puede hacerse pasar por otra persona.
// =====================================================================

import { createPublicKey, verify as verificarFirma } from 'node:crypto';

const URL_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const EMISORES = ['accounts.google.com', 'https://accounts.google.com'];

let cache = { llaves: null, vence: 0 };

export function googleHabilitado() {
    return Boolean(process.env.GOOGLE_CLIENT_ID);
}

export function googleClientId() {
    return process.env.GOOGLE_CLIENT_ID || '';
}

function errorGoogle(mensaje, codigo = 'GOOGLE_TOKEN_INVALIDO', status = 401) {
    const error = new Error(mensaje);
    error.status = status;
    error.codigo = codigo;
    return error;
}

function decodificarJson(base64url) {
    return JSON.parse(Buffer.from(base64url, 'base64url').toString('utf8'));
}

async function llavesGoogle() {
    if (cache.llaves && cache.vence > Date.now()) return cache.llaves;

    const respuesta = await fetch(URL_CERTS, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8000)
    });
    if (!respuesta.ok) {
        throw errorGoogle('No se pudieron consultar las llaves de Google.', 'GOOGLE_NO_DISPONIBLE', 503);
    }
    const datos = await respuesta.json();
    if (!Array.isArray(datos?.keys) || !datos.keys.length) {
        throw errorGoogle('Google devolvió una respuesta inesperada.', 'GOOGLE_NO_DISPONIBLE', 503);
    }

    // Cache-Control suele traer max-age=...; si no, una hora.
    const control = respuesta.headers.get('cache-control') || '';
    const coincidencia = control.match(/max-age=(\d+)/i);
    const segundos = coincidencia ? Number(coincidencia[1]) : 3600;
    cache = {
        llaves: datos.keys,
        vence: Date.now() + Math.max(60, Math.min(segundos, 86400)) * 1000
    };
    return cache.llaves;
}

/**
 * Valida el ID token y devuelve los datos útiles del usuario.
 * @param {string} credential JWT que entrega Google Identity Services.
 */
export async function validarIdToken(credential) {
    if (!googleHabilitado()) {
        throw errorGoogle('El acceso con Google no está configurado.', 'GOOGLE_NO_CONFIGURADO', 503);
    }

    const partes = String(credential || '').split('.');
    if (partes.length !== 3) throw errorGoogle('Token de Google mal formado.');

    const [cabeceraB64, cuerpoB64, firmaB64] = partes;
    let cabecera;
    let cuerpo;
    try {
        cabecera = decodificarJson(cabeceraB64);
        cuerpo = decodificarJson(cuerpoB64);
    } catch {
        throw errorGoogle('Token de Google ilegible.');
    }

    if (cabecera.alg !== 'RS256' || !cabecera.kid) {
        throw errorGoogle('Algoritmo de firma no permitido.');
    }

    const llaves = await llavesGoogle();
    const jwk = llaves.find(llave => llave.kid === cabecera.kid);
    if (!jwk) {
        // La llave pudo rotar: se descarta la caché y se reintenta una vez.
        cache = { llaves: null, vence: 0 };
        const frescas = await llavesGoogle();
        const nueva = frescas.find(llave => llave.kid === cabecera.kid);
        if (!nueva) throw errorGoogle('Google no reconoce la firma del token.');
        return validarConLlave(nueva, partes, cuerpo);
    }

    return validarConLlave(jwk, partes, cuerpo);
}

function validarConLlave(jwk, partes, cuerpo) {
    const [cabeceraB64, cuerpoB64, firmaB64] = partes;

    let firmaOk = false;
    try {
        const llave = createPublicKey({ key: jwk, format: 'jwk' });
        firmaOk = verificarFirma(
            'RSA-SHA256',
            Buffer.from(`${cabeceraB64}.${cuerpoB64}`),
            llave,
            Buffer.from(firmaB64, 'base64url')
        );
    } catch {
        firmaOk = false;
    }
    if (!firmaOk) throw errorGoogle('La firma del token de Google no es válida.');

    if (!EMISORES.includes(cuerpo.iss)) {
        throw errorGoogle('El token no lo emitió Google.');
    }
    if (String(cuerpo.aud) !== googleClientId()) {
        throw errorGoogle('El token es para otra aplicación.');
    }

    const ahora = Math.floor(Date.now() / 1000);
    if (typeof cuerpo.exp !== 'number' || cuerpo.exp <= ahora) {
        throw errorGoogle('El token de Google está vencido.');
    }
    if (typeof cuerpo.iat === 'number' && cuerpo.iat > ahora + 120) {
        throw errorGoogle('El token de Google tiene una fecha futura.');
    }

    const verificado = cuerpo.email_verified === true || cuerpo.email_verified === 'true';
    if (!verificado || !cuerpo.email) {
        throw errorGoogle('La cuenta de Google no tiene un correo verificado.');
    }

    return {
        sub: String(cuerpo.sub || ''),
        email: String(cuerpo.email).trim().toLowerCase(),
        nombre: String(cuerpo.name || cuerpo.given_name || '').trim(),
        foto: String(cuerpo.picture || '')
    };
}
