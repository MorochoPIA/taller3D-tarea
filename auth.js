import { supabase } from './supa.js';

// ==========================================
// AUTENTICACIÓN CON SUPABASE AUTH (ADR-005)
// ==========================================
// El cliente puede cotizar como invitado. Solo al confirmar el pedido se
// identifica con correo + clave. La clave la maneja Supabase Auth: nunca se
// guarda en `clientes` ni en localStorage.
// El perfil (nombre, teléfono, cédula, rol) vive en `clientes` y se enlaza al
// usuario de Auth por la columna `auth_id`.
// Requiere ejecutar docs/02-tecnico/supabase-auth-rls.sql en el proyecto.

const COLUMNAS_PERFIL = 'id_cliente, nombre, rol';

function traducirError(error) {
    const texto = String(error?.message || error || '').toLowerCase();

    if (texto.includes('invalid login credentials')) return 'Correo o clave incorrectos.';
    if (texto.includes('email not confirmed')) return 'Falta confirmar tu correo. Revisa tu bandeja de entrada.';
    if (texto.includes('already registered') || texto.includes('already been registered')) {
        return 'Ese correo ya tiene cuenta. Inicia sesión.';
    }
    if (texto.includes('email logins are disabled')) {
        return 'El acceso por correo está desactivado en Supabase (Authentication → Providers → Email).';
    }
    if (texto.includes('signups not allowed') || texto.includes('signup is disabled')) {
        return 'El registro está desactivado en Supabase (Authentication → Providers).';
    }
    if (texto.includes('password should be')) return 'La clave es demasiado corta: mínimo 6 caracteres.';
    if (texto.includes('rate limit') || texto.includes('too many requests')) {
        return 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.';
    }
    if (texto.includes('column') && texto.includes('does not exist')) {
        return 'Falta ejecutar el SQL de docs/02-tecnico/supabase-auth-rls.sql en la base de datos.';
    }
    if (texto.includes('row-level security') || texto.includes('permission denied')) {
        return 'La base rechazó la operación por RLS. Falta ejecutar el SQL de docs/02-tecnico/supabase-auth-rls.sql.';
    }
    if (
        texto.includes('failed to fetch') || texto.includes('timeout') ||
        texto.includes('abort') || texto.includes('networkerror') ||
        texto.includes('network request failed')
    ) {
        return 'No se pudo conectar con Supabase. Revisa la URL y la clave en supa.js, y que el proyecto esté activo.';
    }
    return error?.message || 'Error inesperado de autenticación.';
}

// Devuelve el perfil del usuario que tiene sesión abierta, o null.
export async function perfilDe(usuarioAuth) {
    if (!usuarioAuth) return null;

    const { data, error } = await supabase
        .from('clientes')
        .select(COLUMNAS_PERFIL)
        .eq('auth_id', usuarioAuth.id)
        .maybeSingle();

    if (error) throw new Error(traducirError(error));
    return data || null;
}

export async function sesionActual() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(traducirError(error));
    return data.session || null;
}

export async function entrar({ email, clave }) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: clave });
    if (error) throw new Error(traducirError(error));

    const perfil = await perfilDe(data.user);
    if (!perfil) {
        await supabase.auth.signOut();
        throw new Error('Tu cuenta existe pero no tiene perfil de cliente. Vuelve a registrarte o avisa al taller.');
    }
    return perfil;
}

export async function registrar({ email, clave, nombre, telefono, cedula }) {
    const { data, error } = await supabase.auth.signUp({
        email,
        password: clave,
        options: { data: { nombre, telefono, cedula } }
    });
    if (error) throw new Error(traducirError(error));

    // Si el proyecto exige confirmar el correo, todavía no hay sesión.
    if (!data.session) return { requiereConfirmacion: true, perfil: null };

    const { data: perfil, error: errorPerfil } = await supabase
        .from('clientes')
        .insert([{
            auth_id: data.user.id,
            nombre,
            telefono,
            cedula,
            email,
            rol: 'cliente'
        }])
        .select(COLUMNAS_PERFIL)
        .single();

    if (errorPerfil) {
        // El perfil pudo crearlo un trigger al registrarse: se intenta leer.
        const existente = await perfilDe(data.user).catch(() => null);
        if (existente) return { requiereConfirmacion: false, perfil: existente };
        throw new Error(
            'La cuenta se creó, pero no se pudo guardar el perfil. ' + traducirError(errorPerfil)
        );
    }

    return { requiereConfirmacion: false, perfil };
}

export async function salir() {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(traducirError(error));
}
