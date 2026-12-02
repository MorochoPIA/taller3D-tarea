// ============================================================
// PRECIOS — fuente de verdad del servidor
// ============================================================
// Réplica exacta de `TARIFAS` y `calcularCotizacion()` de app.js.
// El navegador solo muestra un estimado; el total que se guarda en la
// base sale de aquí. Si cambian las tarifas, se cambian en los dos lados
// (y en la prueba server/test-api.sh).

export const TARIFAS = {
    letrero_neon: 0.045,   // por cm², mínimo operativo $15
    letrero_pvc: 0.015,
    letrero_3d: 0.04,
    figura: 0.08,
    reconocimiento_3d: 25.0,
    reconocimiento_2d: 12.0
};

export const TIPOS = [...Object.keys(TARIFAS), 'llavero'];

export const MINIMO_LETRERO = 15;
export const LLAVERO_UNITARIO = 3.0;
export const LLAVERO_DOCENA = 2.2;
export const MAX_TOTAL = 100_000;

const redondear = n => Math.round(n * 100) / 100;

function conTope(resultado) {
    if (resultado.total > MAX_TOTAL) {
        throw new Error(`El total supera el máximo permitido ($${MAX_TOTAL.toLocaleString('en-US')}).`);
    }
    return resultado;
}

/**
 * Calcula el precio de un pedido. No confía en nada del navegador.
 *
 * @param {object} datos
 * @param {string} datos.tipo
 * @param {number} [datos.cantidad=1]  entero 1..1000
 * @param {number} [datos.ancho]       cm, obligatorio en letreros
 * @param {number} [datos.alto]        cm, obligatorio en letreros
 * @returns {{total:number, unitario:number, cantidad:number, nota:string}}
 * @throws {Error} si el tipo no existe o faltan medidas válidas
 */
export function calcularPrecio({ tipo, cantidad = 1, ancho, alto } = {}) {
    if (!TIPOS.includes(tipo)) {
        throw new Error('Tipo de producto no reconocido.');
    }

    const cant = Number.isFinite(Number(cantidad))
        ? Math.min(1000, Math.max(1, Math.trunc(Number(cantidad))))
        : 1;

    if (tipo === 'llavero') {
        const unitario = cant >= 12 ? LLAVERO_DOCENA : LLAVERO_UNITARIO;
        return conTope({
            total: redondear(unitario * cant),
            unitario,
            cantidad: cant,
            nota: cant >= 12
                ? 'Precio por docena aplicado ($2.20 c/u, 4-5 cm).'
                : 'Tamaño estándar 4-5 cm ($3.00 c/u).'
        });
    }

    if (tipo === 'reconocimiento_3d' || tipo === 'reconocimiento_2d') {
        const unitario = TARIFAS[tipo];
        return conTope({
            total: redondear(unitario * cant),
            unitario,
            cantidad: cant,
            nota: tipo === 'reconocimiento_3d'
                ? 'Estándar 20 cm 100% 3D ($25.00 c/u).'
                : 'Estándar plano 2D con base ($12.00 c/u).'
        });
    }

    const w = Number(ancho);
    const h = Number(alto);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 5 || h < 5) {
        throw new Error('Ancho y alto deben ser números de al menos 5 cm.');
    }
    if (w > 500 || h > 500) {
        throw new Error('Medidas fuera de rango (máximo 500 cm por lado).');
    }

    const unitario = redondear(Math.max(MINIMO_LETRERO, w * h * TARIFAS[tipo]));
    return conTope({
        total: redondear(unitario * cant),
        unitario,
        cantidad: cant,
        nota: `Precio según área (${w}x${h} cm). Se confirma al aprobar el diseño.`
    });
}

/** Pago 50/50 de la demo (RF3 sigue en ##### hasta que exista pasarela). */
export function dividirPago(total) {
    const t = redondear(Number(total) || 0);
    const anticipo = redondear(t / 2);
    return { anticipo, saldo: redondear(t - anticipo) };
}
