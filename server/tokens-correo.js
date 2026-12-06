// =====================================================================
// Tokens de un solo uso para correo (confirmar cuenta / recuperar clave)
// =====================================================================
// El token original viaja en el enlace del correo; en la base solo queda
// su SHA-256. La operación se ejecuta dentro de una transacción: si el
// cambio falla, el token no se marca como usado y se puede reintentar.
// =====================================================================

import { consultar, transaccion } from './db.js';
import { hashToken, nuevoToken } from './auth.js';

const HORAS = {
    verificar: 24,
    recuperar: 1
};

/**
 * Crea un token nuevo e invalida los anteriores del mismo tipo.
 * @returns {Promise<string>} token original (el que va en el enlace).
 */
export async function crearTokenCorreo(usuarioId, tipo) {
    if (!HORAS[tipo]) throw new Error('Tipo de token desconocido.');

    // Limpieza oportunista: tokens vencidos o ya usados de este usuario.
    await consultar(
        `delete from tokens_correo
          where usuario_id = $1 and tipo = $2 and (usado or expira <= now())`,
        [usuarioId, tipo]
    ).catch(() => {});

    const token = nuevoToken();
    await consultar(
        `insert into tokens_correo (usuario_id, tipo, token_hash, expira)
         values ($1, $2, $3, now() + ($4 || ' hours')::interval)`,
        [usuarioId, tipo, hashToken(token), String(HORAS[tipo])]
    );
    return token;
}

/**
 * Busca un token válido y ejecuta `accion(cliente, usuarioId)` en la misma
 * transacción. Devuelve el id del usuario o null si el token no sirve.
 */
export async function conTokenCorreo(token, tipo, accion) {
    const limpio = String(token || '').trim();
    if (!limpio || limpio.length > 200) return null;

    return transaccion(async cliente => {
        const { rows } = await cliente.query(
            `select id, usuario_id
               from tokens_correo
              where token_hash = $1 and tipo = $2 and not usado and expira > now()
              for update`,
            [hashToken(limpio), tipo]
        );
        if (!rows.length) return null;

        await accion(cliente, rows[0].usuario_id);
        await cliente.query('update tokens_correo set usado = true where id = $1', [rows[0].id]);
        return rows[0].usuario_id;
    });
}
