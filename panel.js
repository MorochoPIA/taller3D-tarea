// ============================================================
// PANEL DEL TALLER — ADMIN, OPERADOR Y DESPACHADOR
// ============================================================
// Roles:
//   admin       → todo: pedidos, usuarios, cualquier estado
//   operador    → producción: En Cola → Listo para Entrega
//   despachador → logística: Enviado y Entregado
//   cliente     → no entra aquí; usa el cotizador

import { sesionActual, perfilDe, salir } from './sesion.js';
import {
    listarOrdenes,
    obtenerOrden,
    listarUsuarios,
    cambiarRol,
    crearUsuario,
    actualizarEstado,
    siguienteEstado,
    agregarMensaje,
    sincronizar,
    ROLES,
    ESTADOS
} from './datos.js';

let usuario = null;
let sesionGuardada = null;
let tabActiva = 'pedidos';
let chatOrdenId = null;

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
    const todas = listarOrdenes();
    if (usuario.rol === 'admin') return todas;
    if (usuario.rol === 'operador') return todas.filter(o => ESTADOS_OPERADOR.includes(o.estado));
    if (usuario.rol === 'despachador') return todas.filter(o => ESTADOS_DESPACHO.includes(o.estado));
    return [];
}

// Si el admin cambia el rol de esta persona, el panel se entera al refrescar
// y la saca si dejó de ser personal del taller.
function revalidarUsuario() {
    if (!sesionGuardada) return true;
    const actualizado = perfilDe(sesionGuardada.user);
    if (!actualizado || !ROLES_STAFF.includes(actualizado.rol)) {
        window.location.replace('cotizar.html');
        return false;
    }
    usuario = actualizado;
    return true;
}

// ------------------------------------------------------------
// Render principal
// ------------------------------------------------------------
function render() {
    if (!revalidarUsuario()) return;

    document.getElementById('panel-usuario').textContent =
        `${usuario.nombre} · ${usuario.rol}`;
    document.getElementById('panel-rol').textContent = `Rol: ${usuario.rol}`;

    // Si un admin se quita el rol, el tab de usuarios desaparece de inmediato.
    const tabUsuarios = document.querySelector('.tab[data-solo-admin]');
    if (tabUsuarios) tabUsuarios.hidden = usuario.rol !== 'admin';
    if (usuario.rol !== 'admin' && tabActiva === 'usuarios') tabActiva = 'pedidos';

    document.querySelectorAll('.tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabActiva);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.hidden = panel.id !== 'panel-' + tabActiva;
    });

    renderResumen();
    renderPedidos();
    if (tabActiva === 'usuarios') renderUsuarios();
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
        vacio.textContent = 'Sin pedidos visibles para tu rol.';
        contenedor.replaceChildren(vacio);
        return;
    }
    contenedor.replaceChildren(fragmento);
}

function renderPedidos() {
    const cuerpo = document.getElementById('tabla-pedidos');
    const ordenes = pedidosVisibles();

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
        nombre.textContent = o.clienteNombre || 'Invitado';
        cliente.appendChild(nombre);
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

        const estado = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = 'badge ' + claseEstado(o.estado);
        badge.textContent = o.estado;
        estado.appendChild(badge);

        const finanzas = document.createElement('td');
        finanzas.textContent = dinero(o.total);
        const fecha = document.createElement('div');
        fecha.className = 'detalle-sub';
        fecha.textContent = formatoFecha(o.creado);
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
        chat.textContent = `💬 ${o.mensajes.length}`;
        chat.title = 'Ver mensajes con el cliente';
        chat.addEventListener('click', () => abrirChat(o.id));
        acciones.appendChild(chat);

        fila.append(id, cliente, detalle, estado, finanzas, acciones);
        fragmento.appendChild(fila);
    });

    cuerpo.replaceChildren(fragmento);
}

function moverEstado(ordenId, nuevoEstado) {
    if (!confirm(`¿Pasar la orden #${ordenId} a "${nuevoEstado}"?`)) return;
    try {
        sincronizar();
        actualizarEstado(ordenId, nuevoEstado, usuario);
        render();
    } catch (error) {
        alert('❌ ' + error.message);
    }
}

// ------------------------------------------------------------
// Usuarios (solo admin)
// ------------------------------------------------------------
function renderUsuarios() {
    const cuerpo = document.getElementById('tabla-usuarios');
    const usuarios = listarUsuarios();
    const ordenes = listarOrdenes();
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
        const selector = document.createElement('select');
        selector.className = 'select-estado';
        ROLES.forEach(r => {
            const opt = document.createElement('option');
            opt.value = r;
            opt.textContent = r;
            if (r === u.rol) opt.selected = true;
            selector.appendChild(opt);
        });
        selector.addEventListener('change', () => {
            try {
                cambiarRol(u.id, selector.value);
                render();
            } catch (error) {
                alert('❌ ' + error.message);
                selector.value = u.rol;
            }
        });
        rol.appendChild(selector);

        fila.append(nombre, correo, contacto, pedidos, rol);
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
        if (clave.length < 6) throw new Error('La clave debe tener al menos 6 caracteres.');
        if (!ROLES.includes(rol)) throw new Error('Rol inválido.');

        await crearUsuario({ nombre, email, telefono, cedula, clave, rol });
        evento.target.reset();
        alert('✅ Usuario creado.');
        render();
    } catch (error) {
        alert('❌ ' + error.message);
    }
}

// ------------------------------------------------------------
// Chat
// ------------------------------------------------------------
function abrirChat(ordenId) {
    chatOrdenId = ordenId;
    pintarChat();
    document.getElementById('modal-chat').classList.add('active');
}

function pintarChat() {
    const orden = obtenerOrden(chatOrdenId);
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

function enviarMensaje() {
    const entrada = document.getElementById('chat-entrada');
    try {
        agregarMensaje(chatOrdenId, usuario, entrada.value);
        entrada.value = '';
        pintarChat();
        render();
    } catch (error) {
        alert('❌ ' + error.message);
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
        window.location.replace('cotizar.html');
        return;
    }

    document.getElementById('panel-usuario').textContent = `${usuario.nombre} · ${usuario.rol}`;
    document.getElementById('panel-rol').textContent = `Rol: ${usuario.rol}`;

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

    document.getElementById('btn-salir')?.addEventListener('click', () => {
        salir();
        window.location.href = 'cotizar.html';
    });

    render();

    // Refresco suave para ver los mensajes que llegan desde otra pestaña.
    // Con el chat abierto solo se repintan los mensajes, sin tocar lo que se escribe.
    setInterval(() => {
        const modal = document.getElementById('modal-chat');
        if (!modal.classList.contains('active')) {
            sincronizar();
            render();
        } else if (document.activeElement?.id !== 'chat-entrada') {
            sincronizar();
            pintarChat();
        }
    }, 4000);

    // Otra pestaña (el cliente o el admin) cambió datos: se refleja al instante.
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
