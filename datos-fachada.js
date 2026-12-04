// ============================================================
// FACHADA DE DATOS — API o demostración local
// ============================================================
// Todo lo que toca datos pasa por aquí. Si la API responde, se usa
// PostgreSQL; si no, se usa localStorage sin cambiar las pantallas.
// Las funciones son asíncronas en los dos modos para que el código que las
// consume sea el mismo. Ver `config.js`.

import * as local from './datos.js';
import * as api from './api.js';
import { detectarModo } from './config.js';

// Constantes y reglas puras: son iguales en los dos modos.
export const ROLES = local.ROLES;
export const ESTADOS = local.ESTADOS;
export const PERMISOS_ESTADO = local.PERMISOS_ESTADO;
export const estadosPermitidos = local.estadosPermitidos;
export const puedeCambiarA = local.puedeCambiarA;
export const siguienteEstado = local.siguienteEstado;

// En modo API el servidor manda; en local se relee localStorage. Es síncrona
// a propósito porque las pantallas la llaman sin await.
export function sincronizar() {
    local.sincronizar();
}

async function usaApi() {
    return (await detectarModo()) === 'api';
}

export async function listarOrdenes(filtro = {}) {
    return (await usaApi()) ? api.listarOrdenes(filtro) : local.listarOrdenes(filtro);
}

export async function obtenerOrden(idOrden) {
    return (await usaApi()) ? api.obtenerOrden(idOrden) : local.obtenerOrden(idOrden);
}

export async function crearOrden(datos) {
    return (await usaApi()) ? api.crearOrden(datos) : local.crearOrden(datos);
}

export async function vincularInvitado(token, cliente) {
    return (await usaApi()) ? api.vincularInvitado(token, cliente) : local.vincularInvitado(token, cliente);
}

export async function actualizarEstado(ordenId, nuevoEstado, usuario) {
    return (await usaApi())
        ? api.actualizarEstado(ordenId, nuevoEstado, usuario)
        : local.actualizarEstado(ordenId, nuevoEstado, usuario);
}

export async function agregarMensaje(ordenId, usuario, texto) {
    return (await usaApi())
        ? api.agregarMensaje(ordenId, usuario, texto)
        : local.agregarMensaje(ordenId, usuario, texto);
}

export async function listarUsuarios() {
    return (await usaApi()) ? api.listarUsuarios() : local.listarUsuarios();
}

export async function crearUsuario(datos) {
    return (await usaApi()) ? api.crearUsuario(datos) : local.crearUsuario(datos);
}

export async function cambiarRol(usuarioId, nuevoRol) {
    return (await usaApi()) ? api.cambiarRol(usuarioId, nuevoRol) : local.cambiarRol(usuarioId, nuevoRol);
}

// ------------------------------------------------------------
// Catálogo de productos (pedidos rápidos)
// ------------------------------------------------------------
export async function listarCatalogo(filtro = {}) {
    return (await usaApi()) ? api.listarCatalogo(filtro) : local.listarCatalogo(filtro);
}

export async function crearProductoCatalogo(datos) {
    return (await usaApi()) ? api.crearProductoCatalogo(datos) : local.crearProductoCatalogo(datos);
}

export async function actualizarProductoCatalogo(id, datos) {
    return (await usaApi())
        ? api.actualizarProductoCatalogo(id, datos)
        : local.actualizarProductoCatalogo(id, datos);
}

export async function cambiarActivoCatalogo(id, activo) {
    return (await usaApi())
        ? api.cambiarActivoCatalogo(id, activo)
        : local.cambiarActivoCatalogo(id, activo);
}

export async function contarMensajesCliente() {
    if (await usaApi()) {
        const ordenes = await api.listarOrdenes();
        return ordenes.reduce((total, orden) => total + (orden.mensajes?.length || 0), 0);
    }
    return local.contarMensajesCliente();
}
