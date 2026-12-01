/**
 * Galería del portafolio.
 *
 * Para publicar un trabajo real:
 *   1. Coloca el archivo en assets/trabajos/ con el nombre indicado aquí.
 *   2. Cambia `archivo: null` por la ruta, por ejemplo 'assets/trabajos/letrero-neon.jpg'.
 *   3. Ajusta el título si quieres, sin inventar datos del cliente.
 *
 * Mientras `archivo` sea null, la tarjeta muestra un espacio marcado.
 * Ninguna foto ni video se genera automáticamente: el contenido es real o no se muestra.
 */
export const TRABAJOS = [
    {
        titulo: 'Letrero neón flex LED',
        descripcion: 'Espacio para la foto del letrero terminado.',
        archivo: null, // ##### reemplazar por la ruta real del archivo
        tipo: 'foto',
        nombreSugerido: 'letrero-neon.jpg'
    },
    {
        titulo: 'Letrero PVC con luz indirecta',
        descripcion: 'Espacio para la foto del letrero terminado.',
        archivo: null, // ##### reemplazar por la ruta real del archivo
        tipo: 'foto',
        nombreSugerido: 'letrero-pvc.jpg'
    },
    {
        titulo: 'Letras 3D en relieve',
        descripcion: 'Espacio para la foto del trabajo terminado.',
        archivo: null, // ##### reemplazar por la ruta real del archivo
        tipo: 'foto',
        nombreSugerido: 'letras-3d.jpg'
    },
    {
        titulo: 'Llaveros personalizados',
        descripcion: 'Espacio para la foto de una tanda terminada.',
        archivo: null, // ##### reemplazar por la ruta real del archivo
        tipo: 'foto',
        nombreSugerido: 'llaveros.jpg'
    },
    {
        titulo: 'Reconocimiento / trofeo 3D',
        descripcion: 'Espacio para la foto del reconocimiento terminado.',
        archivo: null, // ##### reemplazar por la ruta real del archivo
        tipo: 'foto',
        nombreSugerido: 'reconocimiento-trofeo.jpg'
    },
    {
        titulo: 'Proceso de impresión (video)',
        descripcion: 'Espacio para un video corto del taller imprimiendo una pieza.',
        archivo: null, // ##### reemplazar por la ruta real del archivo
        tipo: 'video',
        nombreSugerido: 'proceso-impresion.mp4'
    }
];

function crearPlaceholder(item) {
    const caja = document.createElement('div');
    caja.className = 'media-frame';

    const marca = document.createElement('span');
    marca.className = 'placeholder-mark';
    marca.setAttribute('aria-hidden', 'true');
    marca.textContent = item.tipo === 'video' ? '🎬' : '📷';

    const texto = document.createElement('span');
    texto.textContent = `##### Sin ${item.tipo === 'video' ? 'video' : 'foto'} todavía · ${item.nombreSugerido}`;

    caja.append(marca, texto);
    return caja;
}

function crearMedia(item, contenedor) {
    if (!item.archivo) return crearPlaceholder(item);

    const caja = document.createElement('div');
    caja.className = 'media-frame';

    const fallback = () => caja.replaceWith(crearPlaceholder(item));

    if (item.tipo === 'video') {
        const video = document.createElement('video');
        video.controls = true;
        video.preload = 'metadata';
        video.playsInline = true;
        video.setAttribute('aria-label', item.titulo);

        const fuente = document.createElement('source');
        fuente.src = item.archivo;
        fuente.type = 'video/mp4';
        fuente.addEventListener('error', fallback, { once: true });
        video.addEventListener('error', fallback, { once: true });

        video.appendChild(fuente);
        caja.appendChild(video);
    } else {
        const img = document.createElement('img');
        img.src = item.archivo;
        img.alt = item.titulo;
        img.loading = 'lazy';
        img.addEventListener('error', fallback, { once: true });
        caja.appendChild(img);
    }

    return caja;
}

export function montarGaleria(contenedor, trabajos) {
    if (!contenedor) return;

    const fragmento = document.createDocumentFragment();

    trabajos.forEach(item => {
        const figura = document.createElement('figure');
        figura.className = 'trabajo';

        figura.appendChild(crearMedia(item, figura));

        const caption = document.createElement('figcaption');
        const titulo = document.createElement('h3');
        titulo.textContent = item.titulo;
        const descripcion = document.createElement('p');
        descripcion.textContent = item.descripcion;
        caption.append(titulo, descripcion);

        figura.appendChild(caption);
        fragmento.appendChild(figura);
    });

    contenedor.replaceChildren(fragmento);
}
