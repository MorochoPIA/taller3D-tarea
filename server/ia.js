// =====================================================================
// IA DEL TALLER — proxy seguro hacia Gemini y Hunyuan3D
// =====================================================================
// Las claves viven solo en el servidor (`GEMINI_API_KEY` y `HF_TOKEN`).
// El navegador nunca las ve: pide el trabajo a `/api/ia/...` y recibe la
// imagen o la URL del `.glb`.
//
// Reglas del flujo:
//   * Texto (armar el prompt): gratis y con respaldo local.
//   * Imagen 2D: es la opción más barata. La puede pedir un invitado.
//   * Modelo 3D: consume cuota de GPU; exige sesión iniciada.
//
// Ver docs/02-tecnico/IA-GEMINI.md y ADR-016.

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Las imágenes se mandan como data URL. 8 MB de base64 son ~6 MB reales,
// más que suficiente después de reducirlas en el navegador.
export const MAX_IMAGEN_BYTES = 8 * 1024 * 1024;

const MODELO_TEXTO_POR_DEFECTO = 'gemini-3.6-flash';
const MODELO_IMAGEN_POR_DEFECTO = 'gemini-3.1-flash-lite-image';

export function errorIa(status, codigo, mensaje) {
    const error = new Error(mensaje);
    error.status = status;
    error.codigo = codigo;
    return error;
}

const modeloTexto = () => process.env.GEMINI_TEXT_MODEL || MODELO_TEXTO_POR_DEFECTO;
const modeloImagen = () => process.env.GEMINI_IMAGE_MODEL || MODELO_IMAGEN_POR_DEFECTO;

function space3d() {
    const configurado = String(process.env.HF_3D_SPACE || 'tencent/Hunyuan3D-2.1').trim();
    const subdominio = configurado
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return `https://${subdominio}.hf.space`;
}

/** Estado que se muestra en la interfaz para no prometer lo que no hay. */
export function estadoIa() {
    const clave = Boolean(process.env.GEMINI_API_KEY);
    return {
        texto: clave,
        imagen: clave,
        modelo3d: Boolean(process.env.HF_TOKEN),
        modelos: {
            texto: modeloTexto(),
            imagen: modeloImagen(),
            espacio3d: process.env.HF_3D_SPACE || 'tencent/Hunyuan3D-2.1'
        },
        motivos: {
            imagen: clave ? null : 'Falta GEMINI_API_KEY en el servidor.',
            modelo3d: process.env.HF_TOKEN ? null : 'Falta HF_TOKEN en el servidor.'
        }
    };
}

// ---------------------------------------------------------------------
// Cuota diaria en memoria (suficiente para una sola instancia)
// ---------------------------------------------------------------------
const cuota = { dia: '', imagenes: 0, modelos3d: 0 };

const limiteDiario = (nombre, porDefecto) => {
    const valor = Number(process.env[nombre]);
    return Number.isFinite(valor) && valor >= 0 ? Math.trunc(valor) : porDefecto;
};

/**
 * Descuenta una generación del tope diario. Devuelve `false` si ya no hay.
 * Se cuenta el intento, no solo el éxito, para que nadie queme la cuota.
 */
export function consumirCuota(tipo) {
    const hoy = new Date().toISOString().slice(0, 10);
    if (cuota.dia !== hoy) {
        cuota.dia = hoy;
        cuota.imagenes = 0;
        cuota.modelos3d = 0;
    }
    if (tipo === 'imagen') {
        const tope = limiteDiario('IA_MAX_IMAGENES_DIA', 40);
        if (cuota.imagenes >= tope) return false;
        cuota.imagenes += 1;
        return true;
    }
    if (tipo === 'modelo3d') {
        const tope = limiteDiario('IA_MAX_3D_DIA', 5);
        if (cuota.modelos3d >= tope) return false;
        cuota.modelos3d += 1;
        return true;
    }
    return false;
}

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------

/** Convierte `data:image/png;base64,...` en mime + base64 validados. */
export function separarDataUrl(valor) {
    const texto = String(valor || '').trim();
    const coincidencia = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(texto);
    if (!coincidencia) {
        throw errorIa(400, 'IMAGEN_INVALIDA', 'La imagen debe venir como data URL PNG, JPG o WebP.');
    }
    const base64 = coincidencia[2].replace(/\s+/g, '');
    const bytes = Math.floor((base64.length * 3) / 4);
    if (bytes > MAX_IMAGEN_BYTES) {
        throw errorIa(413, 'IMAGEN_GRANDE', 'La imagen supera el tamaño permitido.');
    }
    return { mime: coincidencia[1] === 'image/jpg' ? 'image/jpeg' : coincidencia[1], base64 };
}

async function pedirGemini(modelo, cuerpo, { timeoutMs = 30000 } = {}) {
    const clave = process.env.GEMINI_API_KEY;
    if (!clave) {
        throw errorIa(
            503,
            'IA_NO_CONFIGURADA',
            'La generación con IA no está configurada en el servidor (falta GEMINI_API_KEY).'
        );
    }

    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), timeoutMs);
    let respuesta;
    try {
        respuesta = await fetch(`${GEMINI_BASE}/${encodeURIComponent(modelo)}:generateContent`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                'x-goog-api-key': clave
            },
            body: JSON.stringify(cuerpo),
            signal: control.signal
        });
    } catch (error) {
        if (error.name === 'AbortError') {
            throw errorIa(504, 'IA_TIEMPO', 'La IA tardó demasiado en responder. Intenta de nuevo.');
        }
        throw errorIa(502, 'IA_RED', 'No se pudo conectar con el servicio de IA.');
    } finally {
        clearTimeout(timer);
    }

    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
        const detalle = String(datos?.error?.message || '').slice(0, 200);
        if (respuesta.status === 429) {
            throw errorIa(429, 'IA_CUOTA', 'La IA está ocupada o se agotó la cuota. Espera un momento.');
        }
        if (respuesta.status === 401 || respuesta.status === 403) {
            throw errorIa(502, 'IA_CLAVE', 'La clave de IA del servidor no tiene permiso. Avisa al taller.');
        }
        throw errorIa(
            respuesta.status === 400 ? 400 : 502,
            'IA_ERROR',
            `La IA rechazó la solicitud${detalle ? `: ${detalle}` : '.'}`
        );
    }
    return datos;
}

function textoDe(data) {
    const partes = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(partes)) return '';
    return partes.map(parte => parte?.text || '').join('').trim();
}

// ---------------------------------------------------------------------
// 1. Texto: convertir la idea del cliente en un prompt de imagen
// ---------------------------------------------------------------------
export function promptDeRespaldo(promptCliente, tipoProducto, contextoTaller) {
    return `Custom ${tipoProducto} featuring: "${promptCliente}". Manufacturing style: ${contextoTaller} `
        + 'Isolated single object, centered, pure solid white background (#FFFFFF), studio product photography, sharp clean edges.';
}

export async function mejorarPrompt({ prompt, tipo, contexto }) {
    const respaldo = promptDeRespaldo(prompt, tipo, contexto);
    if (!process.env.GEMINI_API_KEY) return { prompt: respaldo, respaldo: true };

    const sistema = `You are an expert prompt engineer for 3D product mockup generation.
Combine the customer's request with the workshop manufacturing style into a single, clear, detailed English prompt.
Keep any exact text the customer wants written on the sign in quotes and in its original language (Spanish).
Always enforce: isolated single object, centered, slight 3/4 front angle, clean solid pure white background (#FFFFFF), studio product photography, sharp edges, no hands, no walls, no clutter.
Return ONLY the final English prompt, with no explanations or markdown.`;

    try {
        const datos = await pedirGemini(modeloTexto(), {
            systemInstruction: { parts: [{ text: sistema }] },
            contents: [{
                role: 'user',
                parts: [{
                    text: `Product type: ${tipo}. Customer request: "${prompt}". Workshop manufacturing style: ${contexto}`
                }]
            }],
            generationConfig: { temperature: 0.4 }
        }, { timeoutMs: 20000 });
        const texto = textoDe(datos);
        return { prompt: texto || respaldo, respaldo: !texto };
    } catch (error) {
        // El pulido es opcional: si falla, se usa la plantilla del taller.
        console.warn('[ia] prompt de respaldo:', error.message);
        return { prompt: respaldo, respaldo: true };
    }
}

// ---------------------------------------------------------------------
// 2. Imagen 2D (la opción más barata; abierta a invitados)
// ---------------------------------------------------------------------
export async function generarImagen2d({ prompt, imagen }) {
    const partes = [{ text: String(prompt || '').trim().slice(0, 2000) }];
    if (imagen) {
        const { mime, base64 } = separarDataUrl(imagen);
        partes.push({ inlineData: { mimeType: mime, data: base64 } });
    }
    if (!partes[0].text && !imagen) {
        throw errorIa(400, 'PROMPT_VACIO', 'Describe tu idea o sube una imagen.');
    }

    const datos = await pedirGemini(modeloImagen(), {
        contents: [{ role: 'user', parts: partes }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
    }, { timeoutMs: 60000 });

    const candidato = datos?.candidates?.[0];
    const parteImagen = candidato?.content?.parts?.find(parte => parte?.inlineData?.data);
    if (!parteImagen) {
        const motivo = candidato?.finishReason || datos?.promptFeedback?.blockReason;
        const detalle = textoDe(datos).slice(0, 160);
        throw errorIa(
            502,
            'IA_SIN_IMAGEN',
            `La IA no devolvió una imagen${motivo ? ` (${motivo})` : ''}${detalle ? `: ${detalle}` : '.'}`
        );
    }
    return {
        mime: parteImagen.inlineData.mimeType || 'image/png',
        base64: parteImagen.inlineData.data
    };
}

// ---------------------------------------------------------------------
// 3. Modelo 3D en Hugging Face (solo cuentas registradas)
// ---------------------------------------------------------------------
const GRADIO_TIMEOUT = 240_000;

async function subirImagen(base, buffer, mime) {
    const forma = new FormData();
    const extension = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    forma.append('files', new Blob([buffer], { type: mime }), `kawa.${extension}`);

    const respuesta = await fetch(`${base}/upload`, {
        method: 'POST',
        headers: process.env.HF_TOKEN ? { authorization: `Bearer ${process.env.HF_TOKEN}` } : {},
        body: forma
    });
    if (!respuesta.ok) {
        throw errorIa(502, 'HF_SUBIDA', `No se pudo subir la imagen al motor 3D (HTTP ${respuesta.status}).`);
    }
    const datos = await respuesta.json().catch(() => null);
    const ruta = Array.isArray(datos) ? datos[0] : datos?.files?.[0];
    if (!ruta || typeof ruta !== 'string') {
        throw errorIa(502, 'HF_SUBIDA', 'El motor 3D no confirmó la imagen subida.');
    }
    return ruta;
}

function leerEvento(sse, nombre) {
    const bloques = String(sse).split(/\r?\n\r?\n/);
    for (const bloque of bloques) {
        const lineas = bloque.split(/\r?\n/);
        if (!lineas.some(linea => linea.trim() === `event: ${nombre}`)) continue;
        const datos = lineas
            .filter(linea => linea.startsWith('data:'))
            .map(linea => linea.slice(5).trimStart())
            .join('\n');
        if (datos) {
            try { return JSON.parse(datos); } catch (error) { return null; }
        }
    }
    return null;
}

export async function generarModelo3d({ imagen }) {
    if (!process.env.HF_TOKEN) {
        throw errorIa(
            503,
            'IA_NO_CONFIGURADA',
            'La generación 3D no está configurada en el servidor (falta HF_TOKEN).'
        );
    }
    const { mime, base64 } = separarDataUrl(imagen);
    const buffer = Buffer.from(base64, 'base64');
    const base = space3d();
    const cabeceras = { authorization: `Bearer ${process.env.HF_TOKEN}` };

    const ruta = await subirImagen(base, buffer, mime);

    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), GRADIO_TIMEOUT);
    try {
        const llamada = await fetch(`${base}/call/shape_generation`, {
            method: 'POST',
            headers: { ...cabeceras, 'content-type': 'application/json' },
            body: JSON.stringify({
                data: [
                    { path: ruta, meta: { _type: 'gradio.FileData' } },
                    null, null, null, null,
                    30, 5, Math.floor(Math.random() * 100000), 256, true, 8000, true
                ]
            }),
            signal: control.signal
        });
        if (!llamada.ok) {
            throw errorIa(502, 'HF_LLAMADA', `El motor 3D rechazó la solicitud (HTTP ${llamada.status}).`);
        }
        const { event_id: evento } = await llamada.json().catch(() => ({}));
        if (!evento) {
            throw errorIa(502, 'HF_LLAMADA', 'El motor 3D no devolvió un identificador de trabajo.');
        }

        const flujo = await fetch(`${base}/call/shape_generation/${evento}`, {
            headers: cabeceras,
            signal: control.signal
        });
        if (!flujo.ok) {
            throw errorIa(502, 'HF_LLAMADA', `El motor 3D cortó la respuesta (HTTP ${flujo.status}).`);
        }
        const sse = await flujo.text();

        const fallo = leerEvento(sse, 'error');
        if (fallo) {
            throw errorIa(502, 'HF_ERROR', 'El motor 3D falló: ' + String(fallo.message || fallo).slice(0, 200));
        }
        const completo = leerEvento(sse, 'complete');
        const archivo = Array.isArray(completo?.data) ? completo.data[0] : null;
        const url = archivo?.url || (archivo?.path ? `${base}/file=${archivo.path}` : null);
        if (!url) {
            throw errorIa(502, 'HF_SIN_ARCHIVO', 'El motor 3D no devolvió el archivo .glb.');
        }
        return { url, modo: 'IA Nube (Hunyuan3D)' };
    } catch (error) {
        if (error.name === 'AbortError') {
            throw errorIa(504, 'HF_TIEMPO', 'La generación 3D tardó demasiado. Intenta de nuevo más tarde.');
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}
