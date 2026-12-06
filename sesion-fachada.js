// ============================================================
// FACHADA DE SESIÓN — API o demostración local
// ============================================================
// Las pantallas importan este módulo y no saben (ni les importa) si por
// debajo está PostgreSQL o localStorage. Ver `config.js`.

import * as local from './sesion.js';
import * as api from './api.js';
import { detectarModo } from './config.js';

async function usaApi() {
    return (await detectarModo()) === 'api';
}

export async function entrar(datos) {
    return (await usaApi()) ? api.entrar(datos) : local.entrar(datos);
}

export async function registrar(datos) {
    return (await usaApi()) ? api.registrar(datos) : local.registrar(datos);
}

export async function salir() {
    return (await usaApi()) ? api.salir() : local.salir();
}

export async function sesionActual() {
    return (await usaApi()) ? api.sesionActual() : local.sesionActual();
}

export async function verificarCorreo(token) {
    if (!(await usaApi())) {
        throw new Error('La confirmación por correo solo funciona con el servidor.');
    }
    return api.verificarCorreo(token);
}

export async function reenviarVerificacion(email) {
    if (!(await usaApi())) {
        throw new Error('El reenvío de correo solo funciona con el servidor.');
    }
    return api.reenviarVerificacion(email);
}

export async function solicitarRecuperacion(email) {
    if (!(await usaApi())) {
        throw new Error('La recuperación por correo solo funciona con el servidor.');
    }
    return api.solicitarRecuperacion(email);
}

export async function restablecerClave(datos) {
    if (!(await usaApi())) {
        throw new Error('El cambio de clave por correo solo funciona con el servidor.');
    }
    return api.restablecerClave(datos);
}

export async function entrarConGoogle(credential) {
    if (!(await usaApi())) {
        throw new Error('El acceso con Google solo funciona con el servidor.');
    }
    return api.entrarConGoogle(credential);
}

export async function configAuth() {
    if (!(await usaApi())) {
        return {
            correo: { modo: 'local', configurado: false, remitente: '' },
            google: { habilitado: false, clientId: '' }
        };
    }
    return api.configAuth();
}

export async function actualizarPerfil(datos) {
    return (await usaApi()) ? api.actualizarPerfil(datos) : local.actualizarPerfil(datos);
}

/**
 * Los dos módulos devuelven el perfil ya normalizado
 * (`id_usuario`, `id_cliente`, nombre, rol...). Solo se protege el nulo.
 */
export function perfilDe(usuarioAuth) {
    return usuarioAuth || null;
}
