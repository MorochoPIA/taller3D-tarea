// ============================================================
// PANEL DEL TALLER — ADMIN, OPERADOR Y DESPACHADOR
// ============================================================
// Roles:
//   admin       → todo: pedidos, usuarios, cualquier estado
//   operador    → producción: En Cola → Listo para Entrega
//   despachador → logística: Enviado y Entregado
//   cliente     → no entra aquí; usa el cotizador
//
// Los datos vienen de la API/PostgreSQL o de localStorage, según `config.js`.

import { sesionActual, perfilDe, salir } from './sesion-fachada.js';
import { detectarModo, mostrarModoDatos } from './config.js';
import {
    listarOrdenes,
    obtenerOrden,
    listarUsuarios,
    crearUsuario,
    actualizarEstado,
    siguienteEstado,
    agregarMensaje,
    listarCatalogo,
    crearProductoCatalogo,
    actualizarProductoCatalogo,
    cambiarActivoCatalogo,
    sincronizar,
    ROLES,
    ESTADOS
} from './datos-fachada.js';

let usuario = null;
let sesionGuardada = null;
let tabActiva = 'pedidos';
let chatOrdenId = null;
let ordenesCache = null; // null = error al cargar; [] = sin pedidos
let cicloRefresco = 0;

const ROLES_STAFF = ['admin', 'operador', 'despachador'];

const ESTADOS_OPERADOR = ['Pendiente de Pago', 'En Cola', 'Imprimiendo', 'Control de Calidad', 'Listo para Entrega', 'Enviado'];
const ESTADOS_DESPACHO = ['Listo para Entrega', 'Enviado', 'Entregado'];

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

function dinero(valor) {
    return `$${(Number(valor) || 0).toFixed(2)}`;
}

function pedidosVisibles() {
    const todas = ordenesCache || [];
    if (!usuario) return [];
    // El borrador se retiró (ADR-022); si quedan filas viejas, no se muestran.
    const vigentes = todas.filter(o => o.estado !== 'Borrador');
    if (usuario.rol === 'admin') return vigentes;
    if (usuario.rol === 'operador') return vigentes.filter(o => ESTADOS_OPERADOR.includes(o.estado));
    if (usuario.rol === 'despachador') return vigentes.filter(o => ESTADOS_DESPACHO.includes(o.estado));
    return [];
}

function irAlLogin() {
    window.location.replace('login.html');
}

// Si el admin cambia el rol de esta persona, en la próxima revalidación se
// entera y la saca. Lo mismo si la sesión vence.
function revalidarUsuario() {
    if (!usuario || !ROLES_STAFF.includes(usuario.rol)) {
        irAlLogin();
        return false;
    }
    return true;
}

async function revalidarSesion() {
    const sesion = await sesionActual();
    if (!sesion) {
        irAlLogin();
        return false;
    }
    sesionGuardada = sesion;
    usuario = perfilDe(sesion.user);
    if (!usuario || !ROLES_STAFF.includes(usuario.rol)) {
        irAlLogin();
        return false;
    }
    return true;
}

// ------------------------------------------------------------
// Render principal
// ------------------------------------------------------------
async function render() {
    if (!revalidarUsuario()) return;

    document.getElementById('panel-usuario').textContent =
        `${usuario.nombre} · ${usuario.rol}`;
    document.getElementById('panel-rol').textContent = `Rol: ${usuario.rol}`;

    // Si un admin se quita el rol, las pestañas de administración desaparecen.
    document.querySelectorAll('.tab[data-solo-admin]').forEach(tab => {
        tab.hidden = usuario.rol !== 'admin';
    });
    if (usuario.rol !== 'admin' && ['usuarios', 'catalogo'].includes(tabActiva)) {
        tabActiva = 'pedidos';
    }

    document.querySelectorAll('.tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabActiva);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.hidden = panel.id !== 'panel-' + tabActiva;
    });

    try {
        ordenesCache = await listarOrdenes();
    } catch (error) {
        if (error.status === 401) {
            irAlLogin();
            return;
        }
        ordenesCache = null;
        console.warn('No se pudieron cargar los pedidos:', error.message);
    }

    renderResumen();
    renderPedidos();
    if (tabActiva === 'usuarios') await renderUsuarios();
    if (tabActiva === 'catalogo') await renderCatalogo();
}

function renderResumen() {
    const contenedor = document.getElementById('resumen-estados');
    const ordenes = pedidosVisibles();
    const fragmento = document.createDocumentFragment();

    ESTADOS.forEach(estado => {
        const cantidad = ordenes.filter(o => o.estado === estado).length;
        if (cantidad === 0) return;
        const tarjeta = document.createElement('div');
        tarjeta.className = 'resumen-card';
        const numero = document.createElement('strong');
        numero.textContent = String(cantidad);
        const etiqueta = document.createElement('span');
        etiqueta.textContent = estado;
        tarjeta.append(numero, etiqueta);
        fragmento.appendChild(tarjeta);
    });

    if (!fragmento.childNodes.length) {
        const vacio = document.createElement('p');
        vacio.className = 'sin-datos';
        vacio.textContent = ordenesCache === null
            ? 'No se pudo cargar el resumen. Revisa la conexión con el servidor.'
            : 'Sin pedidos visibles para tu rol.';
        contenedor.replaceChildren(vacio);
        return;
    }
    contenedor.replaceChildren(fragmento);
}

function horaPasoDespacho(orden) {
    const historial = Array.isArray(orden.historial) ? orden.historial : [];
    const paso = historial.find(h => h.estado === 'Listo para Entrega');
    return paso?.fecha || null;
}

function renderPedidos() {
    const cuerpo = document.getElementById('tabla-pedidos');
    const ordenes = pedidosVisibles();

    if (ordenesCache === null) {
        const fila = document.createElement('tr');
        const celda = document.createElement('td');
        celda.colSpan = 6;
        celda.className = 'sin-datos';
        celda.style.textAlign = 'center';
        celda.textContent = 'No se pudieron cargar los pedidos. Revisa la conexión con el servidor.';
        fila.appendChild(celda);
        cuerpo.replaceChildren(fila);
        return;
    }

    if (!ordenes.length) {
        const fila = document.createElement('tr');
        const celda = document.createElement('td');
        celda.colSpan = 6;
        celda.className = 'sin-datos';
        celda.style.textAlign = 'center';
        celda.textContent = 'No hay pedidos visibles para tu rol.';
        fila.appendChild(celda);
        cuerpo.replaceChildren(fila);
        return;
    }

    const fragmento = document.createDocumentFragment();

    ordenes.forEach(o => {
        const fila = document.createElement('tr');

        const id = document.createElement('td');
        id.textContent = `#${o.id}`;

        const cliente = document.createElement('td');
        const nombre = document.createElement('strong');
        nombre.textContent = o.nombreReceptor || o.clienteNombre || 'Invitado';
        cliente.appendChild(nombre);
        const etiquetaNombre = document.createElement('div');
        etiquetaNombre.className = 'detalle-sub';
        etiquetaNombre.textContent = o.nombreReceptor
            ? `Pedido de: ${o.clienteNombre || 'Invitado'}`
            : 'Pedido para este cliente';
        cliente.appendChild(etiquetaNombre);
        if (o.clienteTelefono) {
            const tel = document.createElement('div');
            tel.className = 'detalle-sub';
            tel.textContent = `Tel: ${o.clienteTelefono}`;
            cliente.appendChild(tel);
        }
        if (o.clienteCedula) {
            const ci = document.createElement('div');
            ci.className = 'detalle-sub';
            ci.textContent = `C.I.: ${o.clienteCedula}`;
            cliente.appendChild(ci);
        }
        if (o.clienteId == null) {
            const aviso = document.createElement('div');
            aviso.className = 'etiqueta-invitado';
            aviso.textContent = 'Sin cuenta formalizada';
            cliente.appendChild(aviso);
        }

        const detalle = document.createElement('td');
        detalle.textContent = String(o.tipo || '').replaceAll('_', ' ').toUpperCase();
        if (o.detalle) {
            const sub = document.createElement('div');
            sub.className = 'detalle-sub';
            sub.textContent = o.detalle;
            detalle.appendChild(sub);
        }
        const direccion = document.createElement('div');
        direccion.className = 'detalle-sub';
        direccion.textContent = `Dirección: ${o.direccionEntrega || '#### (pendiente)'}`;
        detalle.appendChild(direccion);

        const estado = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = 'badge ' + claseEstado(o.estado);
        badge.textContent = o.estado;
        estado.appendChild(badge);
        const horaDespacho = horaPasoDespacho(o);
        const despacho = document.createElement('div');
        despacho.className = 'detalle-sub';
        despacho.textContent = horaDespacho
            ? `Pasó a despacho: ${formatoFecha(horaDespacho)}`
            : 'Pasó a despacho: —';
        estado.appendChild(despacho);

        const finanzas = document.createElement('td');
        finanzas.textContent = dinero(o.total);
        const fecha = document.createElement('div');
        fecha.className = 'detalle-sub';
        fecha.textContent = `Creado: ${formatoFecha(o.creado)}`;
        finanzas.appendChild(fecha);

        const acciones = document.createElement('td');
        acciones.className = 'celda-acciones';

        const siguiente = siguienteEstado(o, usuario.rol);
        if (siguiente) {
            const avanzar = document.createElement('button');
            avanzar.type = 'button';
            avanzar.className = 'btn-action';
            avanzar.textContent = `→ ${siguiente}`;
            avanzar.addEventListener('click', () => moverEstado(o.id, siguiente));
            acciones.appendChild(avanzar);
        }

        // El admin puede saltar a cualquier estado del proceso.
        if (usuario.rol === 'admin') {
            const selector = document.createElement('select');
            selector.className = 'select-estado';
            const opcion = document.createElement('option');
            opcion.value = '';
            opcion.textContent = 'Cambiar a…';
            selector.appendChild(opcion);
            ESTADOS.forEach(e => {
                if (e === o.estado) return;
                const opt = document.createElement('option');
                opt.value = e;
                opt.textContent = e;
                selector.appendChild(opt);
            });
            selector.addEventListener('change', () => {
                if (!selector.value) return;
                moverEstado(o.id, selector.value);
            });
            acciones.appendChild(selector);
        }

        const chat = document.createElement('button');
        chat.type = 'button';
        chat.className = 'btn-chat';
        chat.textContent = `Mensajes (${o.mensajes.length})`;
        chat.title = 'Ver mensajes con el cliente';
        chat.addEventListener('click', () => abrirChat(o.id));
        acciones.appendChild(chat);

        fila.append(id, cliente, detalle, estado, finanzas, acciones);
        fragmento.appendChild(fila);
    });

    cuerpo.replaceChildren(fragmento);
}

async function moverEstado(ordenId, nuevoEstado) {
    if (!confirm(`¿Pasar la orden #${ordenId} a "${nuevoEstado}"?`)) return;
    try {
        sincronizar();
        await actualizarEstado(ordenId, nuevoEstado, usuario);
        await render();
    } catch (error) {
        if (error.status === 401) {
            irAlLogin();
            return;
        }
        alert('Error: ' + error.message);
    }
}

// ------------------------------------------------------------
// Usuarios (solo admin)
// ------------------------------------------------------------
async function renderUsuarios() {
    const cuerpo = document.getElementById('tabla-usuarios');
    let usuarios;
    try {
        usuarios = await listarUsuarios();
    } catch (error) {
        if (error.status === 401) {
            irAlLogin();
            return;
        }
        const fila = document.createElement('tr');
        const celda = document.createElement('td');
        celda.colSpan = 6;
        celda.className = 'sin-datos';
        celda.style.textAlign = 'center';
        celda.textContent = `No se pudieron cargar los usuarios: ${error.message}`;
        fila.appendChild(celda);
        cuerpo.replaceChildren(fila);
        return;
    }

    // Mismo filtro que el panel: el borrador retirado no cuenta ni aparece.
    const ordenes = pedidosVisibles();
    const fragmento = document.createDocumentFragment();

    usuarios.forEach(u => {
        const fila = document.createElement('tr');

        const nombre = document.createElement('td');
        nombre.textContent = u.nombre;

        const correo = document.createElement('td');
        correo.textContent = u.email;

        const contacto = document.createElement('td');
        contacto.textContent = u.telefono || '—';
        const cedula = document.createElement('div');
        cedula.className = 'detalle-sub';
        cedula.textContent = `C.I. ${u.cedula || '—'}`;
        contacto.appendChild(cedula);

        const susOrdenes = ordenes.filter(o => o.clienteId === u.id);
        const pedidos = document.createElement('td');
        pedidos.textContent = String(susOrdenes.length);
        if (susOrdenes.length) {
            const ultimo = document.createElement('div');
            ultimo.className = 'detalle-sub';
            ultimo.textContent = ultimoEstado(susOrdenes);
            pedidos.appendChild(ultimo);
        }

        const rol = document.createElement('td');
        rol.textContent = u.rol;

        // Solo lectura: el correo lo confirma el propio cliente desde el
        // enlace que le llega, o llega ya confirmado si entra con Google.
        const confirmado = document.createElement('td');
        confirmado.textContent = u.emailVerificado === false ? 'No' : 'Sí';

        fila.append(nombre, correo, contacto, pedidos, rol, confirmado);
        fragmento.appendChild(fila);
    });

    cuerpo.replaceChildren(fragmento);
}

function ultimoEstado(ordenes) {
    const ultima = ordenes.reduce((a, b) => (a.id > b.id ? a : b));
    return `Último: ${ultima.estado}`;
}

async function crearUsuarioDesdeFormulario(evento) {
    evento.preventDefault();
    const valor = id => document.getElementById(id).value.trim();

    try {
        const nombre = valor('nuevo-nombre');
        const email = valor('nuevo-email');
        const telefono = valor('nuevo-telefono');
        const cedula = valor('nuevo-cedula');
        const clave = document.getElementById('nuevo-clave').value;
        const rol = document.getElementById('nuevo-rol').value;

        if (nombre.length < 3) throw new Error('El nombre debe tener al menos 3 caracteres.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Correo inválido.');
        if (!/^0\d{3}-?\d{7}$/.test(telefono)) throw new Error('Teléfono inválido. Ejemplo: 0424-1234567.');
        if (!/^\d{7,9}$/.test(cedula)) throw new Error('Cédula inválida: 7 a 9 dígitos.');
        if (clave.length < 8) throw new Error('La clave debe tener al menos 8 caracteres.');
        if (clave.length > 200) throw new Error('La clave es demasiado larga.');
        if (!ROLES.includes(rol)) throw new Error('Rol inválido.');

        await crearUsuario({ nombre, email, telefono, cedula, clave, rol });
        evento.target.reset();
        alert('Usuario creado.');
        await render();
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

// ------------------------------------------------------------
// Catálogo (solo admin)
// ------------------------------------------------------------
const NOMBRE_TIPO = {
    letrero_neon: 'Letrero neón',
    letrero_pvc: 'Letrero PVC',
    letrero_3d: 'Letras 3D',
    llavero: 'Llavero',
    reconocimiento_3d: 'Reconocimiento 3D',
    reconocimiento_2d: 'Reconocimiento 2D',
    figura: 'Figura'
};

let catalogoCache = [];
let imagenProducto = '';
let editandoProductoId = null;

async function renderCatalogo() {
    const cuerpo = document.getElementById('tabla-catalogo');
    if (!cuerpo) return;

    try {
        catalogoCache = await listarCatalogo({ soloActivos: false });
    } catch (error) {
        if (error.status === 401) {
            irAlLogin();
            return;
        }
        const fila = document.createElement('tr');
        const celda = document.createElement('td');
        celda.colSpan = 8;
        celda.className = 'sin-datos';
        celda.style.textAlign = 'center';
        celda.textContent = `No se pudo cargar el catálogo: ${error.message}`;
        fila.appendChild(celda);
        cuerpo.replaceChildren(fila);
        return;
    }

    if (!catalogoCache.length) {
        const fila = document.createElement('tr');
        const celda = document.createElement('td');
        celda.colSpan = 8;
        celda.className = 'sin-datos';
        celda.style.textAlign = 'center';
        celda.textContent = 'No hay productos. Agrega el primero con el formulario de abajo.';
        fila.appendChild(celda);
        cuerpo.replaceChildren(fila);
        return;
    }

    const fragmento = document.createDocumentFragment();
    catalogoCache.forEach(producto => {
        const fila = document.createElement('tr');

        const fotoCelda = document.createElement('td');
        if (producto.imagen) {
            const img = document.createElement('img');
            img.className = 'catalogo-thumb';
            img.src = producto.imagen;
            img.alt = producto.nombre;
            fotoCelda.appendChild(img);
        } else {
            const vacio = document.createElement('div');
            vacio.className = 'catalogo-thumb catalogo-thumb-vacio';
            vacio.textContent = 'Sin foto';
            fotoCelda.appendChild(vacio);
        }

        const nombreCelda = document.createElement('td');
        nombreCelda.textContent = producto.nombre;
        if (producto.descripcion) {
            const sub = document.createElement('div');
            sub.className = 'detalle-sub';
            sub.textContent = producto.descripcion;
            nombreCelda.appendChild(sub);
        }

        const tipoCelda = document.createElement('td');
        tipoCelda.textContent = NOMBRE_TIPO[producto.tipo] || producto.tipo;

        const tamanoCelda = document.createElement('td');
        tamanoCelda.textContent = producto.tamano || '—';

        const precioCelda = document.createElement('td');
        precioCelda.textContent = dinero(producto.precio);

        const extrasCelda = document.createElement('td');
        extrasCelda.textContent = String((producto.extras || []).length);

        const estadoCelda = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = 'badge ' + (producto.activo ? 'badge-listo' : 'badge-inactivo');
        badge.textContent = producto.activo ? 'Visible' : 'Oculto';
        estadoCelda.appendChild(badge);

        const accionesCelda = document.createElement('td');
        const acciones = document.createElement('div');
        acciones.className = 'celda-acciones';

        const editar = document.createElement('button');
        editar.type = 'button';
        editar.className = 'btn-action';
        editar.textContent = 'Editar';
        editar.addEventListener('click', () => abrirFormularioProducto(producto));

        const alternar = document.createElement('button');
        alternar.type = 'button';
        alternar.className = 'btn-action';
        alternar.textContent = producto.activo ? 'Ocultar' : 'Mostrar';
        alternar.addEventListener('click', async () => {
            try {
                await cambiarActivoCatalogo(producto.id, !producto.activo);
                await renderCatalogo();
            } catch (error) {
                if (error.status === 401) {
                    irAlLogin();
                    return;
                }
                alert('Error: ' + error.message);
            }
        });

        acciones.append(editar, alternar);
        accionesCelda.appendChild(acciones);

        fila.append(fotoCelda, nombreCelda, tipoCelda, tamanoCelda, precioCelda, extrasCelda, estadoCelda, accionesCelda);
        fragmento.appendChild(fila);
    });

    cuerpo.replaceChildren(fragmento);
}

function pintarImagenProducto() {
    const caja = document.getElementById('producto-imagen-preview');
    const img = document.getElementById('producto-imagen-img');
    if (!caja || !img) return;
    caja.hidden = !imagenProducto;
    if (imagenProducto) img.src = imagenProducto;
    else img.removeAttribute('src');
}

function agregarFilaExtra(nombre = '', precio = '') {
    const contenedor = document.getElementById('extras-editor');
    if (!contenedor) return;

    const fila = document.createElement('div');
    fila.className = 'extra-fila';

    const nombreInput = document.createElement('input');
    nombreInput.type = 'text';
    nombreInput.maxLength = 60;
    nombreInput.placeholder = 'Nombre del detalle';
    nombreInput.value = nombre;
    nombreInput.dataset.rol = 'nombre';

    const precioInput = document.createElement('input');
    precioInput.type = 'number';
    precioInput.min = '0';
    precioInput.max = '10000';
    precioInput.step = '0.01';
    precioInput.placeholder = 'Precio USD';
    precioInput.value = precio;
    precioInput.dataset.rol = 'precio';

    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'btn-outline';
    quitar.textContent = 'Quitar';
    quitar.addEventListener('click', () => fila.remove());

    fila.append(nombreInput, precioInput, quitar);
    contenedor.appendChild(fila);
}

function renderExtrasEditor(extras = []) {
    const contenedor = document.getElementById('extras-editor');
    if (!contenedor) return;
    contenedor.replaceChildren();
    const lista = extras.length ? extras : [{ nombre: '', precio: '' }];
    lista.forEach(extra => agregarFilaExtra(extra.nombre, extra.precio ?? ''));
}

function leerExtras() {
    return [...document.querySelectorAll('#extras-editor .extra-fila')]
        .map(fila => ({
            nombre: fila.querySelector('[data-rol="nombre"]').value.trim(),
            precio: Number(fila.querySelector('[data-rol="precio"]').value || 0)
        }))
        .filter(extra => extra.nombre);
}

function abrirFormularioProducto(producto = null) {
    editandoProductoId = producto ? producto.id : null;
    imagenProducto = producto?.imagen || '';

    document.getElementById('catalogo-form-titulo').textContent = producto ? 'Editar producto' : 'Agregar producto';
    document.getElementById('producto-id').value = producto ? producto.id : '';
    document.getElementById('producto-nombre').value = producto?.nombre || '';
    document.getElementById('producto-tipo').value = producto?.tipo || 'llavero';
    document.getElementById('producto-tamano').value = producto?.tamano || '';
    document.getElementById('producto-precio').value = producto ? producto.precio : '';
    document.getElementById('producto-descripcion').value = producto?.descripcion || '';
    document.getElementById('producto-activo').value = producto && producto.activo === false ? '0' : '1';
    document.getElementById('producto-imagen').value = '';
    document.getElementById('btn-cancelar-producto').hidden = !producto;

    pintarImagenProducto();
    renderExtrasEditor(producto?.extras || []);
    document.getElementById('catalogo-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetFormularioProducto() {
    editandoProductoId = null;
    imagenProducto = '';
    document.getElementById('form-producto')?.reset();
    document.getElementById('producto-id').value = '';
    document.getElementById('catalogo-form-titulo').textContent = 'Agregar producto';
    document.getElementById('btn-cancelar-producto').hidden = true;
    pintarImagenProducto();
    renderExtrasEditor();
}

function cargarImagenEnCanvas(archivo, maximo, calidad) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(archivo);
        const img = new Image();
        img.onload = () => {
            try {
                const escala = Math.min(1, maximo / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * escala));
                canvas.height = Math.max(1, Math.round(img.height * escala));
                const contexto = canvas.getContext('2d');
                contexto.drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                resolve(canvas.toDataURL('image/webp', calidad));
            } catch (error) {
                URL.revokeObjectURL(url);
                reject(error);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('No se pudo leer la imagen.'));
        };
        img.src = url;
    });
}

async function comprimirImagen(archivo) {
    let datos = await cargarImagenEnCanvas(archivo, 700, 0.82);
    if (datos.length > 850000) {
        datos = await cargarImagenEnCanvas(archivo, 560, 0.72);
    }
    if (datos.length > 900000) {
        throw new Error('La imagen sigue siendo muy pesada. Usa una más pequeña.');
    }
    return datos;
}

async function guardarProducto(evento) {
    evento.preventDefault();
    const valor = id => document.getElementById(id).value.trim();

    const datos = {
        nombre: valor('producto-nombre'),
        tipo: document.getElementById('producto-tipo').value,
        tamano: valor('producto-tamano'),
        precio: Number(valor('producto-precio')),
        descripcion: valor('producto-descripcion'),
        imagen: imagenProducto,
        extras: leerExtras(),
        activo: document.getElementById('producto-activo').value === '1'
    };

    if (datos.nombre.length < 2) return alert('El nombre debe tener al menos 2 caracteres.');
    if (!(datos.precio > 0)) return alert('El precio debe ser mayor que cero.');
    if (datos.extras.some(extra => !Number.isFinite(extra.precio) || extra.precio < 0)) {
        return alert('Revisa los precios de los detalles: deben ser cero o más.');
    }

    const boton = document.getElementById('btn-guardar-producto');
    if (boton) boton.disabled = true;

    try {
        if (editandoProductoId) {
            await actualizarProductoCatalogo(editandoProductoId, datos);
            alert('Producto actualizado.');
        } else {
            await crearProductoCatalogo(datos);
            alert('Producto agregado al catálogo.');
        }
        resetFormularioProducto();
        await renderCatalogo();
    } catch (error) {
        if (error.status === 401) {
            irAlLogin();
            return;
        }
        alert('Error: ' + error.message);
    } finally {
        if (boton) boton.disabled = false;
    }
}

// ------------------------------------------------------------
// Chat
// ------------------------------------------------------------
async function abrirChat(ordenId) {
    chatOrdenId = ordenId;
    await pintarChat();
    document.getElementById('modal-chat').classList.add('active');
}

async function pintarChat() {
    let orden = (ordenesCache || []).find(o => String(o.id) === String(chatOrdenId));
    if (!orden) {
        try {
            orden = await obtenerOrden(chatOrdenId);
        } catch (error) {
            if (error.status === 401) {
                irAlLogin();
                return;
            }
            console.warn('No se pudo abrir el chat:', error.message);
            return;
        }
    }
    if (!orden) return;

    document.getElementById('chat-titulo').textContent =
        `Orden #${orden.id} · ${orden.clienteNombre} · ${orden.estado}`;

    const caja = document.getElementById('chat-mensajes');
    const fragmento = document.createDocumentFragment();

    if (!orden.mensajes.length) {
        const vacio = document.createElement('p');
        vacio.className = 'chat-vacio';
        vacio.textContent = 'Sin mensajes todavía.';
        fragmento.appendChild(vacio);
    } else {
        orden.mensajes.forEach(m => {
            const linea = document.createElement('div');
            linea.className = 'chat-mensaje' + (m.rol === 'cliente' ? '' : ' propio');
            const autor = document.createElement('span');
            autor.className = 'chat-autor';
            autor.textContent = `${m.autor} · ${m.rol} · ${formatoFecha(m.fecha)}`;
            const texto = document.createElement('p');
            texto.textContent = m.texto;
            linea.append(autor, texto);
            fragmento.appendChild(linea);
        });
    }

    caja.replaceChildren(fragmento);
    caja.scrollTop = caja.scrollHeight;
}

async function enviarMensaje() {
    const entrada = document.getElementById('chat-entrada');
    const boton = document.getElementById('btn-enviar-chat');
    if (!entrada) return;
    if (boton) boton.disabled = true;
    try {
        await agregarMensaje(chatOrdenId, usuario, entrada.value);
        entrada.value = '';
        await render();
        await pintarChat();
    } catch (error) {
        if (error.status === 401) {
            irAlLogin();
            return;
        }
        alert('Error: ' + error.message);
    } finally {
        if (boton) boton.disabled = false;
    }
}

// ------------------------------------------------------------
// Refresco en vivo
// ------------------------------------------------------------
async function refrescar() {
    cicloRefresco += 1;
    try {
        // Cada ~20 s se confirma la sesión y el rol por si el admin los cambió.
        if (cicloRefresco % 5 === 0 && !(await revalidarSesion())) return;

        // No repintar mientras el admin usa formularios del catálogo.
        const foco = document.activeElement;
        if (foco && foco.closest('#panel-catalogo')) return;

        const modal = document.getElementById('modal-chat');
        if (!modal) return;
        if (!modal.classList.contains('active')) {
            sincronizar();
            await render();
        } else if (document.activeElement?.id !== 'chat-entrada') {
            sincronizar();
            await pintarChat();
        }
    } catch (error) {
        console.warn('No se pudo refrescar el panel:', error.message);
    }
}

// ------------------------------------------------------------
// Arranque
// ------------------------------------------------------------
async function iniciar() {
    const sesion = await sesionActual();
    sesionGuardada = sesion;
    usuario = sesion ? perfilDe(sesion.user) : null;

    if (!usuario || !ROLES_STAFF.includes(usuario.rol)) {
        irAlLogin();
        return;
    }

    document.getElementById('panel-usuario').textContent = `${usuario.nombre} · ${usuario.rol}`;
    document.getElementById('panel-rol').textContent = `Rol: ${usuario.rol}`;

    try {
        mostrarModoDatos(await detectarModo());
    } catch (error) {
        console.warn('No se pudo detectar el modo de datos:', error.message);
    }

    document.querySelectorAll('.tab').forEach(btn => {
        if (btn.dataset.soloAdmin && usuario.rol !== 'admin') {
            btn.hidden = true;
            return;
        }
        btn.addEventListener('click', () => {
            tabActiva = btn.dataset.tab;
            render();
        });
    });

    document.getElementById('form-nuevo-usuario')
        ?.addEventListener('submit', crearUsuarioDesdeFormulario);

    document.getElementById('form-producto')
        ?.addEventListener('submit', guardarProducto);
    document.getElementById('btn-agregar-extra')
        ?.addEventListener('click', () => agregarFilaExtra());
    document.getElementById('btn-cancelar-producto')
        ?.addEventListener('click', resetFormularioProducto);
    document.getElementById('btn-quitar-imagen')?.addEventListener('click', () => {
        imagenProducto = '';
        document.getElementById('producto-imagen').value = '';
        pintarImagenProducto();
    });
    document.getElementById('producto-imagen')?.addEventListener('change', async (evento) => {
        const archivo = evento.target.files?.[0];
        if (!archivo) return;
        if (!archivo.type.startsWith('image/')) {
            evento.target.value = '';
            return alert('Selecciona una imagen JPG, PNG o WebP.');
        }
        if (archivo.size > 8 * 1024 * 1024) {
            evento.target.value = '';
            return alert('La imagen pesa más de 8 MB. Usa una más pequeña.');
        }
        try {
            imagenProducto = await comprimirImagen(archivo);
            pintarImagenProducto();
        } catch (error) {
            evento.target.value = '';
            alert('Error con la imagen: ' + error.message);
        }
    });
    renderExtrasEditor();

    document.getElementById('btn-cerrar-chat')?.addEventListener('click', () => {
        document.getElementById('modal-chat').classList.remove('active');
        chatOrdenId = null;
    });
    document.getElementById('modal-chat')?.addEventListener('click', (e) => {
        if (e.target.id === 'modal-chat') {
            document.getElementById('modal-chat').classList.remove('active');
            chatOrdenId = null;
        }
    });
    document.getElementById('btn-enviar-chat')?.addEventListener('click', enviarMensaje);
    document.getElementById('chat-entrada')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') enviarMensaje();
    });

    document.getElementById('btn-salir')?.addEventListener('click', async () => {
        try {
            await salir();
        } catch (error) {
            console.warn('No se pudo cerrar la sesión:', error.message);
        }
        window.location.href = 'login.html';
    });

    await render();

    // Refresco suave para ver los mensajes que llegan desde otra pestaña.
    // Con el chat abierto solo se repintan los mensajes, sin tocar lo que se escribe.
    setInterval(refrescar, 4000);

    // Otra pestaña (el cliente o el admin) cambió datos locales: se refleja al instante.
    window.addEventListener('storage', (evento) => {
        if (evento.key !== 'kawa_demo_v1') return;
        sincronizar();
        if (document.getElementById('modal-chat').classList.contains('active')) {
            pintarChat();
        } else {
            render();
        }
    });
}

iniciar();
