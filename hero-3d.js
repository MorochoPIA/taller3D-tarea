// ============================================================
// VISOR 3D DEL HERO
// ============================================================
// Seis figuras con el sello KP3D, cada una con forma de objeto cotidiano:
// caja, balón, dona, pirámide, taza de café y diamante. El título muestra
// el nombre geométrico y los botones el nombre del objeto. Se giran con el
// ratón/dedo y se cambia de figura con los botones de abajo. Three.js se
// sirve desde `assets/vendor/` para que la portada siga funcionando sin CDN.
//
// Si WebGL o el módulo fallan, el HTML deja el cubo CSS de respaldo y este
// archivo simplemente no reemplaza nada.

import * as THREE from './assets/vendor/three.module.min.js';

const FIGURAS = [
    { id: 'cubo', titulo: 'Cubo', objeto: 'Caja', repeticiones: [1, 1] },
    { id: 'esfera', titulo: 'Esfera', objeto: 'Balón', repeticiones: [2, 1] },
    { id: 'toro', titulo: 'Toro', objeto: 'Dona', repeticiones: [3, 1] },
    { id: 'cono', titulo: 'Cono', objeto: 'Pirámide', repeticiones: [4, 1] },
    { id: 'cilindro', titulo: 'Cilindro', objeto: 'Taza de café', repeticiones: [2, 1] },
    { id: 'octaedro', titulo: 'Octaedro', objeto: 'Diamante', repeticiones: [4, 2] }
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

// Sello de la marca: marco, rombo y los textos KP3D / KAWA · 3D. El bloque
// va centrado en la cara para que no se salga en las figuras curvas. Se usa
// en todas las figuras y se redibuja al cambiar de tema.
function texturaMarca(pal, repeticiones = [1, 1]) {
    const lado = 512;
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = lado;
    const ctx = lienzo.getContext('2d');

    ctx.fillStyle = pal.cara;
    ctx.fillRect(0, 0, lado, lado);

    ctx.globalAlpha = .55;
    ctx.strokeStyle = pal.caraBorde;
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, lado - 40, lado - 40);
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(lado / 2, 180);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = pal.tinta;
    ctx.lineWidth = 12;
    ctx.strokeRect(-70, -70, 140, 140);
    ctx.restore();

    ctx.fillStyle = pal.tinta;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 96px "Space Grotesk", Inter, sans-serif';
    ctx.fillText('KP3D', lado / 2, 330);

    ctx.globalAlpha = .78;
    ctx.font = '600 26px Inter, sans-serif';
    ctx.fillText('KAWA · 3D', lado / 2, 392);

    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 4;
    textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
    textura.repeat.set(repeticiones[0] || 1, repeticiones[1] || 1);
    return textura;
}

function geometriaDe(id) {
    switch (id) {
        case 'esfera': return new THREE.SphereGeometry(1.05, 48, 32);
        case 'toro': return new THREE.TorusGeometry(0.86, 0.34, 24, 64);
        case 'cono': {
            // Pirámide de base cuadrada: cuatro caras con el sello completo.
            const geometria = new THREE.ConeGeometry(1.08, 1.72, 4);
            geometria.rotateY(Math.PI / 4);
            return geometria;
        }
        case 'cilindro': return new THREE.CylinderGeometry(0.78, 0.78, 1.6, 48);
        case 'octaedro': {
            const geometria = new THREE.OctahedronGeometry(1.18, 0);
            geometria.scale(1, 1.08, 1);
            return geometria;
        }
        default: return new THREE.BoxGeometry(1.72, 1.5, 1.62);
    }
}

function materialMarca(pal, repeticiones) {
    return new THREE.MeshStandardMaterial({
        map: texturaMarca(pal, repeticiones),
        roughness: .42,
        metalness: .08
    });
}

function materialColor(hex) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness: .38, metalness: .12 });
}

// Piezas extra que convierten la figura geométrica en el objeto cotidiano.
function agregarDetalles(figura, malla, pal, geometria) {
    switch (figura.id) {
        case 'esfera': {
            // Costuras de balón.
            for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) {
                const costura = new THREE.Mesh(
                    new THREE.TorusGeometry(1.056, 0.012, 6, 96),
                    materialColor(pal.borde)
                );
                costura.rotation.set(rx, ry, 0);
                costura.userData.tipoColor = 'borde';
                malla.add(costura);
            }
            break;
        }
        case 'toro': {
            // Chispas sobre la dona.
            const tipos = ['verde', 'azul', 'borde'];
            for (let i = 0; i < 16; i++) {
                const ang = (i / 16) * Math.PI * 2;
                const chispa = new THREE.Mesh(
                    new THREE.CapsuleGeometry(0.02, 0.055, 4, 8),
                    materialColor(pal.verde)
                );
                chispa.position.set(Math.cos(ang) * 0.86, Math.sin(ang) * 0.86, 0.345);
                chispa.rotation.set(ang * 1.3, ang * 0.7, ang);
                chispa.userData.tipoColor = tipos[i % tipos.length];
                malla.add(chispa);
            }
            break;
        }
        case 'cilindro': {
            // Asa, borde y café de la taza. El asa se coloca al lado derecho
            // de la pose inicial para que la taza se reconozca de una.
            // Compensa la pose inicial del grupo para que quede al lado derecho.
            const anguloAsa = 0.62;
            const asa = new THREE.Mesh(
                new THREE.TorusGeometry(0.36, 0.08, 14, 40),
                materialColor(pal.verde)
            );
            asa.position.set(Math.cos(anguloAsa) * 0.82, 0.02, Math.sin(anguloAsa) * 0.82);
            asa.rotation.y = anguloAsa;
            asa.userData.tipoColor = 'verde';
            malla.userData.asa = asa;
            malla.add(asa);

            const borde = new THREE.Mesh(
                new THREE.TorusGeometry(0.78, 0.035, 10, 64),
                materialColor(pal.borde)
            );
            borde.rotation.x = Math.PI / 2;
            borde.position.y = 0.8;
            borde.userData.tipoColor = 'borde';
            malla.add(borde);

            const cafe = new THREE.Mesh(
                new THREE.CylinderGeometry(0.72, 0.72, 0.02, 48),
                materialColor(pal.caraBorde)
            );
            cafe.position.y = 0.775;
            cafe.userData.tipoColor = 'borde';
            malla.add(cafe);
            break;
        }
    }

    // Contorno de la figura principal.
    if (figura.id === 'toro') {
        malla.add(new THREE.LineSegments(
            new THREE.WireframeGeometry(new THREE.TorusGeometry(0.87, 0.35, 10, 24)),
            new THREE.LineBasicMaterial({ color: pal.borde, transparent: true, opacity: .22 })
        ));
    } else if (figura.id === 'esfera') {
        malla.add(new THREE.LineSegments(
            new THREE.WireframeGeometry(new THREE.SphereGeometry(1.055, 18, 12)),
            new THREE.LineBasicMaterial({ color: pal.borde, transparent: true, opacity: .16 })
        ));
    } else {
        malla.add(new THREE.LineSegments(
            new THREE.EdgesGeometry(geometria),
            new THREE.LineBasicMaterial({ color: pal.borde, transparent: true, opacity: .5 })
        ));
    }
}

function crearMalla(figura, pal) {
    const geometria = geometriaDe(figura.id);
    const malla = new THREE.Mesh(geometria, materialMarca(pal, figura.repeticiones));
    malla.userData.repeticiones = figura.repeticiones;
    agregarDetalles(figura, malla, pal, geometria);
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

    const titulo = contenedor.parentElement?.querySelector('.hero-3d-titulo');

    function actualizarTitulo(figura) {
        if (titulo) titulo.textContent = figura.titulo;
        lienzo.setAttribute('aria-label',
            `Vista 3D de ${figura.objeto}. Arrastra para girarla o usa las flechas del teclado.`);
    }
    actualizarTitulo(FIGURAS[0]);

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
    controles.setAttribute('aria-label', 'Elige qué quieres crear');

    const botones = new Map();
    for (const figura of FIGURAS) {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.textContent = figura.objeto;
        boton.title = `${figura.titulo} · ${figura.objeto}`;
        boton.setAttribute('aria-label', `${figura.objeto} (${figura.titulo})`);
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
        actualizarTitulo(figura);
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
                } else if (material.map) {
                    material.map.dispose();
                    material.map = texturaMarca(pal, nodo.userData.repeticiones);
                    material.needsUpdate = true;
                } else if (nodo.userData.tipoColor) {
                    const tipo = nodo.userData.tipoColor;
                    material.color.setHex(tipo === 'azul' ? pal.azul
                        : tipo === 'borde' ? pal.borde : pal.verde);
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

        // El asa de la taza se queda al lado derecho y de frente, para que la
        // figura se reconozca como taza en cualquier momento del giro.
        const asa = mallaActual?.userData.asa;
        if (asa) {
            const giro = grupo.rotation.y;
            asa.position.set(Math.cos(giro) * 0.82, 0.02, Math.sin(giro) * 0.82);
            asa.rotation.y = -giro;
        }

        escala += (1 - escala) * .14;
        grupo.scale.setScalar(escala);
        renderer.render(escena, camara);
    }
    animar();
}
