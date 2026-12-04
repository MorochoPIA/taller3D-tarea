// ============================================================
// CATÁLOGO SEMILLA — productos de pedido rápido
// ============================================================
// Se usa en los tres frentes:
//   * `datos.js`  → siembra el catálogo del modo demostración local.
//   * `db/seed.js` → siembra el catálogo en PostgreSQL.
//   * `server/index.js` → siembra la tabla si está vacía al arrancar.
//
// Cada producto tiene precio fijo y un tamaño predeterminado. Los `extras`
// son opcionales y se suman al precio base. `imagen` es un data URL SVG para
// que no dependa de archivos externos ni de internet.
// ##### Precios provisionales: confirmar con el dueño antes de publicar.
// ============================================================

const fondo = `
    <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#12211d"/>
            <stop offset="1" stop-color="#0a1110"/>
        </linearGradient>
        <linearGradient id="cuerpo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#a9d8c0"/>
            <stop offset="1" stop-color="#6fae8f"/>
        </linearGradient>
        <linearGradient id="brillo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#c8ecd9"/>
            <stop offset="1" stop-color="#557265"/>
        </linearGradient>
    </defs>
    <rect width="320" height="200" rx="16" fill="url(#bg)"/>
    <circle cx="262" cy="34" r="70" fill="#6fae8f" opacity=".10"/>
    <circle cx="52" cy="176" r="58" fill="#7fa8c9" opacity=".08"/>`;

function svg(cuerpo) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" role="img">${fondo}${cuerpo}</svg>`
    );
}

const IMG_LLAVERO = svg(`
    <g transform="translate(160 104)">
        <circle cx="0" cy="-56" r="15" fill="none" stroke="#a9d8c0" stroke-width="6"/>
        <path d="M0 -41v12" stroke="#7fa8c9" stroke-width="6" stroke-linecap="round"/>
        <rect x="-47" y="-28" width="94" height="82" rx="18" fill="url(#cuerpo)" opacity=".9"/>
        <rect x="-47" y="-28" width="94" height="82" rx="18" fill="none" stroke="#c8ecd9" stroke-width="3"/>
        <path d="M-24 -2h48M-24 14h30" stroke="#0d1715" stroke-width="6" stroke-linecap="round" opacity=".65"/>
        <circle cx="33" cy="30" r="7" fill="#0d1715" opacity=".35"/>
    </g>`);

const IMG_TROFEO = svg(`
    <g transform="translate(160 98)">
        <path d="M-20 -62h40v26c0 20-9 33-20 33s-20-13-20-33Z" fill="url(#brillo)"/>
        <path d="M-20 -54h-16c0 18 7 28 20 30M20 -54h16c0 18-7 28-20 30" fill="none" stroke="#a9d8c0" stroke-width="5" stroke-linecap="round"/>
        <path d="M-7 -3h14l4 22h-22Z" fill="#7fa8c9"/>
        <rect x="-34" y="19" width="68" height="14" rx="5" fill="#557265"/>
        <rect x="-38" y="33" width="76" height="18" rx="5" fill="#0d1715" stroke="#6fae8f" stroke-width="2.5"/>
        <text x="0" y="46" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#c8ecd9">KAWA</text>
        <circle cx="0" cy="-40" r="9" fill="#12211d" opacity=".6"/>
    </g>`);

const IMG_NEON = svg(`
    <g transform="translate(160 102)">
        <rect x="-112" y="-50" width="224" height="100" rx="12" fill="#0d1715" stroke="#355b7d" stroke-width="3"/>
        <path d="M-84 8c0-30 20-34 30-14s20 16 30-4 18-16 28 4 20 14 30-4" fill="none" stroke="#ff8fbf" stroke-width="9" stroke-linecap="round"/>
        <path d="M-84 8c0-30 20-34 30-14s20 16 30-4 18-16 28 4 20 14 30-4" fill="none" stroke="#ffd7ea" stroke-width="3" stroke-linecap="round" opacity=".9"/>
        <path d="M-90 30h54M-90 38h34" stroke="#6fae8f" stroke-width="4" stroke-linecap="round" opacity=".8"/>
        <circle cx="86" cy="-32" r="6" fill="#95baaa"/>
    </g>`);

const IMG_LETRAS = svg(`
    <g transform="translate(160 108)" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M-96 34V-6l24-16 24 16v40" stroke="#6fae8f" stroke-width="12"/>
        <path d="M-60 34V-6l24-16 24 16v40" stroke="#a9d8c0" stroke-width="12"/>
        <path d="M-24 34V-6l24-16 24 16v40" stroke="#7fa8c9" stroke-width="12"/>
        <path d="M12 34V-6l24-16 24 16v40" stroke="#6fae8f" stroke-width="12"/>
        <path d="M-96 34h192" stroke="#355b7d" stroke-width="4"/>
    </g>`);

const IMG_PVC = svg(`
    <g transform="translate(160 100)">
        <rect x="-92" y="-66" width="184" height="132" rx="10" fill="#e9f1ee" opacity=".92"/>
        <rect x="-92" y="-66" width="184" height="132" rx="10" fill="none" stroke="#557265" stroke-width="3"/>
        <path d="M-60 -14h120M-60 6h86M-60 26h104" stroke="#355b7d" stroke-width="7" stroke-linecap="round" opacity=".8"/>
        <circle cx="62" cy="-40" r="13" fill="#6fae8f" opacity=".85"/>
        <path d="M-92 48h184" stroke="#7fa8c9" stroke-width="8" opacity=".5"/>
    </g>`);

const IMG_2D = svg(`
    <g transform="translate(160 100)">
        <rect x="-70" y="40" width="140" height="22" rx="5" fill="#0d1715" stroke="#6fae8f" stroke-width="2.5"/>
        <path d="M-34 40V-20l34-22 34 22v60" fill="url(#brillo)" opacity=".95"/>
        <path d="M-34 40V-20l34-22 34 22v60" fill="none" stroke="#c8ecd9" stroke-width="3"/>
        <path d="M-12 6h24M-12 20h16" stroke="#0d1715" stroke-width="5" stroke-linecap="round" opacity=".5"/>
        <text x="0" y="55" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" fill="#c8ecd9">RECONOCIMIENTO</text>
    </g>`);

const IMG_FIGURA = svg(`
    <g transform="translate(160 104)">
        <path d="M-52 -44 0 -72l52 28v56L0 40l-52-28Z" fill="#6fae8f" opacity=".22" stroke="#a9d8c0" stroke-width="3"/>
        <path d="M-52 -44 0 -16l52-28M0 -16v56" fill="none" stroke="#7fa8c9" stroke-width="3"/>
        <path d="M-26 14 0 0l26 14v28L0 56l-26-14Z" fill="#6fae8f" opacity=".55" stroke="#c8ecd9" stroke-width="3"/>
        <circle cx="-64" cy="44" r="14" fill="#7fa8c9" opacity=".35"/>
    </g>`);

export const PRODUCTOS_CATALOGO = [
    {
        nombre: 'Llavero personalizado',
        tipo: 'llavero',
        tamano: '4-5 cm',
        precio: 3.00,
        descripcion: 'Llavero en relieve con tu logo o iniciales. Precio por unidad; desde 12 baja a $2.20 c/u.',
        imagen: IMG_LLAVERO,
        extras: [
            { nombre: 'Grabado al reverso', precio: 0.50 },
            { nombre: 'Argolla metálica reforzada', precio: 0.40 }
        ]
    },
    {
        nombre: 'Trofeo 3D 20 cm',
        tipo: 'reconocimiento_3d',
        tamano: '20 cm de alto',
        precio: 25.00,
        descripcion: 'Reconocimiento 100% impreso en 3D con base y placa. Ideal para premiaciones.',
        imagen: IMG_TROFEO,
        extras: [
            { nombre: 'Placa grabada', precio: 3.00 },
            { nombre: 'Base de madera', precio: 5.00 }
        ]
    },
    {
        nombre: 'Letrero neón flex LED',
        tipo: 'letrero_neon',
        tamano: '50 x 25 cm',
        precio: 56.25,
        descripcion: 'Letrero con base 3D y canaletas, neón flex en el color que elijas.',
        imagen: IMG_NEON,
        extras: [
            { nombre: 'Control remoto', precio: 4.00 },
            { nombre: 'Instalación en Barinas', precio: 10.00 }
        ]
    },
    {
        nombre: 'Letras 3D en relieve',
        tipo: 'letrero_3d',
        tamano: '50 x 15 cm',
        precio: 30.00,
        descripcion: 'Letras extruidas en PLA/PETG con profundidad de 2 a 3 cm.',
        imagen: IMG_LETRAS,
        extras: [
            { nombre: 'Pintura especial', precio: 6.00 },
            { nombre: 'Montaje con separadores', precio: 4.00 }
        ]
    },
    {
        nombre: 'Reconocimiento plano 2D',
        tipo: 'reconocimiento_2d',
        tamano: 'Base 20 cm',
        precio: 12.00,
        descripcion: 'Reconocimiento con base y silueta extruida plana. Económico y elegante.',
        imagen: IMG_2D,
        extras: [
            { nombre: 'Placa grabada', precio: 2.00 },
            { nombre: 'Estuche de regalo', precio: 3.00 }
        ]
    },
    {
        nombre: 'Figura o diseño compuesto',
        tipo: 'figura',
        tamano: 'Hasta 50 x 25 cm',
        precio: 100.00,
        descripcion: 'Repuestos, maquetas, soportes o figuras armadas por varias piezas.',
        imagen: IMG_FIGURA,
        extras: [
            { nombre: 'Acabado pintado a mano', precio: 8.00 },
            { nombre: 'Piezas adicionales', precio: 12.00 }
        ]
    },
    {
        nombre: 'Letrero PVC con luz indirecta',
        tipo: 'letrero_pvc',
        tamano: '60 x 60 cm',
        precio: 54.00,
        descripcion: 'PVC o acrílico con vinil impreso y halo de luz LED indirecta.',
        imagen: IMG_PVC,
        extras: [
            { nombre: 'Iluminación LED', precio: 8.00 },
            { nombre: 'Vinil premium', precio: 6.00 }
        ]
    }
];
