// ============================================================
// CAPA DE DATOS — MODO DEMOSTRACIÓN LOCAL
// ============================================================
// Guarda todo en localStorage para que el sistema funcione sin backend.
// Es lo que permite presentar mañana con el proyecto de Supabase caído.
//
// LÍMITES (no disimular):
//   * Los datos viven en este navegador. No se comparten entre equipos.
//   * Cualquiera con acceso al equipo puede abrir DevTools y leerlos.
//   * No sustituye a Supabase: es un modo de demostración.
//
// PARA CONECTAR SUPABASE: reemplazar el cuerpo de estas funciones por las
// consultas de `supabase.from(...)` y cambiar el import de `sesion.js` a
// `auth.js`. La interfaz de este módulo es la que consumen las pantallas.

import { PRODUCTOS_CATALOGO } from './catalogo-semilla.js';

const CLAVE_ALMACEN = 'kawa_demo_v1';

export const ROLES = ['cliente', 'operador', 'despachador', 'admin'];

const TIPOS_CATALOGO = [
    'letrero_neon', 'letrero_pvc', 'letrero_3d', 'llavero',
    'reconocimiento_3d', 'reconocimiento_2d', 'figura'
];

// ADR-022: el borrador se retiró; queda solo el pedido confirmado y el flujo del taller.
export const ESTADOS = [
    'Pendiente de Pago',
    'En Cola',
    'Imprimiendo',
    'Control de Calidad',
    'Listo para Entrega',
    'Enviado',
    'Entregado'
];

// Qué estados puede poner cada rol. El admin puede todos.
export const PERMISOS_ESTADO = {
    operador: ['En Cola', 'Imprimiendo', 'Control de Calidad', 'Listo para Entrega'],
    despachador: ['Enviado', 'Entregado'],
    admin: ESTADOS
};

// Orden natural del proceso, para calcular el siguiente paso.
const SECUENCIA = ESTADOS;

// Estados que exigen un estado anterior concreto. El admin puede corregir.
const ANTERIORES_POR_ESTADO = {
    'Enviado': ['Listo para Entrega'],
    'Entregado': ['Enviado']
};

let db = null;

// Hash de demostración. Con backend real la clave la maneja Supabase Auth.
async function hashClave(clave) {
    const texto = 'kawa-demo::' + clave;
    if (globalThis.crypto?.subtle) {
        const datos = new TextEncoder().encode(texto);
        const buffer = await crypto.subtle.digest('SHA-256', datos);
        return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Respaldo si el navegador no da crypto.subtle (por ejemplo, abierto como archivo).
    let h = 5381;
    for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
    return 'djb2-' + h.toString(16);
}

function guardar() {
    localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(db));
}

const ahora = () => new Date().toISOString();

function catalogoInicial() {
    return PRODUCTOS_CATALOGO.map((producto, indice) => ({
        id: indice + 1,
        nombre: producto.nombre,
        tipo: producto.tipo,
        tamano: producto.tamano,
        precio: Number(producto.precio),
        descripcion: producto.descripcion,
        imagen: producto.imagen,
        extras: (producto.extras || []).map(extra => ({
            nombre: extra.nombre,
            precio: Number(extra.precio)
        })),
        activo: true,
        creado: ahora(),
        actualizado: ahora()
    }));
}

async function semilla() {
    const claves = {
        admin: await hashClave('admin123'),
        operador: await hashClave('operador123'),
        despachador: await hashClave('despacho123'),
        cliente: await hashClave('cliente123')
    };

    const usuarios = [
        { id: 1, nombre: 'Administrador Kawa', email: 'admin@kawa.local', telefono: '0424-0000001', cedula: '31012830', rol: 'admin', claveHash: claves.admin, creado: ahora() },
        { id: 2, nombre: 'Luis Operador', email: 'operador@kawa.local', telefono: '0424-0000002', cedula: '31438161', rol: 'operador', claveHash: claves.operador, creado: ahora() },
        { id: 3, nombre: 'Carla Despacho', email: 'despachador@kawa.local', telefono: '0424-0000003', cedula: '30099859', rol: 'despachador', claveHash: claves.despachador, creado: ahora() },
        { id: 4, nombre: 'María Cliente', email: 'cliente@kawa.local', telefono: '0424-0000004', cedula: '12345678', rol: 'cliente', claveHash: claves.cliente, creado: ahora() }
    ];

    // Pedidos de ejemplo, marcados como demostración en la interfaz.
    const ordenes = [
        {
            id: 1041, clienteId: 4, clienteNombre: 'María Cliente', invitadoToken: null,
            tipo: 'llavero', detalle: 'Cant: 12 | Medidas: -x-cm | Llaveros con el logo del colegio',
            total: 26.40, estado: 'Imprimiendo', creado: ahora(), demo: true,
            historial: [
                { estado: 'Pendiente de Pago', por: 'María Cliente', fecha: ahora() },
                { estado: 'En Cola', por: 'Administrador Kawa', fecha: ahora() },
                { estado: 'Imprimiendo', por: 'Luis Operador', fecha: ahora() }
            ],
            mensajes: [
                { id: 1, autor: 'María Cliente', rol: 'cliente', texto: '¿Cuánto tarda el pedido?', fecha: ahora() },
                { id: 2, autor: 'Administrador Kawa', rol: 'admin', texto: 'Listo en 2 días hábiles, te aviso cuando salga.', fecha: ahora() }
            ]
        },
        {
            id: 1042, clienteId: 4, clienteNombre: 'María Cliente', invitadoToken: null,
            clienteTelefono: '0424-0000004', clienteCedula: '12345678',
            nombreReceptor: 'María Cliente', direccionEntrega: 'Av. 23 de Enero, casa 10, Barinas',
            tipo: 'reconocimiento_3d', detalle: 'Cant: 1 | Medidas: -x-cm | Trofeo 20 cm',
            total: 25.00, estado: 'Listo para Entrega', creado: ahora(), demo: true,
            historial: [{ estado: 'Listo para Entrega', por: 'Luis Operador', fecha: ahora() }],
            mensajes: []
        },
        {
            id: 1043, clienteId: null, clienteNombre: 'Invitado', invitadoToken: 'demo-invitado',
            tipo: 'letrero_neon', detalle: 'Cant: 1 | Medidas: 50x25cm | Letrero "Belleza Eterna"',
            total: 56.25, estado: 'Pendiente de Pago', creado: ahora(), demo: true,
            historial: [{ estado: 'Pendiente de Pago', por: 'Invitado', fecha: ahora() }],
            mensajes: []
        }
    ];

    return {
        usuarios,
        ordenes,
        catalogo: catalogoInicial(),
        siguienteUsuario: 5,
        siguienteOrden: 1044,
        siguienteMensaje: 3,
        siguienteCatalogo: PRODUCTOS_CATALOGO.length + 1
    };
}

if (!db) {
    try {
        const guardado = JSON.parse(localStorage.getItem(CLAVE_ALMACEN));
        db = guardado && Array.isArray(guardado.usuarios) ? guardado : await semilla();
    } catch (error) {
        db = await semilla();
    }
    if (!Array.isArray(db.catalogo)) {
        db.catalogo = catalogoInicial();
    }
    if (!Number.isInteger(db.siguienteCatalogo)) {
        const mayor = db.catalogo.reduce((maximo, producto) => Math.max(maximo, Number(producto.id) || 0), 0);
        db.siguienteCatalogo = mayor + 1;
    }
    guardar();
}

// ------------------------------------------------------------
// Sincronización entre pestañas (modo demostración)
// ------------------------------------------------------------
// Cada pestaña tiene su propia copia en memoria de `db`. Cuando otra pestaña
// guarda un cambio, hay que releer localStorage para no trabajar con datos
// viejos. Se llama desde el evento `storage` y desde los refrescos periódicos.
export function sincronizar() {
    try {
        const guardado = JSON.parse(localStorage.getItem(CLAVE_ALMACEN));
        if (guardado && Array.isArray(guardado.usuarios) && Array.isArray(guardado.ordenes)) {
            db = guardado;
            if (!Array.isArray(db.catalogo)) {
                db.catalogo = catalogoInicial();
                guardar();
            }
        }
    } catch (error) {
        // Si el dato guardado está corrupto, se conserva lo que hay en memoria.
    }
}

// ------------------------------------------------------------
// Usuarios
// ------------------------------------------------------------
export function listarUsuarios() {
    return [...db.usuarios].sort((a, b) => a.id - b.id);
}

export function buscarUsuarioPorEmail(email) {
    const buscado = String(email || '').trim().toLowerCase();
    return db.usuarios.find(u => u.email.toLowerCase() === buscado) || null;
}

export function buscarUsuarioPorId(id) {
    return db.usuarios.find(u => u.id === Number(id)) || null;
}

export async function verificarClave(usuario, clave) {
    if (!usuario) return false;
    return usuario.claveHash === await hashClave(clave);
}

export async function crearUsuario({ nombre, email, telefono, cedula, clave, rol = 'cliente' }) {
    sincronizar();
    if (!ROLES.includes(rol)) throw new Error('Rol inválido.');
    if (buscarUsuarioPorEmail(email)) throw new Error('Ese correo ya está registrado.');

    const usuario = {
        id: db.siguienteUsuario++,
        nombre: String(nombre).trim(),
        email: String(email).trim().toLowerCase(),
        telefono: String(telefono).trim(),
        cedula: String(cedula).trim(),
        rol,
        claveHash: await hashClave(clave),
        creado: ahora()
    };
    db.usuarios.push(usuario);
    guardar();
    return usuario;
}

export function actualizarUsuario(usuarioId, campos = {}) {
    sincronizar();
    const usuario = buscarUsuarioPorId(usuarioId);
    if (!usuario) throw new Error('Usuario no encontrado.');

    if (campos.nombre != null) usuario.nombre = String(campos.nombre).trim().slice(0, 120);
    if (campos.telefono != null) usuario.telefono = String(campos.telefono).trim().slice(0, 40);
    if (campos.cedula != null) usuario.cedula = String(campos.cedula).trim().slice(0, 20);
    guardar();
    return usuario;
}

export function cambiarRol(usuarioId, nuevoRol) {
    sincronizar();
    if (!ROLES.includes(nuevoRol)) throw new Error('Rol inválido.');
    const usuario = buscarUsuarioPorId(usuarioId);
    if (!usuario) throw new Error('Usuario no encontrado.');

    // Nunca dejar el sistema sin un administrador.
    if (usuario.rol === 'admin' && nuevoRol !== 'admin') {
        const admins = db.usuarios.filter(u => u.rol === 'admin').length;
        if (admins <= 1) throw new Error('Debe quedar al menos un administrador.');
    }

    usuario.rol = nuevoRol;
    guardar();
    return usuario;
}

// ------------------------------------------------------------
// Catálogo de productos (pedidos rápidos)
// ------------------------------------------------------------
function validarProducto(datos) {
    const limpio = {
        nombre: String(datos.nombre ?? '').trim().slice(0, 80),
        tipo: String(datos.tipo ?? '').trim(),
        tamano: String(datos.tamano ?? '').trim().slice(0, 60),
        precio: Number(datos.precio),
        descripcion: String(datos.descripcion ?? '').trim().slice(0, 500),
        imagen: String(datos.imagen ?? '').trim(),
        extras: [],
        activo: datos.activo !== false
    };

    if (limpio.nombre.length < 2) throw new Error('El nombre debe tener al menos 2 caracteres.');
    if (!TIPOS_CATALOGO.includes(limpio.tipo)) throw new Error('Tipo de producto inválido.');
    if (!(limpio.precio > 0) || limpio.precio > 100000) {
        throw new Error('El precio debe ser mayor que cero y menor a 100.000.');
    }
    if (limpio.imagen) {
        const esImagen = /^data:image\/(png|jpeg|webp|svg\+xml)(;base64)?,/.test(limpio.imagen)
            || /^https:\/\/[^\s]+$/.test(limpio.imagen);
        if (!esImagen) throw new Error('La imagen debe ser un archivo o una URL válida.');
        if (limpio.imagen.length > 900000) throw new Error('La imagen es demasiado pesada.');
    }

    const extras = Array.isArray(datos.extras) ? datos.extras.slice(0, 10) : [];
    for (const extra of extras) {
        const nombre = String(extra?.nombre ?? '').trim().slice(0, 60);
        const precio = Number(extra?.precio ?? 0);
        if (!nombre) continue;
        if (!Number.isFinite(precio) || precio < 0 || precio > 10000) {
            throw new Error(`El precio del extra "${nombre}" no es válido.`);
        }
        if (limpio.extras.some(e => e.nombre.toLowerCase() === nombre.toLowerCase())) {
            throw new Error(`El extra "${nombre}" está repetido.`);
        }
        limpio.extras.push({ nombre, precio: Math.round(precio * 100) / 100 });
    }

    return limpio;
}

export function listarCatalogo({ soloActivos = true } = {}) {
    sincronizar();
    return [...db.catalogo]
        .filter(producto => !soloActivos || producto.activo !== false)
        .sort((a, b) => a.id - b.id);
}

export function crearProductoCatalogo(datos) {
    sincronizar();
    const limpio = validarProducto(datos);
    const producto = {
        id: db.siguienteCatalogo++,
        ...limpio,
        creado: ahora(),
        actualizado: ahora()
    };
    db.catalogo.push(producto);
    guardar();
    return producto;
}

export function actualizarProductoCatalogo(id, datos) {
    sincronizar();
    const producto = db.catalogo.find(p => p.id === Number(id));
    if (!producto) throw new Error('Producto no encontrado.');

    const limpio = validarProducto({ ...producto, ...datos });
    Object.assign(producto, limpio, { actualizado: ahora() });
    guardar();
    return producto;
}

export function cambiarActivoCatalogo(id, activo) {
    return actualizarProductoCatalogo(id, { activo: Boolean(activo) });
}

// ------------------------------------------------------------
// Órdenes
// ------------------------------------------------------------
export function listarOrdenes(filtro = {}) {
    let lista = [...db.ordenes].sort((a, b) => b.id - a.id);

    if (filtro.clienteId != null) {
        lista = lista.filter(o => o.clienteId === Number(filtro.clienteId));
    }
    if (Array.isArray(filtro.estados) && filtro.estados.length) {
        lista = lista.filter(o => filtro.estados.includes(o.estado));
    }
    if (filtro.soloInvitados) {
        lista = lista.filter(o => o.clienteId == null);
    }
    return lista;
}

export function obtenerOrden(idOrden) {
    return db.ordenes.find(o => o.id === Number(idOrden)) || null;
}

// El perfil puede traer `id` (usuarios locales) o `id_cliente` (Supabase Auth).
function idClienteDe(cliente) {
    if (!cliente) return null;
    const id = Number(cliente.id_cliente ?? cliente.id);
    return Number.isFinite(id) ? id : null;
}

export function crearOrden({ cliente, invitadoToken = null, tipo, detalle, total, estado = 'Pendiente de Pago', urlModelo = null, nombreReceptor = '', direccionEntrega = '' }) {
    sincronizar();
    if (!(Number(total) > 0)) throw new Error('El total debe ser mayor que cero.');
    if (!ESTADOS.includes(estado)) throw new Error('Estado inválido.');

    const idCliente = idClienteDe(cliente);
    const orden = {
        id: db.siguienteOrden++,
        clienteId: idCliente,
        clienteNombre: cliente ? cliente.nombre : 'Invitado',
        clienteTelefono: cliente?.telefono || '',
        clienteCedula: cliente?.cedula || '',
        nombreReceptor: String(nombreReceptor || '').trim(),
        direccionEntrega: String(direccionEntrega || '').trim(),
        invitadoToken: idCliente != null ? null : invitadoToken,
        tipo,
        detalle,
        urlModelo,
        total: Number(total),
        estado,
        creado: ahora(),
        historial: [{ estado, por: cliente ? cliente.nombre : 'Invitado', fecha: ahora() }],
        mensajes: []
    };
    db.ordenes.push(orden);
    guardar();
    return orden;
}

export function vincularInvitado(token, cliente) {
    sincronizar();
    const idCliente = idClienteDe(cliente);
    if (!token || idCliente == null) return 0;
    let vinculadas = 0;
    db.ordenes.forEach(orden => {
        if (orden.invitadoToken === token && orden.clienteId == null) {
            orden.clienteId = idCliente;
            orden.clienteNombre = cliente.nombre;
            orden.invitadoToken = null;
            orden.historial.push({
                estado: orden.estado,
                por: cliente.nombre + ' (cuenta formalizada)',
                fecha: ahora()
            });
            vinculadas++;
        }
    });
    if (vinculadas) guardar();
    return vinculadas;
}

export function estadosPermitidos(rol) {
    return PERMISOS_ESTADO[rol] || [];
}

export function puedeCambiarA(rol, estado) {
    return estadosPermitidos(rol).includes(estado);
}

export function actualizarEstado(ordenId, nuevoEstado, usuario) {
    sincronizar();
    const orden = obtenerOrden(ordenId);
    if (!orden) throw new Error('Orden no encontrada.');
    if (!ESTADOS.includes(nuevoEstado)) throw new Error('Estado inválido.');
    if (!puedeCambiarA(usuario.rol, nuevoEstado)) {
        throw new Error(`El rol ${usuario.rol} no puede pasar una orden a "${nuevoEstado}".`);
    }
    if (nuevoEstado === orden.estado) return orden;

    // Mismas reglas que el backend (server/index.js): sin retrocesos.
    if (usuario.rol !== 'admin') {
        const indiceActual = SECUENCIA.indexOf(orden.estado);
        const indiceNuevo = SECUENCIA.indexOf(nuevoEstado);
        if (indiceNuevo < indiceActual) {
            throw new Error('No se puede devolver la orden a un estado anterior.');
        }
        const anteriores = ANTERIORES_POR_ESTADO[nuevoEstado];
        if (anteriores && !anteriores.includes(orden.estado)) {
            throw new Error(`Para pasar a "${nuevoEstado}" la orden debe estar en "${anteriores.join('" o "')}".`);
        }
    }

    orden.estado = nuevoEstado;
    orden.historial.push({ estado: nuevoEstado, por: usuario.nombre, fecha: ahora() });
    guardar();
    return orden;
}

// Siguiente estado que ese rol puede aplicar, respetando el orden del proceso.
export function siguienteEstado(orden, rol) {
    const permitidos = estadosPermitidos(rol);
    const actual = SECUENCIA.indexOf(orden.estado);
    for (let i = actual + 1; i < SECUENCIA.length; i++) {
        if (permitidos.includes(SECUENCIA[i])) return SECUENCIA[i];
    }
    return null;
}

// ------------------------------------------------------------
// Mensajes (cliente ↔ taller)
// ------------------------------------------------------------
export function agregarMensaje(ordenId, usuario, texto) {
    sincronizar();
    const orden = obtenerOrden(ordenId);
    if (!orden) throw new Error('Orden no encontrada.');

    const limpio = String(texto || '').trim();
    if (!limpio) throw new Error('Escribe un mensaje.');
    if (limpio.length > 600) throw new Error('El mensaje no puede pasar de 600 caracteres.');

    // El cliente solo escribe en sus propias órdenes.
    if (usuario.rol === 'cliente' && orden.clienteId !== idClienteDe(usuario)) {
        throw new Error('No puedes escribir en una orden que no es tuya.');
    }

    const mensaje = {
        id: db.siguienteMensaje++,
        autor: usuario.nombre,
        rol: usuario.rol,
        texto: limpio,
        fecha: ahora()
    };
    orden.mensajes.push(mensaje);
    guardar();
    return mensaje;
}

export function contarMensajesCliente() {
    return db.ordenes.reduce((total, orden) => total + (orden.mensajes?.length || 0), 0);
}
