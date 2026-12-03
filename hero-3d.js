// ============================================================
// VISOR 3D DEL HERO
// ============================================================
// Cubo con el sello KP3D, esfera y cuatro figuras más. Se gira con el
// ratón/dedo y se cambia de figura con los botones de abajo. Three.js se
// sirve desde `assets/vendor/` para que la portada siga funcionando sin CDN.
//
// Si WebGL o el módulo fallan, el HTML deja el cubo CSS de respaldo y este
// archivo simplemente no reemplaza nada.

import * as THREE from './assets/vendor/three.module.min.js';

const FIGURAS = [
    { id: 'cubo', nombre: 'Cubo', color: 'verde' },
    { id: 'esfera', nombre: 'Esfera', color: 'verde' },
    { id: 'toro', nombre: 'Toro', color: 'azul' },
    { id: 'cono', nombre: 'Cono', color: 'verde' },
    { id: 'cilindro', nombre: 'Cilindro', color: 'azul' },
    { id: 'octaedro', nombre: 'Octaedro', color: 'verde' }
];

function temaActual() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function paleta(tema) {
    return tema === 'light'
        ? {
            verde: 0x3f8f6b,
            azul: 0x3e6c94,
            borde: 0x355b7d,
            tinta: '#1f7a55',
            cara: '#e3f2e9',
            caraBorde: '#237a52'
        }
        : {
            verde: 0x6fae8f,
            azul: 0x7fa8c9,
            borde: 0x769789,
            tinta: '#b9e6d1',
            cara: '#15302a',
            caraBorde: '#6fae8f'
        };
}

// Cara del cubo: marco, rombo y el texto KP3D. Se redibuja al cambiar de tema.
function texturaKP3D(pal) {
    const lado = 512;
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = lado;
    const ctx = lienzo.getContext('2d');

    ctx.fillStyle = pal.cara;
    ctx.fillRect(0, 0, lado, lado);

    ctx.strokeStyle = pal.caraBorde;
    ctx.lineWidth = 12;
    ctx.strokeRect(26, 26, lado - 52, lado - 52);

    ctx.save();
    ctx.translate(lado / 2, 170);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = pal.tinta;
    ctx.lineWidth = 12;
    ctx.strokeRect(-68, -68, 136, 136);
    ctx.restore();

    ctx.fillStyle = pal.tinta;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 108px "Space Grotesk", Inter, sans-serif';
    ctx.fillText('KP3D', lado / 2, 356);

    ctx.globalAlpha = .78;
    ctx.font = '600 30px Inter, sans-serif';
    ctx.fillText('KAWA · 3D', lado / 2, 434);

    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 4;
    return textura;
}

function geometriaDe(id) {
    switch (id) {
        case 'esfera': return new THREE.SphereGeometry(1.05, 48, 32);
        case 'toro': return new THREE.TorusGeometry(0.86, 0.34, 24, 64);
        case 'cono': return new THREE.ConeGeometry(0.98, 1.75, 48);
        case 'cilindro': return new THREE.CylinderGeometry(0.78, 0.78, 1.65, 48);
        case 'octaedro': return new THREE.OctahedronGeometry(1.18, 0);
        default: return new THREE.BoxGeometry(1.65, 1.65, 1.65);
    }
}

function crearMalla(figura, pal) {
    const geometria = geometriaDe(figura.id);
    const esCubo = figura.id === 'cubo';

    const material = esCubo
        ? new THREE.MeshStandardMaterial({
            map: texturaKP3D(pal),
            roughness: .42,
            metalness: .08
        })
        : new THREE.MeshStandardMaterial({
            color: figura.color === 'azul' ? pal.azul : pal.verde,
            roughness: .3,
            metalness: .18
        });

    const malla = new THREE.Mesh(geometria, material);
    malla.userData.esCubo = esCubo;
    malla.userData.colorTipo = figura.color;

    let lineas;
    if (figura.id === 'esfera') {
        lineas = new THREE.LineSegments(
            new THREE.WireframeGeometry(new THREE.SphereGeometry(1.055, 18, 12)),
            new THREE.LineBasicMaterial({ color: pal.borde, transparent: true, opacity: .2 })
        );
    } else if (figura.id === 'toro') {
        lineas = new THREE.LineSegments(
            new THREE.WireframeGeometry(new THREE.TorusGeometry(0.87, 0.35, 10, 24)),
            new THREE.LineBasicMaterial({ color: pal.borde, transparent: true, opacity: .22 })
        );
    } else {
        lineas = new THREE.LineSegments(
            new THREE.EdgesGeometry(geometria),
            new THREE.LineBasicMaterial({ color: pal.borde, transparent: true, opacity: .5 })
        );
    }

    malla.add(lineas);
    return malla;
}

function liberar(objeto) {
    objeto.traverse((nodo) => {
        if (nodo.geometry) nodo.geometry.dispose();
        if (nodo.material) {
            const materiales = Array.isArray(nodo.material) ? nodo.material : [nodo.material];
            for (const material of materiales) {
                if (material.map) material.map.dispose();
                material.dispose();
            }
        }
    });
}

export function montarHero3D(contenedor) {
    if (!contenedor) return;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance'
        });
    } catch (error) {
        console.warn('Sin WebGL para el visor 3D:', error.message);
        return;
    }

    let pal = paleta(temaActual());
    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camara.position.set(0, 0, 6);

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));

    const luzAmbiente = new THREE.HemisphereLight(0xffffff, 0x9fb8ad, 1.1);
    const luzPrincipal = new THREE.DirectionalLight(0xffffff, 2.2);
    luzPrincipal.position.set(3.5, 5, 4);
    const luzRelleno = new THREE.DirectionalLight(0x9fc4e0, 1.3);
    luzRelleno.position.set(-4, -1.5, -3);
    const luzVerde = new THREE.PointLight(0x8fd3b0, 10, 14, 2);
    luzVerde.position.set(-2.5, 2.5, 2.5);
    escena.add(luzAmbiente, luzPrincipal, luzRelleno, luzVerde);

    const grupo = new THREE.Group();
    grupo.rotation.set(-0.18, 0.62, 0);
    escena.add(grupo);

    let figuraActual = 'cubo';
    let mallaActual = crearMalla(FIGURAS[0], pal);
    grupo.add(mallaActual);

    let arrastrando = false;
    let xPrevio = 0;
    let yPrevio = 0;
    let velX = 0;
    let velY = 0;
    let escala = 1;
    let visible = true;
    const movimientoReducido = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const lienzo = renderer.domElement;
    lienzo.tabIndex = 0;
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('aria-label',
        'Figura 3D de KP3D. Arrastra para girarla o usa las flechas del teclado.');
    contenedor.replaceChildren(lienzo);

    const pista = contenedor.parentElement?.querySelector('.float-note.one');
    if (pista) pista.textContent = 'Arrastra para girar';

    function ajustar() {
        const ancho = contenedor.clientWidth || 1;
        const alto = contenedor.clientHeight || 1;
        renderer.setSize(ancho, alto, false);
        camara.aspect = ancho / alto;
        camara.updateProjectionMatrix();
    }

    const observadorTamano = new ResizeObserver(ajustar);
    observadorTamano.observe(contenedor);
    ajustar();

    // --- Controles de figura ---
    const controles = document.createElement('div');
    controles.className = 'hero-3d-controles';
    controles.setAttribute('role', 'group');
    controles.setAttribute('aria-label', 'Elige la figura 3D');

    const botones = new Map();
    for (const figura of FIGURAS) {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.textContent = figura.nombre;
        boton.setAttribute('aria-pressed', String(figura.id === figuraActual));
        boton.addEventListener('click', () => seleccionar(figura.id));
        controles.appendChild(boton);
        botones.set(figura.id, boton);
    }
    contenedor.parentElement?.appendChild(controles);

    function actualizarBotones() {
        for (const [id, boton] of botones) {
            boton.setAttribute('aria-pressed', String(id === figuraActual));
        }
    }

    function seleccionar(id) {
        if (id === figuraActual) return;
        const figura = FIGURAS.find(f => f.id === id);
        if (!figura) return;

        figuraActual = id;
        if (mallaActual) {
            grupo.remove(mallaActual);
            liberar(mallaActual);
        }
        mallaActual = crearMalla(figura, pal);
        grupo.add(mallaActual);
        grupo.rotation.set(-0.15, 0.62, 0);
        velX = velY = 0;
        escala = .72;
        actualizarBotones();
    }

    // --- Arrastre ---
    lienzo.addEventListener('pointerdown', (evento) => {
        arrastrando = true;
        xPrevio = evento.clientX;
        yPrevio = evento.clientY;
        velX = velY = 0;
        lienzo.setPointerCapture?.(evento.pointerId);
        lienzo.focus({ preventScroll: true });
    });

    lienzo.addEventListener('pointermove', (evento) => {
        if (!arrastrando) return;
        evento.preventDefault();
        const dx = evento.clientX - xPrevio;
        const dy = evento.clientY - yPrevio;
        xPrevio = evento.clientX;
        yPrevio = evento.clientY;
        grupo.rotation.y += dx * .008;
        grupo.rotation.x += dy * .008;
        velY = dx * .0009;
        velX = dy * .0009;
    });

    function soltar(evento) {
        if (!arrastrando) return;
        arrastrando = false;
        try { lienzo.releasePointerCapture?.(evento.pointerId); } catch (error) { /* ya liberado */ }
    }
    lienzo.addEventListener('pointerup', soltar);
    lienzo.addEventListener('pointercancel', soltar);

    lienzo.addEventListener('dblclick', () => {
        grupo.rotation.set(-0.18, 0.62, 0);
        velX = velY = 0;
    });

    lienzo.addEventListener('keydown', (evento) => {
        const paso = evento.shiftKey ? .3 : .12;
        if (evento.key === 'ArrowLeft') { grupo.rotation.y -= paso; evento.preventDefault(); }
        if (evento.key === 'ArrowRight') { grupo.rotation.y += paso; evento.preventDefault(); }
        if (evento.key === 'ArrowUp') { grupo.rotation.x -= paso; evento.preventDefault(); }
        if (evento.key === 'ArrowDown') { grupo.rotation.x += paso; evento.preventDefault(); }
        if (evento.key === 'Home') { grupo.rotation.set(-0.18, 0.62, 0); evento.preventDefault(); }
    });

    // --- Tema claro / oscuro ---
    function aplicarTema() {
        pal = paleta(temaActual());
        escena.traverse((nodo) => {
            if (!nodo.material) return;
            const materiales = Array.isArray(nodo.material) ? nodo.material : [nodo.material];
            for (const material of materiales) {
                if (nodo.isLineSegments) {
                    material.color.setHex(pal.borde);
                } else if (nodo.userData.esCubo) {
                    if (material.map) material.map.dispose();
                    material.map = texturaKP3D(pal);
                    material.needsUpdate = true;
                } else {
                    material.color.setHex(nodo.userData.colorTipo === 'azul' ? pal.azul : pal.verde);
                }
            }
        });
        luzRelleno.color.setHex(pal.azul);
        luzVerde.color.setHex(pal.verde);
    }

    const observadorTema = new MutationObserver(aplicarTema);
    observadorTema.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
    });

    // --- Solo se dibuja cuando el hero está en pantalla ---
    if ('IntersectionObserver' in globalThis) {
        const observadorVista = new IntersectionObserver(([entrada]) => {
            visible = entrada.isIntersecting;
        }, { threshold: 0.05 });
        observadorVista.observe(contenedor);
    }

    // --- Bucle ---
    const reloj = new THREE.Clock();
    function animar() {
        requestAnimationFrame(animar);
        const delta = Math.min(reloj.getDelta(), .05);
        if (!visible || document.hidden) return;

        if (!arrastrando) {
            grupo.rotation.y += velY;
            grupo.rotation.x += velX;
            velX *= .94;
            velY *= .94;
            if (Math.abs(velX) < .0004) velX = 0;
            if (Math.abs(velY) < .0004) velY = 0;
            if (!movimientoReducido && velX === 0 && velY === 0) {
                grupo.rotation.y += delta * .35;
            }
        }

        grupo.rotation.x = Math.max(-1.2, Math.min(1.2, grupo.rotation.x));
        escala += (1 - escala) * .14;
        grupo.scale.setScalar(escala);
        renderer.render(escena, camara);
    }
    animar();
}
