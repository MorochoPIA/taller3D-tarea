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

/**
 * Los dos módulos devuelven el perfil ya normalizado
 * (`id_usuario`, `id_cliente`, nombre, rol...). Solo se protege el nulo.
 */
export function perfilDe(usuarioAuth) {
    return usuarioAuth || null;
}
