// ============================================================
// IA DEL COTIZADOR — puente hacia el backend
// ============================================================
// Las claves de Gemini y Hugging Face viven en el servidor. Este módulo
// solo pide trabajo a `/api/ia/...` y recibe la imagen o el `.glb`.
//
// Flujo del invitado:
//   1. Escribe su idea o sube un logo.
//   2. Genera el diseño 2D (la opción más barata, sin cuenta).
//   3. Si quiere el modelo 3D, el cotizador le pide registrarse o entrar.
//
// Si la API no está disponible (demo local), se avisa claro en vez de
// quedarse cargando. Ver ADR-016.

import { apiBase, detectarModo } from './config.js';
import { leerToken } from './api.js';

const MAX_LADO_IA = 1280;
const CALIDAD_JPEG = 0.85;

export class ErrorIa extends Error {
    constructor(mensaje, codigo = '', status = 0) {
        super(mensaje);
        this.name = 'ErrorIa';
        this.codigo = codigo;
        this.status = status;
    }
}

function mensajeDeRed(error) {
    if (error?.name === 'TimeoutError') {
        return new ErrorIa('La IA tardó demasiado en responder. Intenta de nuevo.', 'IA_TIEMPO');
    }
    return new ErrorIa(
        'No se pudo conectar con la IA. En la demo local la generación necesita la API y conexión a internet.',
        'IA_RED'
    );
}

async function leerError(respuesta) {
    const datos = await respuesta.json().catch(() => ({}));
    return new ErrorIa(
        datos.error || `La IA respondió con un error (HTTP ${respuesta.status}).`,
        datos.codigo || 'IA_ERROR',
        respuesta.status
    );
}

async function pedirJson(ruta, { metodo = 'POST', cuerpo, conSesion = false, timeoutMs = 30000 } = {}) {
    if (await detectarModo() !== 'api') {
        throw new ErrorIa(
            'La generación con IA necesita la API del taller. Abre el sitio con el servidor encendido.',
            'IA_SIN_API'
        );
    }

    const cabeceras = { accept: 'application/json', 'content-type': 'application/json' };
    const token = conSesion ? leerToken() : '';
    if (token) cabeceras.authorization = `Bearer ${token}`;

    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), timeoutMs);
    let respuesta;
    try {
        respuesta = await fetch(`${apiBase()}${ruta}`, {
            method: metodo,
            headers: cabeceras,
            body: JSON.stringify(cuerpo || {}),
            signal: control.signal
        });
    } catch (error) {
        throw mensajeDeRed(error);
    } finally {
        clearTimeout(timer);
    }

    if (!respuesta.ok) throw await leerError(respuesta);
    return respuesta.json();
}

async function pedirImagen(ruta, { cuerpo, timeoutMs = 90000 } = {}) {
    if (await detectarModo() !== 'api') {
        throw new ErrorIa(
            'La generación con IA necesita la API del taller. Abre el sitio con el servidor encendido.',
            'IA_SIN_API'
        );
    }

    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), timeoutMs);
    let respuesta;
    try {
        respuesta = await fetch(`${apiBase()}${ruta}`, {
            method: 'POST',
            headers: { accept: 'image/*', 'content-type': 'application/json' },
            body: JSON.stringify(cuerpo || {}),
            signal: control.signal
        });
    } catch (error) {
        throw mensajeDeRed(error);
    } finally {
        clearTimeout(timer);
    }

    if (!respuesta.ok) throw await leerError(respuesta);
    const blob = await respuesta.blob();
    if (!blob.size) throw new ErrorIa('La IA devolvió una imagen vacía.', 'IA_SIN_IMAGEN');
    return blob;
}

/** Estado de la IA en el servidor, para no prometer lo que no está configurado. */
export async function estadoIa() {
    try {
        if (await detectarModo() !== 'api') return null;
        const respuesta = await fetch(`${apiBase()}/api/ia/estado`, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
        });
        if (!respuesta.ok) return null;
        return await respuesta.json();
    } catch (error) {
        return null;
    }
}

// ---------------------------------------------------------------------
// Reducción de imágenes antes de mandarlas al servidor
// ---------------------------------------------------------------------
function blobADataURL(blob) {
    return new Promise((resolve, reject) => {
        const lector = new FileReader();
        lector.onloadend = () => resolve(lector.result);
        lector.onerror = reject;
        lector.readAsDataURL(blob);
    });
}

async function reducirImagen(blob, maxLado = MAX_LADO_IA) {
    try {
        if (!(blob instanceof Blob) || !blob.type.startsWith('image/')) return blob;
        const mapa = await createImageBitmap(blob);
        const escala = Math.min(1, maxLado / Math.max(mapa.width, mapa.height));
        if (escala >= 1 && blob.size <= 1.5 * 1024 * 1024) return blob;

        const ancho = Math.max(1, Math.round(mapa.width * escala));
        const alto = Math.max(1, Math.round(mapa.height * escala));
        const lienzo = document.createElement('canvas');
        lienzo.width = ancho;
        lienzo.height = alto;
        const pincel = lienzo.getContext('2d');
        // Fondo blanco: los modelos de imagen trabajan mejor sin transparencia.
        pincel.fillStyle = '#ffffff';
        pincel.fillRect(0, 0, ancho, alto);
        pincel.drawImage(mapa, 0, 0, ancho, alto);
        mapa.close?.();

        const reducida = await new Promise(resolve => {
            lienzo.toBlob(resolve, 'image/jpeg', CALIDAD_JPEG);
        });
        return reducida && reducida.size ? reducida : blob;
    } catch (error) {
        console.warn('No se pudo reducir la imagen para la IA:', error.message);
        return blob;
    }
}

// ---------------------------------------------------------------------
// 1. Texto: pulir el prompt (si falla, el servidor usa su plantilla)
// ---------------------------------------------------------------------
export async function optimizarPromptConGemini(
    promptCliente,
    tipoProducto,
    contextoTaller,
    onProgreso = () => {}
) {
    onProgreso('Puliendo tu idea con la IA del taller...');
    try {
        const { prompt } = await pedirJson('/api/ia/prompt', {
            cuerpo: { prompt: promptCliente, tipo: tipoProducto, contexto: contextoTaller }
        });
        return prompt;
    } catch (error) {
        // El prompt no es crítico: el servidor también tiene respaldo local.
        console.warn('Prompt con respaldo local:', error.message);
        onProgreso('Usando la plantilla directa del taller...');
        return `Custom ${tipoProducto} featuring: "${promptCliente}". Manufacturing style: ${contextoTaller} `
            + 'Isolated single object, centered, pure solid white background (#FFFFFF), studio product photography, sharp clean edges.';
    }
}

// ---------------------------------------------------------------------
// 2. Imagen 2D (abierta para invitados: es la opción más barata)
// ---------------------------------------------------------------------
export async function generarImagen2D(promptOptimizado, onProgreso = () => {}) {
    onProgreso('Renderizando el boceto 2D con IA...');
    try {
        return await pedirImagen('/api/ia/imagen-2d', {
            cuerpo: { prompt: promptOptimizado }
        });
    } catch (error) {
        throw new ErrorIa('No se pudo generar el diseño 2D: ' + error.message, error.codigo, error.status);
    }
}

// ---------------------------------------------------------------------
// 3. Adaptar el logo del cliente antes del 3D
// ---------------------------------------------------------------------
export async function prepararImagenPara3D(
    archivoBlob,
    tipoProducto,
    contextoTaller,
    promptExtra = '',
    onProgreso = () => {}
) {
    onProgreso('Adaptando tu logo al producto del taller...');
    try {
        const reducida = await reducirImagen(archivoBlob);
        const dataUrl = await blobADataURL(reducida);
        const instruccion = `Transform the provided logo/image into a realistic physical manufactured product ready for 3D reconstruction.
Preserve the exact text, shapes, and brand identity from the original image.
Product type: ${tipoProducto}.
Manufacturing style: ${contextoTaller}
${promptExtra ? `Additional customer instructions: "${promptExtra}".` : ''}
CRITICAL RULES FOR 3D CONVERSION:
- Place the finished product completely isolated and centered on a clean, solid pure white background (#FFFFFF).
- Remove any original background, tables, hands, or clutter.
- Give it clear physical thickness, clean edges, and studio lighting so a 3D AI model can accurately extrude its geometry.`;
        return await pedirImagen('/api/ia/imagen-2d', {
            cuerpo: { prompt: instruccion, imagen: dataUrl }
        });
    } catch (error) {
        throw new ErrorIa('No se pudo adaptar tu imagen: ' + error.message, error.codigo, error.status);
    }
}

// ---------------------------------------------------------------------
// 4. Modelo .GLB (solo cuentas registradas)
// ---------------------------------------------------------------------
export async function generarModelo3D(archivoBlob, tipoProducto = 'Impresión 3D', onProgreso = () => {}) {
    onProgreso('Preparando la imagen para el motor Hunyuan3D...');
    const reducida = await reducirImagen(archivoBlob, 1536);
    const dataUrl = await blobADataURL(reducida);

    onProgreso('Construyendo el modelo 3D en la nube (puede tardar un minuto)...');
    try {
        const resultado = await pedirJson('/api/ia/modelo-3d', {
            cuerpo: { imagen: dataUrl, tipo: tipoProducto },
            conSesion: true,
            timeoutMs: 240000
        });
        if (!resultado?.url) {
            throw new ErrorIa('El motor 3D no devolvió una URL válida.', 'IA_SIN_ARCHIVO');
        }
        return { url: resultado.url, modo: resultado.modo || 'IA Nube (Hunyuan3D)' };
    } catch (error) {
        throw new ErrorIa('Fallo en la generación 3D: ' + error.message, error.codigo, error.status);
    }
}
