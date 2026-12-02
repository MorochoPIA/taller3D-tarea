import pg from 'pg';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
    console.error('[db] Falta DATABASE_URL. Revisa .env.example o las variables de Render.');
}

// Render entrega una URL interna (sin SSL) y una externa (con SSL).
// Con `PGSSL=require` se fuerza SSL; por defecto se activa solo si la URL
// apunta fuera de localhost.
const url = process.env.DATABASE_URL || '';
const fueraDeLocal = !/localhost|127\.0\.0\.1|::1/.test(url);
const ssl = process.env.PGSSL === 'disable'
    ? false
    : (process.env.PGSSL === 'require' || fueraDeLocal)
        ? { rejectUnauthorized: false }
        : false;

export const pool = new Pool({
    connectionString: url,
    ssl,
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000
});

pool.on('error', error => {
    console.error('[db] Error inesperado en el pool:', error.message);
});

export const consultar = (texto, params) => pool.query(texto, params);

/** Envuelve varias consultas en una transacción. */
export async function transaccion(fn) {
    const cliente = await pool.connect();
    try {
        await cliente.query('BEGIN');
        const resultado = await fn(cliente);
        await cliente.query('COMMIT');
        return resultado;
    } catch (error) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        cliente.release();
    }
}

export async function cerrarPool() {
    await pool.end();
}
