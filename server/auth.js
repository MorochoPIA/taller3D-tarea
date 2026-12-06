import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { consultar } from './db.js';

const scrypt = promisify(scryptCb);

const LARGO_CLAVE = 64;
const DIAS_SESION = Number(process.env.DIAS_SESION || 7);

export const ROLES = ['cliente', 'operador', 'despachador', 'admin'];

// ---------------------------------------------------------------------
// Claves: scrypt con sal aleatoria. Nunca se guarda la clave original.
// Formato almacenado: scrypt$<salHex>$<hashHex>
// ---------------------------------------------------------------------
export async function hashearClave(clave) {
    const sal = randomBytes(16);
    const hash = await scrypt(String(clave), sal, LARGO_CLAVE);
    return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`;
}

export async function verificarClave(clave, almacenado) {
    try {
        const [algoritmo, salHex, hashHex] = String(almacenado).split('$');
        if (algoritmo !== 'scrypt' || !salHex || !hashHex) return false;
        const esperado = Buffer.from(hashHex, 'hex');
        const obtenido = await scrypt(String(clave), Buffer.from(salHex, 'hex'), esperado.length);
        return esperado.length === obtenido.length && timingSafeEqual(esperado, obtenido);
    } catch {
        return false;
    }
}

// ---------------------------------------------------------------------
// Sesiones: token opaco en la cabecera Authorization: Bearer <token>
// En la base se guarda solo el SHA-256 del token.
// ---------------------------------------------------------------------
export function hashToken(token) {
    return createHash('sha256').update(String(token)).digest('hex');
}

export function nuevoToken() {
    return randomBytes(32).toString('hex');
}

export async function crearSesion(usuarioId, cliente = null) {
    const token = nuevoToken();
    const ejecutor = cliente ? cliente.query.bind(cliente) : consultar;

    // Limpieza oportunista: no dejar crecer la tabla con sesiones vencidas.
    await ejecutor('delete from sesiones where usuario_id = $1 and expira <= now()', [usuarioId]);

    const sql = `
        insert into sesiones (token_hash, usuario_id, expira)
        values ($1, $2, now() + ($3 || ' days')::interval)
        returning expira`;
    const { rows } = await ejecutor(sql, [hashToken(token), usuarioId, String(DIAS_SESION)]);
    return { token, expira: rows[0].expira };
}

export function perfilPublico(usuario) {
    const telefono = usuario.telefono || '';
    const cedula = usuario.cedula || '';
    return {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        telefono,
        cedula,
        rol: usuario.rol,
        email_verificado: usuario.email_verificado !== false,
        perfil_completo: Boolean(telefono && cedula),
        creado: usuario.creado
    };
}

/** Middleware: exige sesión válida y deja `req.usuario`. */
export async function requireAuth(req, res, next) {
    try {
        const cabecera = req.get('authorization') || '';
        const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7).trim() : '';
        if (!token) {
            return res.status(401).json({ error: 'Falta el token de sesión.' });
        }

        const { rows } = await consultar(
            `select u.id, u.nombre, u.email, u.telefono, u.cedula, u.rol,
                    u.email_verificado, u.creado,
                    s.token_hash, s.expira
               from sesiones s
               join usuarios u on u.id = s.usuario_id
              where s.token_hash = $1 and s.expira > now()`,
            [hashToken(token)]
        );

        if (!rows.length) {
            return res.status(401).json({ error: 'Sesión vencida o inválida. Vuelve a entrar.' });
        }

        req.token = token;
        req.usuario = rows[0];
        next();
    } catch (error) {
        next(error);
    }
}

/** Middleware: solo administradores. */
export function requireAdmin(req, res, next) {
    if (req.usuario?.rol !== 'admin') {
        return res.status(403).json({ error: 'Solo el administrador puede hacer esto.' });
    }
    next();
}

/** Los roles del taller ven todas las órdenes; el cliente solo las suyas. */
export const esTaller = rol => rol === 'admin' || rol === 'operador' || rol === 'despachador';
