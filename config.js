// ============================================================
// CONFIGURACIÓN DEL MODO DE DATOS
// ============================================================
// El frontend puede trabajar de dos formas:
//   * 'api'   → contra el backend Node/Express + PostgreSQL (`/api/...`).
//   * 'local' → contra localStorage, para la demostración sin internet.
//
// Al arrancar se pregunta a `/api/salud`. Si responde, se usa la API; si no,
// se cae a local sin romper la presentación. También se puede forzar:
//   ?datos=local   ?datos=api   ?api=https://mi-servicio.onrender.com

const CLAVE_MODO = 'kawa_modo_datos';
const CLAVE_MODO_FORZADO = 'kawa_modo_forzado';

let modoDetectado = null;
let promesaDeteccion = null;
let baseDetectada = '';

/** Origen de la API. Vacío = mismo origen (lo normal en Render). */
export function apiBase() {
    const pedido = new URLSearchParams(window.location.search).get('api');
    if (pedido) {
        try {
            const url = new URL(pedido);
            if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
        } catch (error) {
            console.warn('Parámetro ?api inválido, se ignora:', pedido);
        }
    }
    return baseDetectada;
}

/** Modo pedido explícitamente por URL o por localStorage. */
function modoForzado() {
    const pedido = new URLSearchParams(window.location.search).get('datos');
    if (pedido === 'api' || pedido === 'local') return pedido;

    try {
        const guardado = localStorage.getItem(CLAVE_MODO_FORZADO);
        if (guardado === 'api' || guardado === 'local') return guardado;
    } catch (error) {
        // Sin localStorage (modo privado estricto) se sigue con la detección.
    }
    return null;
}

/** Guarda el modo elegido para las próximas cargas: 'api', 'local' o null. */
export function fijarModo(modo) {
    try {
        if (modo === 'api' || modo === 'local') {
            localStorage.setItem(CLAVE_MODO_FORZADO, modo);
        } else {
            localStorage.removeItem(CLAVE_MODO_FORZADO);
        }
    } catch (error) {
        console.warn('No se pudo guardar el modo de datos:', error.message);
    }
    modoDetectado = null;
    promesaDeteccion = null;
    window.location.reload();
}

async function preguntarSalud(base) {
    const opciones = { headers: { accept: 'application/json' } };
    if (AbortSignal.timeout) opciones.signal = AbortSignal.timeout(4000);
    try {
        const respuesta = await fetch(`${base}/api/salud`, opciones);
        if (!respuesta.ok) return false;
        const datos = await respuesta.json();
        return datos?.ok === true && datos?.base === 'postgresql';
    } catch (error) {
        return false;
    }
}

/**
 * Resuelve el modo una sola vez y lo cachea. Todas las funciones de datos
 * esperan esta promesa, así que la primera llamada puede tardar hasta 4 s
 * si el backend está caído.
 */
export function detectarModo() {
    if (modoDetectado) return Promise.resolve(modoDetectado);
    if (!promesaDeteccion) {
        promesaDeteccion = (async () => {
            const forzado = modoForzado();
            if (forzado) {
                modoDetectado = forzado;
                return modoDetectado;
            }

            // Abierto como archivo local: la API no puede ser del mismo origen.
            if (window.location.protocol === 'file:') {
                modoDetectado = 'local';
            } else if (await preguntarSalud(apiBase())) {
                modoDetectado = 'api';
            } else {
                modoDetectado = 'local';
            }

            try { localStorage.setItem(CLAVE_MODO, modoDetectado); } catch (error) { /* sin storage */ }
            console.info(`[Kawa] Modo de datos: ${modoDetectado}`);
            return modoDetectado;
        })();
    }
    return promesaDeteccion;
}

export function modoActual() {
    return modoDetectado;
}

/**
 * Píldora discreta abajo a la derecha que dice contra qué se está trabajando.
 * Sirve para que en la presentación se vea que PostgreSQL está conectado.
 */
export function mostrarModoDatos(modo) {
    if (!document.body) {
        document.addEventListener('DOMContentLoaded', () => mostrarModoDatos(modo), { once: true });
        return;
    }
    document.documentElement.dataset.modoDatos = modo;
    if (document.getElementById('kawa-modo-datos')) return;

    const esApi = modo === 'api';
    const pildora = document.createElement('div');
    pildora.id = 'kawa-modo-datos';
    pildora.textContent = esApi ? '● PostgreSQL' : '● Local (demo)';
    pildora.title = esApi
        ? 'Conectado a la API y a PostgreSQL'
        : 'Datos de demostración guardados en este navegador';
    pildora.style.cssText = [
        'position:fixed', 'right:12px', 'bottom:12px', 'z-index:9999',
        'font:600 11px/1 system-ui,sans-serif', 'padding:5px 10px',
        'border-radius:999px', 'cursor:default', 'user-select:none',
        `background:${esApi ? '#12271f' : '#2b2414'}`,
        `color:${esApi ? '#95baaa' : '#d9b96a'}`,
        'border:1px solid currentColor', 'opacity:.85'
    ].join(';');
    document.body.appendChild(pildora);
}
