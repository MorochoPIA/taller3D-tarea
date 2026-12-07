import { entrar, registrar, salir, perfilDe, sesionActual } from './sesion-fachada.js';
import {
    listarOrdenes,
    crearOrden,
    vincularInvitado,
    agregarMensaje,
    listarCatalogo,
    sincronizar
} from './datos-fachada.js';
import { detectarModo, mostrarModoDatos } from './config.js';
import {
    optimizarPromptConGemini,
    generarImagen2D,
    prepararImagenPara3D,
    generarModelo3D,
    estadoIa
} from './ai-3d.js';

// ==========================================
// 1. CONFIGURACIÓN, TARIFAS Y CONTEXTOS IA
// ==========================================
const WHATSAPP_TALLER = "584245040671"; // Número del taller (formato internacional sin +)
const MAX_IMG_BYTES = 5 * 1024 * 1024;
const TIPOS_IMG_PERMITIDOS = ['image/png', 'image/jpeg', 'image/webp'];
const DOMINIOS_MODELO_3D = ['gradio.live', 'hf.space', 'huggingface.co'];

let blobImagenSubida = null;
let blobImagenPreparada = null;
let urlModeloGenerado = null;

// La sesión puede ser local (modo demostración) o contra la API/PostgreSQL,
// según `config.js`. No se guarda ningún perfil ni clave a mano en localStorage.
let usuarioActual = null;
let accionPendiente = null; // Se retoma después de iniciar sesión, sin recargar la página.
let chatAbierto = null;    // Orden cuyo chat queda desplegado tras enviar un mensaje.
let pedidosSeq = 0;        // Descarta respuestas viejas al refrescar "Mis Pedidos".
try {
    const sesion = await sesionActual();
    if (sesion) usuarioActual = perfilDe(sesion.user);
} catch (error) {
    console.warn('No se pudo restaurar la sesión:', error.message);
}

// El admin trabaja en el panel del taller, no en el cotizador.
if (usuarioActual?.rol === 'admin') {
    window.location.replace('taller.html');
}

// Una cuenta creada con Google puede llegar sin teléfono ni cédula:
// se termina de completar en la pantalla de acceso.
if (usuarioActual && usuarioActual.perfilCompleto === false) {
    window.location.replace('login.html?modo=completar');
}

try {
    mostrarModoDatos(await detectarModo());
} catch (error) {
    console.warn('No se pudo detectar el modo de datos:', error.message);
}

// Si la API está arriba pero al servidor le falta la clave de IA, se avisa
// desde el principio. Así el invitado no pulsa el botón para nada.
try {
    const estado = await estadoIa();
    const status = document.getElementById('status-ia');
    if (estado && !estado.imagen && status && !status.textContent.trim()) {
        status.textContent = 'La generación 2D no está configurada todavía: '
            + (estado.motivos?.imagen || 'falta la clave de IA en el servidor.');
    }
} catch (error) {
    // Sin API o sin internet: el aviso aparece al intentar generar.
}

// Un invitado puede pedir sin cuenta; al registrarse, sus pedidos se le asocian.
const TOKEN_INVITADO = 'kawa_invitado_token';
function tokenInvitado() {
    let token = localStorage.getItem(TOKEN_INVITADO);
    if (!token) {
        token = globalThis.crypto?.randomUUID
            ? crypto.randomUUID()
            : 'inv-' + Date.now() + '-' + Math.random().toString(36).slice(2);
        localStorage.setItem(TOKEN_INVITADO, token);
    }
    return token;
}

// Solo se aceptan URL https de los dominios que devuelve el motor 3D.
function urlModeloSegura(url) {
    try {
        const destino = new URL(url);
        if (destino.protocol !== 'https:') return false;
        return DOMINIOS_MODELO_3D.some(
            dominio => destino.hostname === dominio || destino.hostname.endsWith('.' + dominio)
        );
    } catch (error) {
        return false;
    }
}

// ADR-005: Borrador + seis estados del SRS RF4. No usar texto libre en el cliente.
const ESTADOS_ORDEN = Object.freeze({
    BORRADOR: 'Borrador',
    PENDIENTE_PAGO: 'Pendiente de Pago',
    EN_COLA: 'En Cola',
    IMPRIMIENDO: 'Imprimiendo',
    CONTROL_CALIDAD: 'Control de Calidad',
    LISTO_ENTREGA: 'Listo para Entrega',
    ENVIADO: 'Enviado',
    ENTREGADO: 'Entregado' // Confirmación del despachador (o del admin)
});

// Reparte el total en dos mitades exactas, sin perder centavos:
// si el total es impar en centavos, el centavo extra va al saldo.
function dividirPago(totalUsd) {
    const centavos = Math.round(Number(totalUsd) * 100);
    const anticipo = Math.floor(centavos / 2);
    return {
        anticipo: (anticipo / 100).toFixed(2),
        saldo: ((centavos - anticipo) / 100).toFixed(2)
    };
}

// ##### RF2: sustituir por el motor de costeo real (volumen, gramos, horas de máquina,
// energía, desgaste y margen). Estas tarifas son el cálculo provisional actual.
// Tarifas base calibradas con tus precios reales de Barinas
const TARIFAS = {
    'letrero_neon': 0.045,     // Ej: 50x20cm -> ~$45
    'letrero_pvc': 0.015,      // Ej: 60x60cm -> ~$50
    'letrero_3d': 0.04,        // Ej: 50x15cm -> ~$30
    'figura': 0.08,
    'reconocimiento_3d': 25.0, // Precio base por unidad (20cm 100% 3D)
    'reconocimiento_2d': 12.0  // Precio base por unidad (plano 2D)
};

// Reverse-Prompting calibrado con tus fotos reales
const CONTEXTOS_TALLER = {
    'letrero_neon': "Realistic 3D product render of a custom Neon Flex LED sign mounted on a 3D-printed white PLA plastic channel base (NOT a solid clear acrylic sheet). Visible thin 3D-printed plastic borders, routed channels holding the glowing silicone neon LED tubes, and small structural connector bars joining the letters at the bottom. High contrast, studio lighting.",
    'letrero_pvc': "Realistic 3D product render of a circular or custom-cut flat PVC/Acrylic wall sign with crisp printed adhesive vinyl graphics on a matte surface, featuring soft indirect backlit LED halo glow around the outer rim.",
    'letrero_3d': "Realistic 3D product render of thick extruded cursive 3D letters made of solid matte PLA plastic (3D printed texture), joined together as a solid piece with sharp edges and visible 2-3cm depth.",
    'llavero': "Realistic 3D product render of a custom 3D printed flat plastic keychain (4-5cm style) with a clean white base plate, raised colorful extruded 3D lettering/icon details, and a small metallic key ring attached at the top hole.",
    'figura': "Realistic 3D product render of a custom 3D printed multi-color sign or figure with a solid flat base plate, raised glossy and matte PLA plastic volumetric elements, clean geometric edges.",
    'reconocimiento_3d': "Realistic 3D product render of a custom 3D printed professional recognition trophy with a solid black rectangular base featuring crisp white engraved text, supporting a detailed multi-color fully 3D printed sculpture on top.",
    'reconocimiento_2d': "Realistic 3D product render of a custom 3D printed flat-style recognition award with a solid white rectangular base featuring black text, supporting a vertical 2D extruded black PLA silhouette or logo on top."
};

// ==========================================
// 2. CONTROLADOR DE BARRA DE PROGRESO Y LOADER
// ==========================================
let intervaloProgreso = null;
let porcentajeActual = 0;
let segundosTranscurridos = 0;

function iniciarProgreso(estimadoSeg = 15, mensajeInicial = "Iniciando...") {
    detenerIntervalo();
    porcentajeActual = 8;
    segundosTranscurridos = 0;

    const wrap = document.getElementById('barra-progreso-wrap');
    const loader = document.getElementById('visor-loader');
    const status = document.getElementById('status-ia');

    if (wrap) wrap.classList.add('active');
    if (loader) loader.classList.add('active');
    if (status) status.textContent = '⏳ ' + mensajeInicial;

    actualizarUIProgreso(porcentajeActual, estimadoSeg, mensajeInicial);

    intervaloProgreso = setInterval(() => {
        segundosTranscurridos++;
        // Avance asintótico: se acerca a 94% sin llegar a 100% hasta que termine la API
        if (porcentajeActual < 94) {
            const incremento = Math.max(0.6, (94 - porcentajeActual) / (estimadoSeg * 0.7));
            porcentajeActual = Math.min(94, porcentajeActual + incremento);
        }
        actualizarUIProgreso(porcentajeActual, estimadoSeg);
    }, 1000);
}

function setHitoProgreso(porcentajeMinimo, mensaje, estimadoSeg = 15) {
    if (porcentajeMinimo > porcentajeActual) {
        porcentajeActual = porcentajeMinimo;
    }
    const status = document.getElementById('status-ia');
    const loaderTexto = document.getElementById('loader-texto');
    if (status) status.textContent = '⏳ ' + mensaje;
    if (loaderTexto) loaderTexto.textContent = mensaje;
    actualizarUIProgreso(porcentajeActual, estimadoSeg);
}

function finalizarProgreso(exito, mensajeFinal) {
    detenerIntervalo();
    const wrap = document.getElementById('barra-progreso-wrap');
    const fill = document.getElementById('barra-progreso-fill');
    const pct = document.getElementById('progreso-porcentaje');
    const tiempo = document.getElementById('progreso-tiempo');
    const loader = document.getElementById('visor-loader');
    const status = document.getElementById('status-ia');

    if (loader) loader.classList.remove('active');
    if (status) status.textContent = (exito ? '' : 'Error: ') + mensajeFinal;

    if (exito && fill && pct && tiempo) {
        fill.style.width = '100%';
        pct.textContent = '100%';
        tiempo.textContent = `Completado en ${segundosTranscurridos}s`;
        setTimeout(() => { if (wrap) wrap.classList.remove('active'); }, 2500);
    } else if (wrap) {
        wrap.classList.remove('active');
    }
}

function actualizarUIProgreso(pctVal, estimadoSeg, textoLoader = null) {
    const fill = document.getElementById('barra-progreso-fill');
    const pct = document.getElementById('progreso-porcentaje');
    const tiempo = document.getElementById('progreso-tiempo');
    const loaderTexto = document.getElementById('loader-texto');

    const redondeado = Math.round(pctVal);
    if (fill) fill.style.width = `${redondeado}%`;
    if (pct) pct.textContent = `${redondeado}%`;
    if (tiempo) tiempo.textContent = `Tiempo: ${segundosTranscurridos}s / ~${estimadoSeg}s`;
    if (textoLoader && loaderTexto) loaderTexto.textContent = textoLoader;
}

function detenerIntervalo() {
    if (intervaloProgreso) {
        clearInterval(intervaloProgreso);
        intervaloProgreso = null;
    }
}

// ==========================================
// 3. SESIÓN Y NAVEGACIÓN
// ==========================================
// El panel del taller ya no carga este módulo: usa `panel.js`.
const areaUsuario = document.getElementById('nav-sesion');

// Cotizar es libre para invitados. El 3D sí exige cuenta: este aviso y la
// etiqueta del botón cambian según haya sesión o no.
function actualizarAccesoIa() {
    const aviso = document.getElementById('aviso-invitado');
    if (aviso) aviso.hidden = Boolean(usuarioActual);

    const btn3D = document.getElementById('btn-generar-3d');
    if (btn3D) {
        btn3D.textContent = usuarioActual ? 'Convertir a 3D' : 'Convertir a 3D · requiere cuenta';
        btn3D.setAttribute('title', usuarioActual
            ? 'Generar el modelo 3D del diseño actual'
            : 'Inicia sesión o regístrate para generar el modelo 3D');
    }
}

function actualizarNavUsuario() {
    const receptor = document.getElementById('nombre-receptor');
    if (receptor && !receptor.value.trim() && usuarioActual?.nombre) {
        receptor.value = usuarioActual.nombre;
    }
    if (!areaUsuario) return;

    if (!usuarioActual) {
        const enlaceEntrar = document.createElement('a');
        enlaceEntrar.className = 'btn-outline';
        enlaceEntrar.textContent = 'Entrar';
        const destino = window.location.pathname.split('/').pop() + window.location.search;
        enlaceEntrar.href = `login.html?next=${encodeURIComponent(destino)}`;
        areaUsuario.replaceChildren(enlaceEntrar);
        return;
    }

    const saludo = document.createElement('span');
    saludo.style.cssText = 'color: var(--text-muted); font-size: 0.88rem;';
    saludo.textContent = `Hola, ${String(usuarioActual.nombre || 'Cliente').split(' ')[0]} (${usuarioActual.rol})`;

    const nodos = [saludo];

    if (['admin', 'operador', 'despachador'].includes(usuarioActual.rol)) {
        const enlacePanel = document.createElement('a');
        enlacePanel.className = 'btn-outline';
        enlacePanel.href = 'taller.html';
        enlacePanel.textContent = 'Panel del taller';
        nodos.push(enlacePanel);
    } else {
        const enlacePanel = document.createElement('a');
        enlacePanel.className = 'btn-outline';
        enlacePanel.href = 'cliente.html';
        enlacePanel.textContent = 'Mi panel';
        nodos.push(enlacePanel);
    }

    const botonSalir = document.createElement('button');
    botonSalir.className = 'btn-outline';
    botonSalir.type = 'button';
    botonSalir.textContent = 'Salir';
    botonSalir.addEventListener('click', () => window.cerrarSesion());
    nodos.push(botonSalir);

    areaUsuario.replaceChildren(...nodos);
}

actualizarNavUsuario();
actualizarAccesoIa();
if (usuarioActual) cargarMisPedidos();

window.cerrarSesion = async function () {
    try {
        await salir();
    } catch (error) {
        console.warn('No se pudo cerrar la sesión en el servidor:', error.message);
    }
    window.location.reload();
};

let modoAuth = 'login';

function pintarModoAuth() {
    document.getElementById('modal-title').textContent = modoAuth === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta';
    document.getElementById('btn-auth-action').textContent = modoAuth === 'login' ? 'Entrar' : 'Registrarse';
    document.getElementById('auth-toggle-text').textContent = modoAuth === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?';
    document.getElementById('auth-toggle-link').textContent = modoAuth === 'login' ? 'Regístrate' : 'Inicia Sesión';
    document.getElementById('form-register-fields').style.display = modoAuth === 'login' ? 'none' : 'block';
}

window.abrirModalAuth = function (modo = 'login', aviso = '') {
    modoAuth = modo;
    pintarModoAuth();
    const nota = document.getElementById('auth-aviso');
    if (nota) {
        nota.textContent = aviso;
        nota.hidden = !aviso;
    }
    document.getElementById('modal-auth')?.classList.add('active');
};

// Atajo de demostración: llena las credenciales del rol elegido.
document.getElementById('demo-cuentas')?.addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-email]');
    if (!boton) return;
    modoAuth = 'login';
    pintarModoAuth();
    document.getElementById('auth-email').value = boton.dataset.email;
    document.getElementById('auth-clave').value = boton.dataset.clave;
});

document.getElementById('modal-auth')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-auth') document.getElementById('modal-auth').classList.remove('active');
});

document.getElementById('auth-toggle-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    modoAuth = modoAuth === 'login' ? 'register' : 'login';
    pintarModoAuth();
});

document.getElementById('btn-auth-action')?.addEventListener('click', async () => {
    const email = document.getElementById('auth-email').value.trim();
    const clave = document.getElementById('auth-clave').value;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return alert('Correo inválido. Ejemplo: cliente@correo.com');
    }
    if (clave.length < 8) return alert('La clave debe tener al menos 8 caracteres.');
    if (clave.length > 200) return alert('La clave es demasiado larga.');

    const btn = document.getElementById('btn-auth-action');
    const textoOriginal = modoAuth === 'login' ? 'Entrar' : 'Registrarse';
    btn.textContent = 'Procesando...';
    btn.disabled = true;

    try {
        if (modoAuth === 'login') {
            const perfil = await entrar({ email, clave });
            aplicarSesion(perfil);
        } else {
            const nombre = document.getElementById('auth-nombre').value.trim();
            const telefono = document.getElementById('auth-telefono').value.trim();
            const cedula = document.getElementById('auth-cedula').value.trim();

            if (nombre.length < 3 || nombre.length > 80) {
                throw new Error('El nombre debe tener entre 3 y 80 caracteres.');
            }
            if (!/^0\d{3}-?\d{7}$/.test(telefono)) {
                throw new Error('Teléfono inválido. Ejemplo: 0424-1234567.');
            }
            if (!/^\d{7,9}$/.test(cedula)) {
                throw new Error('Cédula inválida: 7 a 9 dígitos, sin puntos ni espacios.');
            }

            const resultado = await registrar({ email, clave, nombre, telefono, cedula });
            if (resultado.requiereConfirmacion) {
                alert('Cuenta creada. Revisa tu correo y confirma la cuenta antes de entrar.');
                btn.textContent = textoOriginal;
                btn.disabled = false;
                return;
            }

            // Formaliza los pedidos que hizo como invitado en este navegador.
            const vinculadas = await vincularInvitado(tokenInvitado(), resultado.perfil);
            aplicarSesion(resultado.perfil);
            if (vinculadas > 0) {
                alert(`Cuenta creada. Se formalizaron ${vinculadas} pedido(s) que tenías como invitado.`);
            }
        }
    } catch (error) {
        alert('Error: ' + error.message);
        btn.textContent = textoOriginal;
        btn.disabled = false;
    }
});

const paramsAuth = new URLSearchParams(window.location.search);
const nextAuth = paramsAuth.get('next');
const nextAuthSeguro = (() => {
    if (!nextAuth) return '';
    try {
        const url = new URL(nextAuth, window.location.origin);
        if (url.origin !== window.location.origin) return '';
        return url.pathname.startsWith('/') ? url.pathname + url.search : '';
    } catch { return ''; }
})();

function aplicarSesion(perfil) {
    usuarioActual = perfil;
    document.getElementById('modal-auth')?.classList.remove('active');
    actualizarNavUsuario();
    actualizarAccesoIa();
    cargarMisPedidos();

    // El admin no usa el cotizador: al entrar pasa directo al panel del taller.
    if (perfil?.rol === 'admin') {
        window.location.href = 'taller.html';
        return;
    }

    // Cuenta de Google sin teléfono/cédula: primero completa el perfil.
    if (perfil?.perfilCompleto === false) {
        window.location.href = 'login.html?modo=completar';
        return;
    }

    if (nextAuthSeguro && !window.location.pathname.endsWith(nextAuthSeguro.split('?')[0])) {
        window.location.href = nextAuthSeguro;
        return;
    }

    // Si el usuario venía confirmando un pedido, se retoma sin perder lo escrito.
    const pendiente = accionPendiente;
    accionPendiente = null;
    if (typeof pendiente === 'function') pendiente();
}

const authSolicitado = paramsAuth.get('auth');
if ((authSolicitado === 'login' || authSolicitado === 'register') && !usuarioActual) {
    // Los enlaces viejos `cotizar.html?auth=...` ahora pasan por la pantalla normal de acceso.
    const destino = new URL(window.location.href);
    destino.searchParams.delete('auth');
    destino.searchParams.delete('next');
    const siguiente = encodeURIComponent(
        destino.pathname.split('/').pop() + destino.search
    );
    const modo = authSolicitado === 'register' ? 'modo=registro&' : '';
    window.location.replace(`login.html?${modo}next=${siguiente}`);
}

// ==========================================
// 4. COTIZADOR INTELIGENTE Y PESTAÑAS
// ==========================================
window.switchTab = function (tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    if (tabName === 'pedidos') {
        document.querySelectorAll('.tab-btn')[1]?.classList.add('active');
        document.getElementById('tab-pedidos')?.classList.add('active');
        sincronizar();
        cargarMisPedidos();
    } else {
        document.querySelectorAll('.tab-btn')[0]?.classList.add('active');
        document.getElementById('tab-ai')?.classList.add('active');
    }
};

// ==========================================
// CATÁLOGO DE PEDIDOS RÁPIDOS
// ==========================================
let productosCatalogo = [];
let productoElegido = null;
const extrasElegidos = new Set();

const dinero = valor => `$${(Number(valor) || 0).toFixed(2)}`;

function precioUnitarioElegido() {
    if (!productoElegido) return 0;
    let unitario = Number(productoElegido.precio) || 0;
    (productoElegido.extras || []).forEach(extra => {
        if (extrasElegidos.has(extra.nombre)) unitario += Number(extra.precio) || 0;
    });
    return Math.round(unitario * 100) / 100;
}

function renderCatalogo() {
    const lista = document.getElementById('catalogo-lista');
    const vacio = document.getElementById('catalogo-vacio');
    if (!lista) return;

    const activos = productosCatalogo.filter(producto => producto.activo !== false);
    if (!activos.length) {
        lista.replaceChildren();
        if (vacio) vacio.hidden = false;
        return;
    }
    if (vacio) vacio.hidden = true;

    const fragmento = document.createDocumentFragment();
    activos.forEach(producto => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'catalogo-card';
        boton.dataset.id = String(producto.id);
        if (productoElegido && Number(productoElegido.id) === Number(producto.id)) {
            boton.classList.add('activo');
        }

        const foto = document.createElement('span');
        foto.className = 'catalogo-foto';
        if (producto.imagen) {
            const img = document.createElement('img');
            img.src = producto.imagen;
            img.alt = producto.nombre;
            img.loading = 'lazy';
            foto.appendChild(img);
        }

        const datos = document.createElement('span');
        datos.className = 'catalogo-datos';
        const nombre = document.createElement('strong');
        nombre.textContent = producto.nombre;
        const tamano = document.createElement('small');
        tamano.textContent = producto.tamano || 'Medida estándar';
        const precio = document.createElement('span');
        precio.className = 'precio';
        precio.textContent = `${dinero(producto.precio)} · precio fijo`;
        datos.append(nombre, tamano, precio);

        boton.append(foto, datos);
        boton.addEventListener('click', () => elegirProducto(producto));
        fragmento.appendChild(boton);
    });
    lista.replaceChildren(fragmento);
}

async function cargarCatalogo() {
    const vacio = document.getElementById('catalogo-vacio');
    try {
        productosCatalogo = await listarCatalogo();
    } catch (error) {
        productosCatalogo = [];
        if (vacio) {
            vacio.hidden = false;
            vacio.textContent = `No se pudo cargar el catálogo: ${error.message}`;
        }
    }
    renderCatalogo();
}

function renderProductoElegido() {
    const caja = document.getElementById('producto-elegido');
    if (!caja) return;
    if (!productoElegido) {
        caja.hidden = true;
        caja.replaceChildren();
        return;
    }

    caja.hidden = false;

    const foto = document.createElement('div');
    foto.className = 'foto';
    if (productoElegido.imagen) {
        const img = document.createElement('img');
        img.src = productoElegido.imagen;
        img.alt = productoElegido.nombre;
        foto.appendChild(img);
    }

    const info = document.createElement('div');
    const titulo = document.createElement('h3');
    titulo.textContent = productoElegido.nombre;
    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = `${dinero(productoElegido.precio)} · ${productoElegido.tamano || 'Medida estándar'} · precio fijo`;
    info.append(titulo, meta);

    if (productoElegido.descripcion) {
        const descripcion = document.createElement('p');
        descripcion.className = 'meta';
        descripcion.textContent = productoElegido.descripcion;
        info.appendChild(descripcion);
    }

    const extras = productoElegido.extras || [];
    if (extras.length) {
        const fila = document.createElement('div');
        fila.className = 'extras';
        extras.forEach(extra => {
            const etiqueta = document.createElement('label');
            const check = document.createElement('input');
            check.type = 'checkbox';
            check.checked = extrasElegidos.has(extra.nombre);
            check.addEventListener('change', () => {
                if (check.checked) extrasElegidos.add(extra.nombre);
                else extrasElegidos.delete(extra.nombre);
                calcularCotizacion();
            });
            const texto = document.createElement('span');
            texto.textContent = `${extra.nombre} (+${dinero(extra.precio)})`;
            etiqueta.append(check, texto);
            fila.appendChild(etiqueta);
        });
        info.appendChild(fila);
    }

    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'quitar';
    quitar.textContent = 'Quitar producto';
    quitar.addEventListener('click', () => {
        productoElegido = null;
        extrasElegidos.clear();
        renderProductoElegido();
        renderCatalogo();
        calcularCotizacion();
    });

    caja.replaceChildren(foto, info, quitar);
}

function alternarCatalogo(forzar) {
    const seccion = document.getElementById('catalogo-rapido');
    const boton = document.getElementById('btn-ver-catalogo');
    if (!seccion || !boton) return;

    const abrir = typeof forzar === 'boolean' ? forzar : seccion.hidden;
    seccion.hidden = !abrir;
    boton.setAttribute('aria-expanded', String(abrir));
    boton.textContent = abrir ? 'Ocultar catálogo' : 'Ver catálogo';
}

function elegirProducto(producto) {
    productoElegido = producto;
    extrasElegidos.clear();

    const selector = document.getElementById('tipo-producto');
    if (selector) selector.value = producto.tipo;

    renderProductoElegido();
    renderCatalogo();
    alternarCatalogo(false);
    calcularCotizacion();
}

function limpiarProductoElegido() {
    if (!productoElegido) return;
    productoElegido = null;
    extrasElegidos.clear();
    renderProductoElegido();
    renderCatalogo();
}

function calcularCotizacion() {
    const tipoSelect = document.getElementById('tipo-producto');
    if (!tipoSelect) return 0;

    const tipo = tipoSelect.value;
    const nota = document.getElementById('nota-precio');
    const camposDim = document.querySelectorAll('.campo-dim');
    const totalEl = document.getElementById('precio-total');
    const anticipoEl = document.getElementById('precio-anticipo');
    const tiposValidos = new Set([...Object.keys(TARIFAS), 'llavero']);

    const ancho = Number(document.getElementById('dim-ancho')?.value);
    const alto = Number(document.getElementById('dim-alto')?.value);
    const cantidadRaw = Number(document.getElementById('input-cantidad')?.value);
    const cantidad = Number.isFinite(cantidadRaw)
        ? Math.min(1000, Math.max(1, Math.trunc(cantidadRaw)))
        : 1;

    let totalUsd = 0;

    if (productoElegido) {
        camposDim.forEach(el => el.style.display = 'none');
        const unitario = precioUnitarioElegido();
        totalUsd = unitario * cantidad;
        if (nota) {
            const extras = [...extrasElegidos];
            nota.textContent = `Precio publicado ${dinero(productoElegido.precio)} · ${productoElegido.tamano || 'medida estándar'}.`
                + (extras.length ? ` Extras: ${extras.join(', ')}.` : '');
        }
    } else if (!tiposValidos.has(tipo)) {
        if (nota) nota.textContent = 'Tipo de producto no reconocido. Elige una opción del catálogo.';
    } else if (tipo === 'llavero') {
        camposDim.forEach(el => el.style.display = 'none');
        const precioUnit = cantidad >= 12 ? 2.20 : 3.00;
        totalUsd = precioUnit * cantidad;
        if (nota) {
            nota.textContent = cantidad >= 12
                ? `Precio por docena aplicado: $2.20 USD c/u (Tamaño estándar 4-5 cm).`
                : `Tamaño estándar 4-5 cm ($3.00 c/u). A partir de 12 unidades baja a $2.20 c/u.`;
        }
    } else if (tipo === 'reconocimiento_3d' || tipo === 'reconocimiento_2d') {
        camposDim.forEach(el => el.style.display = 'none');
        const precioUnit = TARIFAS[tipo];
        totalUsd = precioUnit * cantidad;
        if (nota) {
            nota.textContent = tipo === 'reconocimiento_3d'
                ? `Estándar 20 cm 100% 3D ($25.00 USD c/u).`
                : `Estándar plano 2D con base ($12.00 USD c/u).`;
        }
    } else {
        camposDim.forEach(el => el.style.display = 'block');
        if (!Number.isFinite(ancho) || !Number.isFinite(alto) || ancho < 5 || alto < 5) {
            if (nota) nota.textContent = 'Ancho y alto deben ser al menos 5 cm para calcular.';
        } else {
            const area = ancho * alto;
            const tarifa = TARIFAS[tipo];
            const unitario = Math.max(15, area * tarifa); // Mínimo operativo $15 para letreros
            totalUsd = unitario * cantidad;
            if (nota) nota.textContent = `Precio aproximado según área (${ancho}x${alto} cm), con margen incluido. Se ajusta al revisar tu pieza con el maker.`;
        }
    }

    const totalFmt = totalUsd.toFixed(2);
    const pago = dividirPago(totalUsd);
    if (totalEl) totalEl.textContent = `$${totalFmt} USD`;
    // ##### RF3: todavía no hay registro de pagos. El 50/50 es informativo.
    if (anticipoEl) anticipoEl.textContent = `$${pago.anticipo} USD`;
    const saldoEl = document.getElementById('precio-saldo');
    if (saldoEl) saldoEl.textContent = `$${pago.saldo} USD`;
    const btnConfirmar = document.getElementById('btn-enviar-orden');
    if (btnConfirmar) {
        btnConfirmar.textContent = totalUsd > 0
            ? `Confirmar y pagar anticipo de $${pago.anticipo}`
            : 'Confirmar Pedido';
    }
    return Number(totalFmt); // Número, no string, para la columna decimal(10,2)
}

['dim-ancho', 'dim-alto', 'input-cantidad', 'tipo-producto'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', calcularCotizacion);
});

document.getElementById('btn-ver-catalogo')?.addEventListener('click', () => alternarCatalogo());
document.getElementById('tipo-producto')?.addEventListener('change', () => {
    const tipo = document.getElementById('tipo-producto').value;
    if (productoElegido && tipo !== productoElegido.tipo) limpiarProductoElegido();
    calcularCotizacion();
});

calcularCotizacion();

// La portada enlaza aquí con ?tipo=..., para llegar con el producto ya elegido.
const tipoDesdePortada = new URLSearchParams(window.location.search).get('tipo');
if (tipoDesdePortada && document.getElementById('tipo-producto')) {
    const selector = document.getElementById('tipo-producto');
    if ([...selector.options].some(op => op.value === tipoDesdePortada)) {
        selector.value = tipoDesdePortada;
        calcularCotizacion();
    }
}

// Catálogo de ideas rápidas. Precios ya calibrados en TARIFAS, no inventados.
// ##### confirmar con el dueño los precios fijos definitivos antes de publicar.
const IDEAS_RAPIDAS = [
    { etiqueta: 'Llavero 4-5 cm · $3.00', tipo: 'llavero' },
    { etiqueta: 'Docena llaveros · $2.20 c/u', tipo: 'llavero', cantidad: 12 },
    { etiqueta: 'Trofeo 3D 20 cm · $25.00', tipo: 'reconocimiento_3d' },
    { etiqueta: 'Reconocimiento 2D · $12.00', tipo: 'reconocimiento_2d' },
    { etiqueta: 'Letrero desde $15.00', tipo: 'letrero_neon' }
];

function montarIdeasRapidas() {
    const contenedor = document.getElementById('ideas-rapidas');
    const selector = document.getElementById('tipo-producto');
    if (!contenedor || !selector) return;

    const fragmento = document.createDocumentFragment();
    IDEAS_RAPIDAS.forEach(idea => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'idea-rapida';
        boton.textContent = idea.etiqueta;
        boton.addEventListener('click', () => {
            limpiarProductoElegido();
            selector.value = idea.tipo;
            const inputCantidad = document.getElementById('input-cantidad');
            if (inputCantidad) inputCantidad.value = String(idea.cantidad || 1);
            calcularCotizacion();
            selector.focus();
        });
        fragmento.appendChild(boton);
    });
    contenedor.replaceChildren(fragmento);
}
montarIdeasRapidas();
renderProductoElegido();
cargarCatalogo();

function mostrarPreview2D(url) {
    const placeholder = document.getElementById('placeholder-2d');
    const img = document.getElementById('preview-2d');
    const visor3D = document.getElementById('visor-3d');
    const btn3D = document.getElementById('btn-generar-3d');

    if (placeholder) placeholder.style.display = 'none';
    if (visor3D) visor3D.style.display = 'none';
    if (img) {
        img.src = url;
        img.style.display = 'block';
    }
    if (btn3D) btn3D.style.display = 'block';
}

// ==========================================
// 5. ESTUDIO CREATIVO (GEMINI BLINDADO -> HUNYUAN3D)
// ==========================================
document.getElementById('input-imagen-cliente')?.addEventListener('change', (e) => {
    const status = document.getElementById('status-ia');
    const btnLimpiar = document.getElementById('btn-limpiar-img');
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    if (!TIPOS_IMG_PERMITIDOS.includes(archivo.type)) {
        e.target.value = '';
        if (status) status.textContent = 'Formato no permitido. Usa una imagen JPG, PNG o WebP.';
        return;
    }
    if (archivo.size > MAX_IMG_BYTES) {
        e.target.value = '';
        if (status) status.textContent = 'La imagen pesa más de 5 MB. Usa un archivo más pequeño.';
        return;
    }

    blobImagenSubida = archivo;
    blobImagenPreparada = archivo;
    mostrarPreview2D(URL.createObjectURL(archivo));
    if (btnLimpiar) btnLimpiar.style.display = 'inline-block';
    if (status) {
        status.textContent = 'Logo cargado. Pulsa "Preparar diseño 2D" para que Gemini lo adapte al producto.';
    }
});

document.getElementById('btn-limpiar-img')?.addEventListener('click', () => {
    blobImagenSubida = null;
    blobImagenPreparada = null;
    const input = document.getElementById('input-imagen-cliente');
    const img = document.getElementById('preview-2d');
    const placeholder = document.getElementById('placeholder-2d');
    const btnLimpiar = document.getElementById('btn-limpiar-img');
    const status = document.getElementById('status-ia');

    if (input) input.value = '';
    if (img) { img.src = ''; img.style.display = 'none'; }
    if (placeholder) placeholder.style.display = 'block';
    if (btnLimpiar) btnLimpiar.style.display = 'none';
    if (status) status.textContent = '';
});

document.getElementById('btn-generar-2d')?.addEventListener('click', async () => {
    const promptCliente = document.getElementById('prompt-ia').value.trim();
    const tipo = document.getElementById('tipo-producto').value;
    const contextoBase = CONTEXTOS_TALLER[tipo] || "";
    const btn = document.getElementById('btn-generar-2d');

    if (!blobImagenSubida && !promptCliente) {
        return alert('Describe tu idea en el cuadro de texto o sube tu logo primero.');
    }
    if (promptCliente.length > 800) {
        return alert('El texto no puede pasar de 800 caracteres.');
    }

    btn.disabled = true;
    iniciarProgreso(18, "Preparando tu solicitud con Kawa IA...");

    try {
        if (blobImagenSubida) {
            setHitoProgreso(35, "Adaptando tu logo al producto físico...", 18);
            blobImagenPreparada = await prepararImagenPara3D(
                blobImagenSubida,
                tipo,
                contextoBase,
                promptCliente,
                (msg) => setHitoProgreso(55, msg, 18)
            );
            mostrarPreview2D(URL.createObjectURL(blobImagenPreparada));
            finalizarProgreso(true, 'Logo adaptado y listo. Ahora puedes pulsar "Convertir a 3D".');
        } else {
            const promptPulido = await optimizarPromptConGemini(
                promptCliente,
                tipo,
                contextoBase,
                (msg) => setHitoProgreso(28, msg, 18)
            );

            setHitoProgreso(50, "Renderizando boceto 2D en estudio...", 18);
            blobImagenPreparada = await generarImagen2D(
                promptPulido,
                (msg) => setHitoProgreso(68, msg, 18)
            );
            mostrarPreview2D(URL.createObjectURL(blobImagenPreparada));
            finalizarProgreso(true, 'Boceto 2D listo. Si te gusta, pulsa "Convertir a 3D".');
        }
    } catch (err) {
        finalizarProgreso(false, err.message);
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('btn-generar-3d')?.addEventListener('click', async () => {
    // La vista 2D está disponible para invitados; el 3D consume más recursos
    // y queda solo para cuentas registradas.
    if (!usuarioActual) {
        accionPendiente = () => document.getElementById('btn-generar-3d')?.click();
        window.abrirModalAuth('register', 'El diseño 2D es la opción más económica y no necesita cuenta. Para ver el modelo 3D, regístrate o inicia sesión.');
        return;
    }
    if (!blobImagenPreparada) return alert('Primero prepara un diseño 2D o sube un logo.');
    // ADR-005: el 3D es bajo demanda. Sin esta confirmación se gastan créditos de IA
    // cada vez que el cliente toque el botón.
    if (!confirm('Generar el modelo 3D consume créditos de IA. ¿Quieres continuar?')) return;

    const tipo = document.getElementById('tipo-producto').value;
    const btn = document.getElementById('btn-generar-3d');
    const img2D = document.getElementById('preview-2d');
    const visor3D = document.getElementById('visor-3d');

    btn.disabled = true;
    iniciarProgreso(45, "Conectando con motor 3D (Hunyuan3D)...");

    try {
        const resultado = await generarModelo3D(
            blobImagenPreparada,
            tipo,
            (msg) => setHitoProgreso(45, msg, 45)
        );
        if (!urlModeloSegura(resultado.url)) {
            throw new Error('El motor devolvió una URL de modelo no permitida. Contacta al taller.');
        }
        urlModeloGenerado = resultado.url;
        img2D.style.display = 'none';
        visor3D.style.display = 'block';
        visor3D.src = resultado.url;
        finalizarProgreso(true, 'Modelo 3D listo. Puedes rotarlo y hacer zoom arriba.');
    } catch (err) {
        finalizarProgreso(false, err.message);
    } finally {
        btn.disabled = false;
    }
});

// ==========================================
// 6. GUARDAR BORRADOR / CONFIRMAR PEDIDO
// ==========================================
async function registrarOrden(estadoInicial) {
    // El borrador necesita cuenta: un invitado no podría recuperarlo.
    if (!usuarioActual && estadoInicial === ESTADOS_ORDEN.BORRADOR) {
        accionPendiente = () => registrarOrden(estadoInicial);
        window.abrirModalAuth('login', 'Entra o regístrate para guardar una cotización.');
        return;
    }

    const nombreReceptor = document.getElementById('nombre-receptor')?.value.trim() || '';
    const direccionEntrega = document.getElementById('direccion-entrega')?.value.trim() || '';
    if (estadoInicial !== ESTADOS_ORDEN.BORRADOR && !nombreReceptor) {
        alert('Indica el nombre de quien recibe el pedido.');
        document.getElementById('nombre-receptor')?.focus();
        return;
    }
    if (estadoInicial !== ESTADOS_ORDEN.BORRADOR && !direccionEntrega) {
        alert('Indica la dirección de entrega para coordinar el despacho.');
        document.getElementById('direccion-entrega')?.focus();
        return;
    }

    const btnConfirmar = document.getElementById('btn-enviar-orden');
    const btnBorrador = document.getElementById('btn-guardar-borrador');
    if (btnConfirmar) btnConfirmar.disabled = true;
    if (btnBorrador) btnBorrador.disabled = true;

    try {
        const total = calcularCotizacion();
        if (!(total > 0)) throw new Error('Corrige la cotización antes de guardar el pedido.');
        const tipo = productoElegido
            ? productoElegido.tipo
            : document.getElementById('tipo-producto').value;
        const cantidad = Math.min(1000, Math.max(1,
            Math.trunc(Number(document.getElementById('input-cantidad')?.value) || 1)
        ));
        const anchoRaw = document.getElementById('dim-ancho')?.value || '';
        const altoRaw = document.getElementById('dim-alto')?.value || '';
        const anchoNum = anchoRaw === '' ? NaN : Number(anchoRaw);
        const altoNum = altoRaw === '' ? NaN : Number(altoRaw);
        const ancho = Number.isFinite(anchoNum) ? anchoNum : '-';
        const alto = Number.isFinite(altoNum) ? altoNum : '-';
        const notasCliente = document.getElementById('parametros-extra')?.value.trim() || '';

        let resumenTecnico;
        if (productoElegido) {
            const extras = [...extrasElegidos];
            resumenTecnico = `Producto: ${productoElegido.nombre}`
                + ` | Cant: ${cantidad}`
                + ` | Tamaño: ${productoElegido.tamano || 'estándar'}`
                + (extras.length ? ` | Extras: ${extras.join(', ')}` : '')
                + (notasCliente ? ` | Detalles: ${notasCliente}` : '');
        } else {
            resumenTecnico = `Cant: ${cantidad} | Medidas: ${ancho}x${alto}cm | ${notasCliente}`;
        }

        const orden = await crearOrden({
            cliente: usuarioActual,
            invitadoToken: usuarioActual ? null : tokenInvitado(),
            tipo,
            detalle: resumenTecnico,
            urlModelo: urlModeloGenerado,
            total,
            estado: estadoInicial,
            cantidad,
            ancho: Number.isFinite(anchoNum) ? anchoNum : undefined,
            alto: Number.isFinite(altoNum) ? altoNum : undefined,
            productoId: productoElegido ? productoElegido.id : null,
            extras: [...extrasElegidos],
            nombreReceptor,
            direccionEntrega
        });

        const pago = dividirPago(total);
        const msg = estadoInicial === ESTADOS_ORDEN.BORRADOR
            ? `Cotización #${orden.id} guardada en "Mis pedidos" para cuando decidas concretarla.`
            : `Pedido #${orden.id} registrado como "Pendiente de Pago".\n\n` +
              `Total: $${total.toFixed(2)} USD\n` +
              `Anticipo para arrancar (50%): $${pago.anticipo} USD\n` +
              `Saldo al entregar (50%): $${pago.saldo} USD\n\n` +
              `El pedido entra a producción cuando se confirme el anticipo por WhatsApp.`;
        alert(msg);

        if (!usuarioActual) {
            // Ve su pedido y recién ahí se le ofrece formalizarlo con una cuenta.
            window.abrirModalAuth(
                'register',
                `Pedido #${orden.id} guardado como invitado. Regístrate para formalizarlo, ver su estado y hablar con el taller.`
            );
            return;
        }

        cargarMisPedidos();
        switchTab('pedidos');
    } catch (error) {
        alert('Error al guardar: ' + error.message);
    } finally {
        if (btnConfirmar) btnConfirmar.disabled = false;
        if (btnBorrador) btnBorrador.disabled = false;
    }
}

document.getElementById('btn-enviar-orden')?.addEventListener('click', () => registrarOrden(ESTADOS_ORDEN.PENDIENTE_PAGO));
document.getElementById('btn-guardar-borrador')?.addEventListener('click', () => registrarOrden(ESTADOS_ORDEN.BORRADOR));

function claseEstado(estado) {
    if (estado === 'Entregado') return 'badge-entregado';
    if (['Listo para Entrega', 'Enviado'].includes(estado)) return 'badge-listo';
    if (['En Cola', 'Imprimiendo', 'Control de Calidad'].includes(estado)) return 'badge-proceso';
    return 'badge-pendiente';
}

function formatoFecha(iso) {
    try {
        return new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' });
    } catch (error) {
        return '';
    }
}

function bloqueChat(orden) {
    const caja = document.createElement('div');
    caja.className = 'chat-caja';

    const titulo = document.createElement('strong');
    titulo.textContent = `Mensajes con el taller (${orden.mensajes.length})`;
    caja.appendChild(titulo);

    if (orden.mensajes.length === 0) {
        const vacio = document.createElement('p');
        vacio.className = 'chat-vacio';
        vacio.textContent = 'Todavía no hay mensajes. Escribe para coordinar tu pedido.';
        caja.appendChild(vacio);
    } else {
        orden.mensajes.forEach(m => {
            const linea = document.createElement('div');
            linea.className = 'chat-mensaje' + (m.rol === 'cliente' ? ' propio' : '');
            const quien = document.createElement('span');
            quien.className = 'chat-autor';
            quien.textContent = `${m.autor} · ${m.rol} · ${formatoFecha(m.fecha)}`;
            const texto = document.createElement('p');
            texto.textContent = m.texto;
            linea.append(quien, texto);
            caja.appendChild(linea);
        });
    }

    const fila = document.createElement('div');
    fila.className = 'chat-envio';
    const entrada = document.createElement('input');
    entrada.type = 'text';
    entrada.maxLength = 600;
    entrada.placeholder = 'Escribe al taller...';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'btn-secondary';
    boton.textContent = 'Enviar';
    boton.addEventListener('click', async () => {
        boton.disabled = true;
        try {
            await agregarMensaje(orden.id, usuarioActual, entrada.value);
            chatAbierto = orden.id;
            await cargarMisPedidos();
        } catch (error) {
            alert('Error: ' + error.message);
        } finally {
            boton.disabled = false;
        }
    });
    entrada.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') boton.click();
    });

    fila.append(entrada, boton);
    caja.appendChild(fila);
    return caja;
}

async function cargarMisPedidos() {
    const contenedor = document.getElementById('lista-mis-pedidos');
    if (!contenedor) return;

    // Evita que una respuesta vieja pise a una más nueva.
    const seq = ++pedidosSeq;

    // Si el cliente está escribiendo en el chat, se conserva el texto al refrescar.
    const pendiente = capturarChatPendiente();

    if (!usuarioActual) {
        const aviso = document.createElement('p');
        aviso.style.cssText = 'color:var(--text-muted); text-align:center; margin-top:30px;';
        aviso.textContent = 'Inicia sesión para ver tus pedidos y hablar con el taller.';
        contenedor.replaceChildren(aviso);
        return;
    }

    let ordenes;
    try {
        ordenes = await listarOrdenes({ clienteId: usuarioActual.id_cliente });
    } catch (error) {
        if (seq !== pedidosSeq) return;
        const fallo = document.createElement('p');
        fallo.style.cssText = 'color:var(--text-muted); text-align:center; margin-top:30px;';
        fallo.textContent = error.status === 401
            ? 'Tu sesión venció. Vuelve a entrar para ver tus pedidos.'
            : `No se pudieron cargar tus pedidos: ${error.message}`;
        contenedor.replaceChildren(fallo);
        return;
    }
    if (seq !== pedidosSeq) return;

    if (!ordenes.length) {
        const vacio = document.createElement('p');
        vacio.style.cssText = 'color:var(--text-muted); text-align:center; margin-top:30px;';
        vacio.textContent = 'No tienes pedidos ni cotizaciones guardadas aún.';
        contenedor.replaceChildren(vacio);
        return;
    }

    const fragmento = document.createDocumentFragment();

    ordenes.forEach(o => {
        const item = document.createElement('div');
        item.className = 'pedido-item';

        const cabecera = document.createElement('div');
        cabecera.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;';
        const titulo = document.createElement('strong');
        titulo.textContent = `Orden #${o.id}`;
        const badge = document.createElement('span');
        badge.className = 'badge ' + claseEstado(o.estado);
        badge.textContent = String(o.estado ?? 'Sin estado');
        cabecera.append(titulo, badge);

        const detalle = document.createElement('div');
        detalle.style.cssText = 'font-size:0.84rem; color:var(--text-muted); line-height:1.5;';
        const producto = document.createElement('strong');
        producto.style.color = '#fff';
        producto.textContent = String(o.tipo || '').replaceAll('_', ' ').toUpperCase();
        detalle.append('Producto: ', producto, document.createElement('br'));
        if (o.detalle) {
            detalle.append('Detalle: ', document.createTextNode(String(o.detalle)), document.createElement('br'));
        }
        const total = Number(o.total) || 0;
        const pago = dividirPago(total);
        const totalFuerte = document.createElement('strong');
        totalFuerte.style.color = 'var(--accent-glow)';
        totalFuerte.textContent = `$${total.toFixed(2)} USD`;
        detalle.append(
            'Total: ', totalFuerte,
            ` (Anticipo 50%: $${pago.anticipo} · Saldo: $${pago.saldo})`
        );

        const acciones = document.createElement('div');
        acciones.className = 'pedido-acciones';

        const botonChat = document.createElement('button');
        botonChat.type = 'button';
        botonChat.className = 'btn-secondary';
        botonChat.textContent = `Mensajes (${o.mensajes.length})`;
        botonChat.addEventListener('click', () => {
            chatAbierto = chatAbierto === o.id ? null : o.id;
            cargarMisPedidos();
        });
        acciones.appendChild(botonChat);

        const textoWa = encodeURIComponent(
            `Hola KawaProyects3D, soy ${usuarioActual.nombre}. Quiero coordinar mi Orden #${o.id} (${o.tipo}) por $${total.toFixed(2)} USD. Detalles: ${o.detalle || 'N/A'}`
        );
        const enlace = document.createElement('a');
        enlace.className = 'btn-wa';
        enlace.href = `https://wa.me/${WHATSAPP_TALLER}?text=${textoWa}`;
        enlace.target = '_blank';
        enlace.rel = 'noopener';
        enlace.textContent = 'Enviar por WhatsApp';
        acciones.appendChild(enlace);

        item.append(cabecera, detalle, acciones);

        if (chatAbierto === o.id) {
            item.appendChild(bloqueChat(o));
        }

        fragmento.appendChild(item);
    });

    contenedor.replaceChildren(fragmento);
    restaurarChatPendiente(pendiente);
}

// ==========================================
// 7. REFRESCO EN VIVO CLIENTE ↔ TALLER
// ==========================================
// El estado y los mensajes cambian desde el panel del taller (otra pestaña o
// equipo). Sin backend no hay Realtime: se refresca por intervalo y por el
// evento `storage` cuando el cambio ocurre en otra pestaña del mismo navegador.
function capturarChatPendiente() {
    const activo = document.activeElement;
    if (!activo?.closest?.('.chat-envio')) return null;
    return {
        texto: activo.value,
        inicio: activo.selectionStart,
        fin: activo.selectionEnd
    };
}

function restaurarChatPendiente(pendiente) {
    if (!pendiente) return;
    const entrada = document.querySelector('.chat-caja .chat-envio input');
    if (!entrada) return;
    entrada.value = pendiente.texto;
    entrada.focus();
    try {
        entrada.setSelectionRange(pendiente.inicio, pendiente.fin);
    } catch (error) {
        // Algunos tipos de input no exponen selectionStart; se ignora.
    }
}

function refrescarPedidosSiAplica() {
    if (document.hidden || !usuarioActual) return;
    if (!document.getElementById('tab-pedidos')?.classList.contains('active')) return;
    sincronizar();
    cargarMisPedidos();
}

window.addEventListener('storage', (evento) => {
    if (evento.key === 'kawa_demo_v1') refrescarPedidosSiAplica();
});

document.addEventListener('visibilitychange', refrescarPedidosSiAplica);

setInterval(refrescarPedidosSiAplica, 5000);

