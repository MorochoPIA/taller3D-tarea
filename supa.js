import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// ##### El proyecto `inhldccvcdrieqhcmypz` ya no existe: su dominio devuelve NXDOMAIN
// (verificado el 2026-12-01). Hay que crear un proyecto nuevo y pegar aquí su URL y su
// clave pública. Paso a paso en docs/02-tecnico/SUPABASE-SETUP.md
const SUPABASE_URL = 'https://inhldccvcdrieqhcmypz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_cTB0IgHuNzLD3dGL6FzJDQ_HBo1DAx5';

// Sin límite de tiempo, un backend caído deja la app colgada sin decir nada.
// Con esto falla en 8 s y el usuario ve un mensaje entendible.
function fetchConLimite(input, init = {}) {
    if (init.signal) return fetch(input, init);
    return fetch(input, { ...init, signal: AbortSignal.timeout(8000) });
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
    },
    global: { fetch: fetchConLimite }
});

// Permite que la interfaz avise cuando no hay backend, en vez de mostrar
// "no tienes pedidos" cuando en realidad la consulta falló.
export async function hayConexionBase() {
    try {
        const { error } = await supabase.from('clientes').select('id_cliente').limit(1);
        return !error || !/fetch|timeout|abort|network/i.test(String(error.message || ''));
    } catch (error) {
        return false;
    }
}
