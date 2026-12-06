// ============================================================
// SESIÓN — MODO DEMOSTRACIÓN LOCAL
// ============================================================
// Mantiene la misma interfaz que `auth.js` (entrar, registrar, salir,
// sesionActual, perfilDe) pero contra la base local de `datos.js`.
//
// Cuando exista el proyecto de Supabase:
//   1. correr docs/02-tecnico/supabase-auth-rls.sql
//   2. en `app.js`, cambiar  import ... from './sesion.js'  por  './auth.js'
//   3. en `panel.js`, el mismo cambio
// Nada más. Las pantallas no cambian.

import {
    buscarUsuarioPorEmail,
    buscarUsuarioPorId,
    verificarClave,
    crearUsuario,
    actualizarUsuario,
    sincronizar
} from './datos.js';

const CLAVE_SESION = 'kawa_sesion_demo';

// La sesión va en sessionStorage: cada pestaña mantiene su propio usuario.
// Así se puede abrir el cotizador como cliente en una pestaña y el panel como
// admin en otra, compartiendo los pedidos por localStorage. Con Supabase real
// la sesión compartida la maneja el cliente de Supabase.
const almacenSesion = globalThis.sessionStorage ?? globalThis.localStorage;

function guardarSesion(idUsuario) {
    almacenSesion.setItem(CLAVE_SESION, String(idUsuario));
}

function leerSesion() {
    return Number(almacenSesion.getItem(CLAVE_SESION));
}

function borrarSesion() {
    almacenSesion.removeItem(CLAVE_SESION);
}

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
        emailVerificado: true,
        perfilCompleto: Boolean(usuario.telefono && usuario.cedula)
    };
}

export async function entrar({ email, clave }) {
    sincronizar();
    const usuario = buscarUsuarioPorEmail(email);
    if (!usuario) throw new Error('Correo o clave incorrectos.');
    if (!(await verificarClave(usuario, clave))) throw new Error('Correo o clave incorrectos.');

    guardarSesion(usuario.id);
    return perfilPublico(usuario);
}

export async function registrar({ email, clave, nombre, telefono, cedula }) {
    const usuario = await crearUsuario({
        email, clave, nombre, telefono, cedula, rol: 'cliente'
    });
    guardarSesion(usuario.id);
    return { requiereConfirmacion: false, perfil: perfilPublico(usuario) };
}

export async function sesionActual() {
    sincronizar();
    const id = leerSesion();
    if (!id) return null;
    const usuario = buscarUsuarioPorId(id);
    if (!usuario) {
        borrarSesion();
        return null;
    }
    return { user: perfilPublico(usuario) };
}

export async function actualizarPerfil({ nombre, telefono, cedula }) {
    const id = leerSesion();
    if (!id) throw new Error('Sesión vencida. Vuelve a entrar.');
    const usuario = actualizarUsuario(id, { nombre, telefono, cedula });
    return perfilPublico(usuario);
}

export function perfilDe(usuarioAuth) {
    if (!usuarioAuth) return null;
    const usuario = buscarUsuarioPorId(usuarioAuth.id_usuario ?? usuarioAuth.id);
    return perfilPublico(usuario);
}

export function salir() {
    borrarSesion();
}
