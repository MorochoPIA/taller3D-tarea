// ============================================================
// CLIENTE HTTP DE LA API (Node/Express + PostgreSQL)
// ============================================================
// Misma interfaz que `datos.js`, pero asíncrona y contra `/api`.
// El token de sesión vive en sessionStorage: cada pestaña puede estar
// logueada con un usuario distinto, igual que en el modo demostración.

import { apiBase } from './config.js';

const CLAVE_TOKEN = 'kawa_token_api';
const CLAVE_INVITADO = 'kawa_invitado_token';

export class ErrorApi extends Error {
    constructor(mensaje, status = 0, codigo = '') {
        super(mensaje);
        this.name = 'ErrorApi';
        this.status = status;
        this.codigo = codigo;
    }
}

export function leerToken() {
    try {
        return sessionStorage.getItem(CLAVE_TOKEN) || '';
    } catch (error) {
        return '';
    }
}

export function guardarToken(token) {
    try {
        if (token) sessionStorage.setItem(CLAVE_TOKEN, token);
        else sessionStorage.removeItem(CLAVE_TOKEN);
    } catch (error) {
        console.warn('No se pudo guardar el token de sesión:', error.message);
    }
}

export function tokenInvitado() {
    try {
        return localStorage.getItem(CLAVE_INVITADO) || '';
    } catch (error) {
        return '';
    }
}

export function guardarTokenInvitado(token) {
    try {
        if (token) localStorage.setItem(CLAVE_INVITADO, token);
    } catch (error) {
        console.warn('No se pudo guardar el token de invitado:', error.message);
    }
}

async function peticion(ruta, { metodo = 'GET', cuerpo, auth = true } = {}) {
    const cabeceras = { accept: 'application/json' };
    if (cuerpo !== undefined) cabeceras['content-type'] = 'application/json';

    const token = leerToken();
    if (auth && token) cabeceras.authorization = `Bearer ${token}`;

    // El token de invitado va por cabecera (nunca en la URL).
    const invitado = tokenInvitado();
    if (invitado) cabeceras['x-invitado-token'] = invitado;

    const opciones = { method: metodo, headers: cabeceras };
    if (cuerpo !== undefined) opciones.body = JSON.stringify(cuerpo);
    if (AbortSignal.timeout) opciones.signal = AbortSignal.timeout(15000);

    let respuesta;
    try {
        respuesta = await fetch(`${apiBase()}${ruta}`, opciones);
    } catch (error) {
        const mensaje = error.name === 'TimeoutError'
            ? 'El servidor tardó demasiado en responder.'
            : 'No se pudo conectar con el servidor. Revisa tu conexión.';
        throw new ErrorApi(mensaje, 0);
    }

    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
        throw new ErrorApi(
            datos?.error || `Error HTTP ${respuesta.status}`,
            respuesta.status,
            datos?.codigo || ''
        );
    }
    return datos;
}

/** Perfil normalizado que consumen las pantallas. */
export function perfilPublico(usuario) {
    if (!usuario) return null;
    return {
        id_usuario: usuario.id,
        id_cliente: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        telefono: usuario.telefono,
        cedula: usuario.cedula,
        rol: usuario.rol,
        emailVerificado: usuario.email_verificado !== false,
        perfilCompleto: usuario.perfil_completo !== false
    };
}

// ---------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------
export async function entrar({ email, clave }) {
    const datos = await peticion('/api/auth/login', {
        metodo: 'POST',
        cuerpo: { email, clave },
        auth: false
    });
    guardarToken(datos.token);
    return perfilPublico(datos.usuario);
}

export async function registrar({ email, clave, nombre, telefono, cedula }) {
    const datos = await peticion('/api/auth/registro', {
        metodo: 'POST',
        cuerpo: { email, clave, nombre, telefono, cedula },
        auth: false
    });
    // El servidor ya no abre sesión: la cuenta debe confirmar el correo.
    if (datos.token) guardarToken(datos.token);
    return {
        requiereConfirmacion: datos.requiereConfirmacion !== false,
        correoEnviado: datos.correoEnviado !== false,
        correoModo: datos.correoModo || '',
        email: datos.email || email,
        perfil: datos.usuario ? perfilPublico(datos.usuario) : null
    };
}

/** Confirma el correo y, si todo va bien, deja la sesión iniciada. */
export async function verificarCorreo(token) {
    const datos = await peticion('/api/auth/verificar', {
        metodo: 'POST',
        cuerpo: { token },
        auth: false
    });
    guardarToken(datos.token);
    return perfilPublico(datos.usuario);
}

/** Pide otro enlace de confirmación. El servidor responde igual exista o no la cuenta. */
export async function reenviarVerificacion(email) {
    return peticion('/api/auth/reenviar-verificacion', {
        metodo: 'POST',
        cuerpo: { email },
        auth: false
    });
}

/** Pide el enlace de recuperación. Misma respuesta exista o no la cuenta. */
export async function solicitarRecuperacion(email) {
    return peticion('/api/auth/recuperar', {
        metodo: 'POST',
        cuerpo: { email },
        auth: false
    });
}

export async function restablecerClave({ token, clave }) {
    return peticion('/api/auth/restablecer', {
        metodo: 'POST',
        cuerpo: { token, clave },
        auth: false
    });
}

export async function entrarConGoogle(credential) {
    const datos = await peticion('/api/auth/google', {
        metodo: 'POST',
        cuerpo: { credential },
        auth: false
    });
    guardarToken(datos.token);
    return perfilPublico(datos.usuario);
}

export async function configAuth() {
    return peticion('/api/auth/config', { auth: false });
}

export async function actualizarPerfil({ nombre, telefono, cedula }) {
    const datos = await peticion('/api/yo/perfil', {
        metodo: 'PATCH',
        cuerpo: { nombre, telefono, cedula }
    });
    return perfilPublico(datos.usuario);
}

export async function salir() {
    try {
        if (leerToken()) await peticion('/api/auth/salir', { metodo: 'POST' });
    } catch (error) {
        // Aunque falle la red, la sesión local se cierra igual.
        console.warn('No se pudo avisar al servidor del cierre:', error.message);
    } finally {
        guardarToken('');
    }
}

export async function sesionActual() {
    if (!leerToken()) return null;
    try {
        const datos = await peticion('/api/yo');
        return { user: perfilPublico(datos.usuario) };
    } catch (error) {
        if (error.status === 401) {
            guardarToken('');
            return null;
        }
        throw error;
    }
}

// ---------------------------------------------------------------------
// Órdenes
// ---------------------------------------------------------------------
export async function listarOrdenes(filtro = {}) {
    // El servidor ya limita a sus propios pedidos cuando el rol es cliente.
    // Para el taller devuelve todo, así que aquí se aplican los mismos
    // filtros que en `datos.js`.
    const datos = await peticion('/api/ordenes?limite=500');
    let lista = Array.isArray(datos.ordenes) ? datos.ordenes : [];

    if (filtro.clienteId != null) {
        lista = lista.filter(o => Number(o.clienteId) === Number(filtro.clienteId));
    }
    if (Array.isArray(filtro.estados) && filtro.estados.length) {
        lista = lista.filter(o => filtro.estados.includes(o.estado));
    }
    if (filtro.soloInvitados) {
        lista = lista.filter(o => o.clienteId == null);
    }
    return lista;
}

export async function obtenerOrden(idOrden) {
    const datos = await peticion(`/api/ordenes/${encodeURIComponent(idOrden)}`);
    return datos.orden || null;
}

export async function crearOrden({
    cliente,
    invitadoToken,
    tipo,
    detalle,
    total, // se ignora: el servidor recalcula el precio
    estado = 'Pendiente de Pago',
    urlModelo = null,
    cantidad = 1,
    ancho,
    alto,
    productoId = null,
    extras = [],
    nombreReceptor = '',
    direccionEntrega = ''
}) {
    const cuerpo = { tipo, detalle, cantidad, estado, urlModelo };
    if (nombreReceptor) cuerpo.nombreReceptor = String(nombreReceptor).slice(0, 120);
    if (direccionEntrega) cuerpo.direccionEntrega = String(direccionEntrega).slice(0, 280);
    if (Number.isFinite(ancho) && ancho > 0) cuerpo.ancho = ancho;
    if (Number.isFinite(alto) && alto > 0) cuerpo.alto = alto;
    if (productoId) {
        cuerpo.productoId = Number(productoId);
        cuerpo.extras = (Array.isArray(extras) ? extras : [])
            .map(extra => String(extra).slice(0, 60))
            .slice(0, 10);
    }
    if (!cliente && invitadoToken) cuerpo.invitadoToken = String(invitadoToken).slice(0, 80);

    const datos = await peticion('/api/ordenes', { metodo: 'POST', cuerpo });

    // El servidor puede generar el token de invitado; se guarda para agrupar
    // los siguientes pedidos y vincularlos al registrarse.
    if (!cliente && datos.orden?.invitadoToken) {
        guardarTokenInvitado(datos.orden.invitadoToken);
    }
    return datos.orden;
}

export async function vincularInvitado(token, cliente) {
    if (!token || !cliente) return 0;
    const datos = await peticion('/api/ordenes/vincular', {
        metodo: 'POST',
        cuerpo: { invitadoToken: token }
    });
    return Number(datos.vinculadas) || 0;
}

export async function actualizarEstado(ordenId, nuevoEstado, usuario) {
    const datos = await peticion(`/api/ordenes/${encodeURIComponent(ordenId)}/estado`, {
        metodo: 'PATCH',
        cuerpo: { estado: nuevoEstado }
    });
    return datos.orden;
}

// ---------------------------------------------------------------------
// Mensajes
// ---------------------------------------------------------------------
export async function agregarMensaje(ordenId, usuario, texto) {
    const datos = await peticion(
        `/api/ordenes/${encodeURIComponent(ordenId)}/mensajes`,
        { metodo: 'POST', cuerpo: { texto } }
    );
    return datos.mensaje;
}

// ---------------------------------------------------------------------
// Usuarios (solo admin)
// ---------------------------------------------------------------------
export async function listarUsuarios() {
    const datos = await peticion('/api/usuarios');
    return Array.isArray(datos.usuarios)
        ? datos.usuarios.map(u => ({
            ...u,
            emailVerificado: u.email_verificado !== false
        }))
        : [];
}

export async function crearUsuario({ nombre, email, telefono, cedula, clave, rol = 'cliente' }) {
    const datos = await peticion('/api/usuarios', {
        metodo: 'POST',
        cuerpo: { nombre, email, telefono, cedula, clave, rol }
    });
    return datos.usuario;
}

export async function cambiarRol(usuarioId, nuevoRol) {
    const datos = await peticion(`/api/usuarios/${encodeURIComponent(usuarioId)}/rol`, {
        metodo: 'PATCH',
        cuerpo: { rol: nuevoRol }
    });
    return datos.usuario;
}

// ---------------------------------------------------------------------
// Catálogo de productos
// ---------------------------------------------------------------------
export async function listarCatalogo({ soloActivos = true } = {}) {
    const ruta = soloActivos ? '/api/catalogo' : '/api/catalogo?todos=1';
    const datos = await peticion(ruta);
    return Array.isArray(datos.productos) ? datos.productos : [];
}

export async function crearProductoCatalogo(producto) {
    const datos = await peticion('/api/catalogo', { metodo: 'POST', cuerpo: producto });
    return datos.producto;
}

export async function actualizarProductoCatalogo(id, producto) {
    const datos = await peticion(`/api/catalogo/${encodeURIComponent(id)}`, {
        metodo: 'PATCH',
        cuerpo: producto
    });
    return datos.producto;
}

export async function cambiarActivoCatalogo(id, activo) {
    return actualizarProductoCatalogo(id, { activo: Boolean(activo) });
}

/** En modo API no hay nada que sincronizar entre pestañas: el servidor manda. */
export function sincronizar() {}
