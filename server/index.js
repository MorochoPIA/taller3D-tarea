import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { consultar, transaccion, cerrarPool } from './db.js';
import {
    ROLES,
    hashearClave,
    verificarClave,
    crearSesion,
    hashToken,
    perfilPublico,
    requireAuth,
    requireAdmin,
    esTaller
} from './auth.js';
import { calcularPrecio, dividirPago, TIPOS } from './pricing.js';
import { estadoIa, mejorarPrompt, generarImagen2d, generarModelo3d, consumirCuota } from './ia.js';
import { estadoCorreo, enviarVerificacion, enviarRecuperacion } from './correo.js';
import { googleHabilitado, googleClientId, validarIdToken } from './google.js';
import { crearTokenCorreo, conTokenCorreo } from './tokens-correo.js';
import { PRODUCTOS_CATALOGO } from '../catalogo-semilla.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(__dirname, '..');
const PUERTO = Number(process.env.PORT || 3000);

const ESTADOS = [
    'Borrador', 'Pendiente de Pago', 'En Cola', 'Imprimiendo',
    'Control de Calidad', 'Listo para Entrega', 'Enviado', 'Entregado'
];

const PERMISOS_ESTADO = {
    operador: ['En Cola', 'Imprimiendo', 'Control de Calidad', 'Listo para Entrega'],
    despachador: ['Enviado', 'Entregado'],
    admin: ESTADOS
};

// Estados que exigen un estado anterior concreto (no se puede saltar).
// El admin puede corregir cualquier cosa; el resto no.
const ANTERIORES_POR_ESTADO = {
    'Enviado': ['Listo para Entrega'],
    'Entregado': ['Enviado']
};

const app = express();
app.disable('x-powered-by');

// En Render (y cualquier proxy) hace falta confiar en X-Forwarded-For para
// que `req.ip` sea la IP del cliente y no la del proxy. Si no, el límite de
// intentos se aplica a todos los usuarios juntos.
const TRUST_PROXY = process.env.TRUST_PROXY
    ?? (process.env.RENDER ? '1' : '0');
if (TRUST_PROXY !== '0') app.set('trust proxy', Number(TRUST_PROXY) || 1);

app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
});

// Las respuestas de la API llevan datos privados: que no se guarden en caché.
app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
});

// Las rutas de IA mandan imágenes en base64 (logo del cliente o boceto 2D):
// necesitan más espacio que el JSON normal del resto de la API.
app.use('/api/ia', express.json({ limit: '12mb' }));
app.use(express.json({ limit: '2mb' }));

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const emailValido = email => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
const texto = (valor, max = 500) => String(valor ?? '').trim().slice(0, max);
const emailDe = valor => String(valor ?? '').trim().toLowerCase();

function errorHttp(status, mensaje, codigo = undefined) {
    const error = new Error(mensaje);
    error.status = status;
    if (codigo) error.codigo = codigo;
    return error;
}

/** URL pública del sitio, para armar los enlaces de los correos. */
function urlBase() {
    const configurada = process.env.APP_URL
        || process.env.RENDER_EXTERNAL_URL
        || (process.env.RENDER_EXTERNAL_HOSTNAME ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}` : '');
    const base = configurada || `http://127.0.0.1:${PUERTO}`;
    return base.replace(/\/+$/, '');
}

/** Enlace de un solo uso que abre la página correspondiente del frontend. */
function enlaceCorreo(pagina, tipo, token) {
    return `${urlBase()}/${pagina}?token=${encodeURIComponent(token)}&tipo=${tipo}`;
}

/** Entero positivo a partir de un parámetro de ruta. */
function idValido(valor, nombre = 'identificador') {
    const numero = Number(valor);
    if (!Number.isInteger(numero) || numero <= 0) {
        throw errorHttp(400, `El ${nombre} no es válido.`);
    }
    return numero;
}

/** Límite sencillo en memoria (por IP). Suficiente para una sola instancia. */
function limitar({ max = 20, ventanaMs = 60_000, mensaje } = {}) {
    const golpes = new Map();
    return (req, res, next) => {
        const ahora = Date.now();

        // Poda para que el Map no crezca sin control.
        if (golpes.size > 5000) {
            for (const [clave, registro] of golpes) {
                if (ahora - registro.desde > ventanaMs) golpes.delete(clave);
            }
        }

        const clave = req.ip || 'desconocido';
        const registro = golpes.get(clave) || { cuenta: 0, desde: ahora };
        if (ahora - registro.desde > ventanaMs) {
            registro.cuenta = 0;
            registro.desde = ahora;
        }
        registro.cuenta += 1;
        golpes.set(clave, registro);
        if (registro.cuenta > max) {
            return res.status(429).json({ error: mensaje || 'Demasiados intentos. Espera un minuto.' });
        }
        next();
    };
}

/** Token de invitado: solo por cabecera, para no dejarlo en la URL ni en logs. */
const invitadoTokenDe = req => texto(req.get('x-invitado-token'), 80) || null;

// Hash de relleno: el login tarda lo mismo exista o no el correo, para no
// delatar qué cuentas están registradas por el tiempo de respuesta.
const HASH_RELLENO = hashearClave(randomBytes(16).toString('hex'));

const SELECT_ORDEN = `
    select o.id, o.cliente_id, o.invitado_token, o.cliente_nombre,
           o.nombre_receptor, o.direccion_entrega, o.tipo,
           o.detalle, o.ancho_cm, o.alto_cm, o.cantidad, o.url_modelo,
           o.total_usd, o.estado, o.creado, o.actualizado,
           u.telefono as cliente_telefono, u.cedula as cliente_cedula,
           (select coalesce(json_agg(json_build_object(
                        'estado', h.estado, 'por', h.por, 'fecha', h.fecha) order by h.fecha), '[]'::json)
              from historial_estados h where h.orden_id = o.id) as historial,
           (select coalesce(json_agg(json_build_object(
                        'id', m.id, 'autor', m.autor, 'rol', m.rol,
                        'texto', m.texto, 'fecha', m.fecha) order by m.fecha), '[]'::json)
              from mensajes m where m.orden_id = o.id) as mensajes
      from ordenes o
      left join usuarios u on u.id = o.cliente_id`;

function formatearOrden(fila, { incluirToken = false } = {}) {
    return {
        id: fila.id,
        clienteId: fila.cliente_id,
        clienteNombre: fila.cliente_nombre,
        clienteTelefono: fila.cliente_telefono || '',
        clienteCedula: fila.cliente_cedula || '',
        nombreReceptor: fila.nombre_receptor || '',
        direccionEntrega: fila.direccion_entrega || '',
        tipo: fila.tipo,
        detalle: fila.detalle,
        ancho: fila.ancho_cm == null ? null : Number(fila.ancho_cm),
        alto: fila.alto_cm == null ? null : Number(fila.alto_cm),
        cantidad: fila.cantidad,
        urlModelo: fila.url_modelo,
        total: Number(fila.total_usd),
        estado: fila.estado,
        creado: fila.creado,
        actualizado: fila.actualizado,
        historial: fila.historial,
        mensajes: fila.mensajes,
        ...(incluirToken ? { invitadoToken: fila.invitado_token } : {})
    };
}

/** Devuelve la orden si el usuario puede verla; lanza 403/404 si no. */
async function ordenVisible(usuario, idOrden, invitadoToken = null) {
    const { rows } = await consultar(`${SELECT_ORDEN} where o.id = $1`, [Number(idOrden)]);
    const fila = rows[0];
    if (!fila) throw errorHttp(404, 'Pedido no encontrado.');

    const esDelCliente = fila.cliente_id != null && fila.cliente_id === usuario?.id;
    const esInvitado = fila.cliente_id == null && invitadoToken &&
        fila.invitado_token === String(invitadoToken);
    if (!esTaller(usuario?.rol) && !esDelCliente && !esInvitado) {
        throw errorHttp(403, 'No tienes permiso para ver este pedido.');
    }
    return { fila, esTaller: esTaller(usuario?.rol), esInvitado: Boolean(esInvitado) };
}

// ---------------------------------------------------------------------
// Salud y cotización pública
// ---------------------------------------------------------------------
app.get('/api/salud', async (req, res, next) => {
    try {
        await consultar('select 1');
        res.json({ ok: true, servicio: 'kawaproyect3d-api', base: 'postgresql' });
    } catch (error) {
        next(error);
    }
});

app.get('/api/tarifas', (req, res) => {
    res.json({ tipos: TIPOS, estados: ESTADOS });
});

app.post('/api/cotizar', limitar({ max: 60 }), (req, res, next) => {
    try {
        const precio = calcularPrecio(req.body || {});
        res.json({ ...precio, pago: dividirPago(precio.total) });
    } catch (error) {
        next(errorHttp(400, error.message));
    }
});

// ---------------------------------------------------------------------
// IA: texto, imagen 2D y modelo 3D
// ---------------------------------------------------------------------
// La imagen 2D es la opción más barata y la puede pedir un invitado (con
// límite por IP y tope diario). El modelo 3D consume cuota de GPU y exige
// sesión iniciada. Ver ADR-016.
app.get('/api/ia/estado', (req, res) => {
    res.json(estadoIa());
});

app.post('/api/ia/prompt', limitar({ max: 30 }), async (req, res, next) => {
    try {
        const prompt = texto(req.body?.prompt, 800);
        const tipo = texto(req.body?.tipo, 40);
        const contexto = texto(req.body?.contexto, 2000);
        if (!prompt) throw errorHttp(400, 'Describe tu idea para armar el prompt.');
        if (!tipo) throw errorHttp(400, 'Falta el tipo de producto.');
        res.json(await mejorarPrompt({ prompt, tipo, contexto }));
    } catch (error) {
        next(error);
    }
});

app.post(
    '/api/ia/imagen-2d',
    limitar({
        max: 8,
        ventanaMs: 10 * 60_000,
        mensaje: 'Demasiadas imágenes seguidas. Espera unos minutos.'
    }),
    async (req, res, next) => {
        try {
            if (!consumirCuota('imagen')) {
                return res.status(429).json({
                    codigo: 'IA_CUOTA_DIA',
                    error: 'Se alcanzó el límite diario de imágenes con IA. Intenta mañana o escríbenos por WhatsApp.'
                });
            }
            const prompt = String(req.body?.prompt || '').slice(0, 2000);
            const imagen = req.body?.imagen ? String(req.body.imagen) : null;
            const { mime, base64 } = await generarImagen2d({ prompt, imagen });
            res.setHeader('Content-Type', mime);
            res.setHeader('Cache-Control', 'no-store');
            res.send(Buffer.from(base64, 'base64'));
        } catch (error) {
            next(error);
        }
    }
);

app.post(
    '/api/ia/modelo-3d',
    requireAuth,
    limitar({
        max: 3,
        ventanaMs: 30 * 60_000,
        mensaje: 'Demasiados modelos 3D seguidos. Espera media hora.'
    }),
    async (req, res, next) => {
        try {
            if (!consumirCuota('modelo3d')) {
                return res.status(429).json({
                    codigo: 'IA_CUOTA_DIA',
                    error: 'Se alcanzó el límite diario de modelos 3D. Intenta mañana o pide apoyo al taller.'
                });
            }
            const imagen = String(req.body?.imagen || '');
            if (!imagen) throw errorHttp(400, 'Falta la imagen preparada para el modelo 3D.');
            res.json(await generarModelo3d({ imagen }));
        } catch (error) {
            next(error);
        }
    }
);

// ---------------------------------------------------------------------
// Catálogo de productos (pedidos rápidos con precio fijo)
// ---------------------------------------------------------------------
const redondear = n => Math.round(Number(n) * 100) / 100;

function formatearProducto(fila) {
    return {
        id: fila.id,
        nombre: fila.nombre,
        tipo: fila.tipo,
        tamano: fila.tamano,
        descripcion: fila.descripcion,
        precio: Number(fila.precio_usd),
        imagen: fila.imagen,
        extras: Array.isArray(fila.extras) ? fila.extras : [],
        activo: fila.activo,
        creado: fila.creado,
        actualizado: fila.actualizado
    };
}

/** Mezcla el cuerpo con el producto actual y valida todo. */
function validarProducto(body = {}, actual = {}) {
    const nombre = texto(body.nombre ?? actual.nombre, 80);
    const tipo = texto(body.tipo ?? actual.tipo, 40);
    const tamano = texto(body.tamano ?? actual.tamano, 60);
    const descripcion = texto(body.descripcion ?? actual.descripcion, 500);
    const precio = body.precio === undefined ? Number(actual.precio_usd) : Number(body.precio);
    const imagen = String(body.imagen ?? actual.imagen ?? '');
    const activo = body.activo === undefined
        ? actual.activo !== false
        : body.activo !== false && body.activo !== 'false';

    if (nombre.length < 2) throw errorHttp(400, 'El nombre debe tener al menos 2 caracteres.');
    if (!TIPOS.includes(tipo)) throw errorHttp(400, 'Tipo de producto inválido.');
    if (!Number.isFinite(precio) || precio <= 0 || precio > 100000) {
        throw errorHttp(400, 'El precio debe ser mayor que cero y menor a 100.000.');
    }
    if (imagen) {
        const esImagen = /^data:image\/(png|jpeg|webp|svg\+xml)(;base64)?,/.test(imagen)
            || /^https:\/\/[^\s]+$/i.test(imagen);
        if (!esImagen) throw errorHttp(400, 'La imagen debe ser un archivo o una URL válida.');
        if (imagen.length > 900000) throw errorHttp(400, 'La imagen es demasiado pesada.');
    }

    let extras = body.extras === undefined ? (actual.extras || []) : body.extras;
    if (!Array.isArray(extras)) throw errorHttp(400, 'Los extras deben ser una lista.');
    if (extras.length > 10) throw errorHttp(400, 'Máximo 10 extras por producto.');

    const limpios = [];
    for (const extra of extras) {
        const nombreExtra = texto(extra?.nombre, 60);
        const precioExtra = Number(extra?.precio);
        if (!nombreExtra) continue;
        if (!Number.isFinite(precioExtra) || precioExtra < 0 || precioExtra > 10000) {
            throw errorHttp(400, `El precio del extra "${nombreExtra}" no es válido.`);
        }
        if (limpios.some(e => e.nombre.toLowerCase() === nombreExtra.toLowerCase())) {
            throw errorHttp(400, `El extra "${nombreExtra}" está repetido.`);
        }
        limpios.push({ nombre: nombreExtra, precio: redondear(precioExtra) });
    }

    return { nombre, tipo, tamano, descripcion, precio, imagen, extras: limpios, activo };
}

async function productoActivo(id) {
    const { rows } = await consultar('select * from catalogo where id = $1', [Number(id)]);
    const producto = rows[0];
    if (!producto) throw errorHttp(400, 'El producto del catálogo no existe.');
    if (!producto.activo) throw errorHttp(400, 'El producto del catálogo no está disponible.');
    return producto;
}

app.get('/api/catalogo', async (req, res, next) => {
    try {
        const usuario = await usuarioOpcional(req);
        const verTodos = req.query.todos === '1' && usuario?.rol === 'admin';
        const { rows } = await consultar(
            `select * from catalogo ${verTodos ? '' : 'where activo = true'} order by id`
        );
        res.json({ productos: rows.map(formatearProducto) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/catalogo', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const producto = validarProducto(req.body || {});
        const { rows } = await consultar(
            `insert into catalogo
                (nombre, tipo, tamano, descripcion, precio_usd, imagen, extras, activo)
             values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
             returning *`,
            [
                producto.nombre, producto.tipo, producto.tamano, producto.descripcion,
                producto.precio, producto.imagen, JSON.stringify(producto.extras), producto.activo
            ]
        );
        res.status(201).json({ producto: formatearProducto(rows[0]) });
    } catch (error) {
        next(error);
    }
});

app.patch('/api/catalogo/:id', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const id = idValido(req.params.id, 'producto');
        const { rows: actuales } = await consultar('select * from catalogo where id = $1', [id]);
        const actual = actuales[0];
        if (!actual) throw errorHttp(404, 'Producto no encontrado.');

        const producto = validarProducto(req.body || {}, actual);
        const { rows } = await consultar(
            `update catalogo
                set nombre = $1, tipo = $2, tamano = $3, descripcion = $4,
                    precio_usd = $5, imagen = $6, extras = $7::jsonb,
                    activo = $8, actualizado = now()
              where id = $9
              returning *`,
            [
                producto.nombre, producto.tipo, producto.tamano, producto.descripcion,
                producto.precio, producto.imagen, JSON.stringify(producto.extras),
                producto.activo, id
            ]
        );
        res.json({ producto: formatearProducto(rows[0]) });
    } catch (error) {
        next(error);
    }
});

// ---------------------------------------------------------------------
// Autenticación
// ---------------------------------------------------------------------
app.get('/api/auth/config', (req, res) => {
    res.json({
        correo: estadoCorreo(),
        google: {
            habilitado: googleHabilitado(),
            clientId: googleClientId()
        }
    });
});

app.post('/api/auth/registro', limitar({ max: 10 }), async (req, res, next) => {
    try {
        const nombre = texto(req.body?.nombre, 120);
        const email = emailDe(req.body?.email);
        const clave = String(req.body?.clave || '');
        const telefono = texto(req.body?.telefono, 40);
        const cedula = texto(req.body?.cedula, 20);

        if (nombre.length < 3) throw errorHttp(400, 'El nombre debe tener al menos 3 caracteres.');
        if (email.length > 160 || !emailValido(email)) throw errorHttp(400, 'Correo inválido.');
        if (clave.length < 8) throw errorHttp(400, 'La clave debe tener al menos 8 caracteres.');
        if (clave.length > 200) throw errorHttp(400, 'La clave es demasiado larga.');
        if (telefono && !/^0\d{3}-?\d{7}$/.test(telefono)) {
            throw errorHttp(400, 'Teléfono inválido. Ejemplo: 0424-1234567.');
        }
        if (cedula && !/^\d{7,9}$/.test(cedula)) {
            throw errorHttp(400, 'Cédula inválida: 7 a 9 dígitos, sin puntos ni espacios.');
        }

        const claveHash = await hashearClave(clave);
        let fila;
        try {
            ({ rows: [fila] } = await consultar(
                `insert into usuarios
                    (nombre, email, telefono, cedula, rol, clave_hash, email_verificado)
                 values ($1, $2, $3, $4, 'cliente', $5, false)
                 returning id, nombre, email, telefono, cedula, rol,
                           email_verificado, creado`,
                [nombre, email, telefono, cedula, claveHash]
            ));
        } catch (error) {
            if (error.code === '23505') throw errorHttp(409, 'Ese correo ya está registrado.');
            throw error;
        }

        // No se abre sesión todavía: primero se confirma el correo.
        // Si el envío falla, la cuenta queda creada y se puede reenviar.
        let correoEnviado = false;
        let correoModo = estadoCorreo().modo;
        try {
            const token = await crearTokenCorreo(fila.id, 'verificar');
            await enviarVerificacion({
                usuario: fila,
                enlace: enlaceCorreo('verificar.html', 'verificar', token)
            });
            correoEnviado = true;
        } catch (error) {
            console.error('[correo] No se pudo enviar la confirmación:', error.message);
        }

        res.status(201).json({
            ok: true,
            requiereConfirmacion: true,
            correoEnviado,
            correoModo,
            email: fila.email,
            mensaje: 'Cuenta creada. Revisa tu correo y confirma la cuenta antes de entrar.'
        });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/login', limitar({ max: 15 }), async (req, res, next) => {
    try {
        const email = emailDe(req.body?.email);
        const clave = String(req.body?.clave || '');
        if (!email || !clave) throw errorHttp(400, 'Correo y clave son obligatorios.');
        if (email.length > 160 || clave.length > 200) {
            throw errorHttp(401, 'Correo o clave incorrectos.');
        }

        const { rows } = await consultar(
            `select id, nombre, email, telefono, cedula, rol, clave_hash,
                    email_verificado, creado
               from usuarios where lower(email) = $1`,
            [email]
        );
        const usuario = rows[0];
        // Mismo mensaje para correo inexistente y clave mala (no filtrar cuentas).
        // Se verifica igual contra un hash de relleno para no delatar por tiempo.
        const claveOk = await verificarClave(clave, usuario?.clave_hash || await HASH_RELLENO);
        if (!usuario || !claveOk) {
            throw errorHttp(401, 'Correo o clave incorrectos.');
        }
        // El bloqueo por correo sin confirmar va después de validar la clave:
        // así solo lo ve quien ya conoce la cuenta.
        if (usuario.email_verificado === false) {
            throw errorHttp(403, 'Tu correo aún no está confirmado. Revisa el enlace que te enviamos.', 'CORREO_SIN_VERIFICAR');
        }

        const { token } = await crearSesion(usuario.id);
        res.json({ token, usuario: perfilPublico(usuario) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/verificar', limitar({ max: 20 }), async (req, res, next) => {
    try {
        const token = texto(req.body?.token, 200);
        if (!token) throw errorHttp(400, 'Falta el token de confirmación.');

        const usuarioId = await conTokenCorreo(token, 'verificar', async (cliente, id) => {
            await cliente.query(
                'update usuarios set email_verificado = true where id = $1',
                [id]
            );
        });
        if (!usuarioId) {
            throw errorHttp(
                400,
                'El enlace no es válido, ya se usó o venció. Pide uno nuevo.',
                'TOKEN_INVALIDO'
            );
        }

        const { rows: [usuario] } = await consultar(
            `select id, nombre, email, telefono, cedula, rol, email_verificado, creado
               from usuarios where id = $1`,
            [usuarioId]
        );
        const { token: tokenSesion } = await crearSesion(usuario.id);
        res.json({ token: tokenSesion, usuario: perfilPublico(usuario) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/reenviar-verificacion', limitar({ max: 5, ventanaMs: 600_000 }), async (req, res, next) => {
    try {
        const email = emailDe(req.body?.email);
        if (!email || !emailValido(email)) {
            // Misma respuesta que un correo válido: no se enumeran cuentas.
            return res.json({ ok: true, mensaje: 'Si el correo está registrado, te enviamos un enlace.' });
        }

        const { rows } = await consultar(
            `select id, nombre, email, email_verificado
               from usuarios where lower(email) = $1`,
            [email]
        );
        const usuario = rows[0];
        if (usuario && usuario.email_verificado === false) {
            try {
                const token = await crearTokenCorreo(usuario.id, 'verificar');
                await enviarVerificacion({
                    usuario,
                    enlace: enlaceCorreo('verificar.html', 'verificar', token)
                });
            } catch (error) {
                console.error('[correo] No se pudo reenviar la confirmación:', error.message);
            }
        }
        res.json({ ok: true, mensaje: 'Si el correo está registrado, te enviamos un enlace.' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/recuperar', limitar({ max: 5, ventanaMs: 600_000 }), async (req, res, next) => {
    try {
        const email = emailDe(req.body?.email);
        if (!email || !emailValido(email)) {
            return res.json({ ok: true, mensaje: 'Si el correo está registrado, te enviamos un enlace.' });
        }

        const { rows } = await consultar(
            'select id, nombre, email from usuarios where lower(email) = $1',
            [email]
        );
        const usuario = rows[0];
        if (usuario) {
            try {
                const token = await crearTokenCorreo(usuario.id, 'recuperar');
                await enviarRecuperacion({
                    usuario,
                    enlace: enlaceCorreo('restablecer.html', 'recuperar', token)
                });
            } catch (error) {
                console.error('[correo] No se pudo enviar la recuperación:', error.message);
            }
        }
        res.json({ ok: true, mensaje: 'Si el correo está registrado, te enviamos un enlace.' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/restablecer', limitar({ max: 10 }), async (req, res, next) => {
    try {
        const token = texto(req.body?.token, 200);
        const clave = String(req.body?.clave || '');
        if (!token) throw errorHttp(400, 'Falta el token de recuperación.');
        if (clave.length < 8) throw errorHttp(400, 'La clave debe tener al menos 8 caracteres.');
        if (clave.length > 200) throw errorHttp(400, 'La clave es demasiado larga.');

        const claveHash = await hashearClave(clave);
        const usuarioId = await conTokenCorreo(token, 'recuperar', async (cliente, id) => {
            await cliente.query(
                'update usuarios set clave_hash = $1 where id = $2',
                [claveHash, id]
            );
            // Al cambiar la clave se cierran todas las sesiones abiertas.
            await cliente.query('delete from sesiones where usuario_id = $1', [id]);
        });
        if (!usuarioId) {
            throw errorHttp(
                400,
                'El enlace no es válido, ya se usó o venció. Pide uno nuevo.',
                'TOKEN_INVALIDO'
            );
        }
        res.json({ ok: true, mensaje: 'Clave actualizada. Ya puedes entrar.' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/google', limitar({ max: 10 }), async (req, res, next) => {
    try {
        const credential = texto(req.body?.credential, 5000);
        if (!credential) throw errorHttp(400, 'Falta el token de Google.');

        const datos = await validarIdToken(credential);
        const nombre = datos.nombre.length >= 3
            ? datos.nombre.slice(0, 120)
            : datos.email.split('@')[0].slice(0, 120);

        const usuario = await transaccion(async cliente => {
            const columnas = `id, nombre, email, telefono, cedula, rol,
                              email_verificado, google_sub, creado`;

            // 1) Cuenta ya vinculada con Google.
            let { rows } = await cliente.query(
                `select ${columnas} from usuarios where google_sub = $1`,
                [datos.sub]
            );
            if (rows[0]) return rows[0];

            // 2) Cuenta con el mismo correo: se vincula. Google ya confirmó
            //    que el correo es de esa persona, así que pasa a verificado.
            ({ rows } = await cliente.query(
                `select ${columnas} from usuarios where lower(email) = $1 for update`,
                [datos.email]
            ));
            if (rows[0]) {
                const { rows: [vinculado] } = await cliente.query(
                    `update usuarios
                        set google_sub = coalesce(google_sub, $2),
                            email_verificado = true,
                            nombre = case
                                when length(trim(nombre)) > 2 then nombre
                                else $3
                            end
                      where id = $1
                      returning ${columnas}`,
                    [rows[0].id, datos.sub, nombre]
                );
                return vinculado;
            }

            // 3) Cuenta nueva. La clave es aleatoria: se entra con Google o
            //    se define una con "olvidé mi contraseña".
            const claveHash = await hashearClave(randomBytes(24).toString('hex'));
            const { rows: [nuevo] } = await cliente.query(
                `insert into usuarios
                    (nombre, email, telefono, cedula, rol, clave_hash,
                     email_verificado, google_sub)
                 values ($1, $2, '', '', 'cliente', $3, true, $4)
                 returning ${columnas}`,
                [nombre, datos.email, claveHash, datos.sub]
            );
            return nuevo;
        });

        const { token } = await crearSesion(usuario.id);
        res.json({
            token,
            usuario: perfilPublico(usuario),
            perfilCompleto: Boolean(usuario.telefono && usuario.cedula)
        });
    } catch (error) {
        // Dos peticiones simultáneas con la misma cuenta chocan con el
        // índice único; se reintenta leyendo la cuenta ya creada.
        if (error.code === '23505') {
            return res.status(409).json({
                error: 'No se pudo completar el acceso con Google. Intenta de nuevo.',
                codigo: 'GOOGLE_CONFLICTO'
            });
        }
        next(error);
    }
});

app.post('/api/auth/salir', requireAuth, async (req, res, next) => {
    try {
        await consultar('delete from sesiones where token_hash = $1', [hashToken(req.token)]);
        res.json({ ok: true });
    } catch (error) {
        next(error);
    }
});

app.get('/api/yo', requireAuth, (req, res) => {
    res.json({ usuario: perfilPublico(req.usuario) });
});

app.patch('/api/yo/perfil', requireAuth, async (req, res, next) => {
    try {
        const nombre = texto(req.body?.nombre, 120) || req.usuario.nombre;
        const telefono = texto(req.body?.telefono, 40) || req.usuario.telefono;
        const cedula = texto(req.body?.cedula, 20) || req.usuario.cedula;

        if (nombre.length < 3) throw errorHttp(400, 'El nombre debe tener al menos 3 caracteres.');
        if (!telefono) throw errorHttp(400, 'Falta el teléfono de contacto.');
        if (!/^0\d{3}-?\d{7}$/.test(telefono)) {
            throw errorHttp(400, 'Teléfono inválido. Ejemplo: 0424-1234567.');
        }
        if (!cedula) throw errorHttp(400, 'Falta la cédula de identidad.');
        if (!/^\d{7,9}$/.test(cedula)) {
            throw errorHttp(400, 'Cédula inválida: 7 a 9 dígitos, sin puntos ni espacios.');
        }

        const { rows: [usuario] } = await consultar(
            `update usuarios set nombre = $1, telefono = $2, cedula = $3
              where id = $4
              returning id, nombre, email, telefono, cedula, rol,
                        email_verificado, creado`,
            [nombre, telefono, cedula, req.usuario.id]
        );
        res.json({ usuario: perfilPublico(usuario) });
    } catch (error) {
        next(error);
    }
});

// ---------------------------------------------------------------------
// Usuarios (solo admin)
// ---------------------------------------------------------------------
app.get('/api/usuarios', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const { rows } = await consultar(
            `select id, nombre, email, telefono, cedula, rol,
                    email_verificado, creado
               from usuarios order by id`
        );
        res.json({ usuarios: rows.map(perfilPublico) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/usuarios', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const nombre = texto(req.body?.nombre, 120);
        const email = emailDe(req.body?.email);
        const clave = String(req.body?.clave || '');
        const rol = texto(req.body?.rol, 20) || 'operador';
        const telefono = texto(req.body?.telefono, 40);
        const cedula = texto(req.body?.cedula, 20);

        if (nombre.length < 3) throw errorHttp(400, 'Nombre inválido.');
        if (email.length > 160 || !emailValido(email)) throw errorHttp(400, 'Correo inválido.');
        if (clave.length < 8) throw errorHttp(400, 'La clave debe tener al menos 8 caracteres.');
        if (clave.length > 200) throw errorHttp(400, 'La clave es demasiado larga.');
        if (!ROLES.includes(rol)) throw errorHttp(400, 'Rol inválido.');

        const claveHash = await hashearClave(clave);
        try {
            const { rows } = await consultar(
                `insert into usuarios
                    (nombre, email, telefono, cedula, rol, clave_hash, email_verificado)
                 values ($1, $2, $3, $4, $5, $6, true)
                 returning id, nombre, email, telefono, cedula, rol,
                           email_verificado, creado`,
                [nombre, email, telefono, cedula, rol, claveHash]
            );
            res.status(201).json({ usuario: perfilPublico(rows[0]) });
        } catch (error) {
            if (error.code === '23505') throw errorHttp(409, 'Ese correo ya está registrado.');
            throw error;
        }
    } catch (error) {
        next(error);
    }
});

app.patch('/api/usuarios/:id/rol', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const id = idValido(req.params.id, 'usuario');
        const rol = texto(req.body?.rol, 20);
        if (!ROLES.includes(rol)) throw errorHttp(400, 'Rol inválido.');

        const usuario = await transaccion(async cliente => {
            const { rows } = await cliente.query(
                'select id, rol from usuarios where id = $1 for update',
                [id]
            );
            const actual = rows[0];
            if (!actual) throw errorHttp(404, 'Usuario no encontrado.');

            if (actual.rol === 'admin' && rol !== 'admin') {
                // Bloquea a todos los admin: dos degradaciones simultáneas no
                // pueden dejar el sistema sin administrador.
                const { rows: admins } = await cliente.query(
                    "select id from usuarios where rol = 'admin' for update"
                );
                if (admins.length <= 1) {
                    throw errorHttp(400, 'Debe quedar al menos un administrador.');
                }
            }

            const { rows: [actualizado] } = await cliente.query(
                `update usuarios set rol = $1 where id = $2
                 returning id, nombre, email, telefono, cedula, rol,
                           email_verificado, creado`,
                [rol, id]
            );
            return actualizado;
        });

        res.json({ usuario: perfilPublico(usuario) });
    } catch (error) {
        next(error);
    }
});

// ---------------------------------------------------------------------
// Órdenes
// ---------------------------------------------------------------------
app.get('/api/ordenes', requireAuth, async (req, res, next) => {
    try {
        const condiciones = [];
        const params = [];

        if (!esTaller(req.usuario.rol)) {
            params.push(req.usuario.id);
            condiciones.push(`o.cliente_id = $${params.length}`);
        } else if (req.query.estado) {
            const estado = texto(req.query.estado, 40);
            if (!ESTADOS.includes(estado)) throw errorHttp(400, 'Estado inválido.');
            params.push(estado);
            condiciones.push(`o.estado = $${params.length}`);
        }

        const where = condiciones.length ? ` where ${condiciones.join(' and ')}` : '';
        const limiteRaw = Number(req.query.limite);
        const limite = Number.isInteger(limiteRaw) && limiteRaw > 0
            ? Math.min(limiteRaw, 500)
            : 200;

        const { rows } = await consultar(
            `${SELECT_ORDEN}${where} order by o.id desc limit ${limite}`,
            params
        );
        res.json({ ordenes: rows.map(fila => formatearOrden(fila)), limite });
    } catch (error) {
        next(error);
    }
});

app.get('/api/ordenes/:id', async (req, res, next) => {
    try {
        const usuario = await usuarioOpcional(req);
        const { fila, esTaller: taller, esInvitado } = await ordenVisible(
            usuario, idValido(req.params.id, 'pedido'), invitadoTokenDe(req)
        );
        res.json({ orden: formatearOrden(fila, { incluirToken: taller || esInvitado }) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/ordenes', limitar({ max: 10, mensaje: 'Demasiados pedidos seguidos. Espera un minuto.' }), async (req, res, next) => {
    try {
        const usuario = await usuarioOpcional(req);
        // El invitado puede reutilizar su token para agrupar varios pedidos
        // y vincularlos todos al registrarse.
        const tokenInvitado = usuario ? null : texto(req.body?.invitadoToken, 80);
        const tipoSolicitado = texto(req.body?.tipo, 40);
        const productoId = req.body?.productoId == null ? null : Number(req.body.productoId);
        const cantidad = req.body?.cantidad == null ? 1 : Number(req.body.cantidad);
        const ancho = req.body?.ancho == null ? undefined : Number(req.body.ancho);
        const alto = req.body?.alto == null ? undefined : Number(req.body.alto);
        const detalle = texto(req.body?.detalle, 600);
        const urlModelo = texto(req.body?.urlModelo, 1000) || null;
        const nombreReceptor = texto(req.body?.nombreReceptor, 120) || '';
        const direccionEntrega = texto(req.body?.direccionEntrega, 280) || '';
        const estado = texto(req.body?.estado, 40) || 'Pendiente de Pago';

        if (usuario && !['cliente', 'admin'].includes(usuario.rol)) {
            throw errorHttp(403, 'Solo el cliente o el administrador crean pedidos.');
        }
        // El cliente solo puede crear la orden en estos dos estados. Los demás
        // los pone el taller con PATCH /estado.
        if (!['Borrador', 'Pendiente de Pago'].includes(estado)) {
            throw errorHttp(400, 'Estado inicial inválido.');
        }
        if (estado === 'Borrador' && !usuario) {
            throw errorHttp(401, 'Para guardar un borrador necesitas iniciar sesión.');
        }
        // Al confirmar el pedido el cliente deja a quién y dónde se entrega.
        // El borrador no los exige porque todavía no se despacha.
        if (estado !== 'Borrador' && !nombreReceptor) {
            throw errorHttp(400, 'Falta el nombre de quien recibe el pedido.');
        }
        if (estado !== 'Borrador' && !direccionEntrega) {
            throw errorHttp(400, 'Falta la dirección de entrega.');
        }
        if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000) {
            throw errorHttp(400, 'La cantidad debe ser un entero entre 1 y 1000.');
        }
        if (urlModelo && !/^https?:\/\/[^\s]+$/i.test(urlModelo)) {
            throw errorHttp(400, 'La URL del modelo debe empezar por http:// o https://.');
        }
        if (!detalle) throw errorHttp(400, 'Falta la descripción del pedido.');

        let tipo = tipoSolicitado;
        let precio;
        let extrasElegidos = [];

        if (productoId != null) {
            if (!Number.isInteger(productoId) || productoId <= 0) {
                throw errorHttp(400, 'Producto del catálogo inválido.');
            }
            const producto = await productoActivo(productoId);
            const disponibles = Array.isArray(producto.extras) ? producto.extras : [];
            const pedidos = Array.isArray(req.body?.extras)
                ? req.body.extras.map(extra => texto(extra, 60)).filter(Boolean).slice(0, 10)
                : [];

            // Nunca se confía en el precio del navegador: se toma de la base.
            const extras = disponibles.filter(extra =>
                pedidos.some(nombre => nombre.toLowerCase() === String(extra?.nombre).toLowerCase())
            );
            const sumaExtras = extras.reduce((total, extra) => total + (Number(extra.precio) || 0), 0);
            const unitario = redondear(Number(producto.precio_usd) + sumaExtras);
            const total = redondear(unitario * cantidad);
            if (total <= 0 || total > 100000) {
                throw errorHttp(400, 'El total del producto está fuera de rango.');
            }
            tipo = producto.tipo;
            extrasElegidos = extras.map(extra => extra.nombre);
            precio = {
                total,
                unitario,
                cantidad,
                nota: `Precio fijo del catálogo: $${Number(producto.precio_usd).toFixed(2)}.`,
                extras: extrasElegidos
            };
        } else {
            precio = calcularPrecio({ tipo, cantidad, ancho, alto });
        }

        const invitadoToken = usuario ? null : (tokenInvitado || randomBytes(16).toString('hex'));

        const orden = await transaccion(async cliente => {
            const { rows: [fila] } = await cliente.query(
                `insert into ordenes
                    (cliente_id, invitado_token, cliente_nombre, nombre_receptor, direccion_entrega,
                     tipo, detalle, ancho_cm, alto_cm, cantidad, url_modelo, total_usd, estado)
                 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                 returning id`,
                [
                    usuario ? usuario.id : null,
                    invitadoToken,
                    usuario ? usuario.nombre : 'Invitado',
                    nombreReceptor,
                    direccionEntrega,
                    tipo,
                    detalle,
                    Number.isFinite(ancho) ? ancho : null,
                    Number.isFinite(alto) ? alto : null,
                    precio.cantidad,
                    urlModelo,
                    precio.total,
                    estado
                ]
            );

            await cliente.query(
                `insert into historial_estados (orden_id, estado, por)
                 values ($1, $2, $3)`,
                [fila.id, estado, usuario ? usuario.nombre : 'Invitado']
            );

            const { rows: [completa] } = await cliente.query(
                `${SELECT_ORDEN} where o.id = $1`, [fila.id]
            );
            return completa;
        });

        res.status(201).json({
            orden: formatearOrden(orden, { incluirToken: !usuario }),
            precio: { ...precio, pago: dividirPago(precio.total) }
        });
    } catch (error) {
        next(error);
    }
});

app.patch('/api/ordenes/:id/estado', requireAuth, async (req, res, next) => {
    try {
        const id = idValido(req.params.id, 'pedido');
        const nuevoEstado = texto(req.body?.estado, 40);
        if (!ESTADOS.includes(nuevoEstado)) throw errorHttp(400, 'Estado inválido.');

        const permitidos = PERMISOS_ESTADO[req.usuario.rol] || [];
        if (!permitidos.includes(nuevoEstado)) {
            throw errorHttp(403, `El rol ${req.usuario.rol} no puede poner "${nuevoEstado}".`);
        }

        const orden = await transaccion(async cliente => {
            const { rows } = await cliente.query(
                'select id, estado, cliente_id from ordenes where id = $1 for update',
                [id]
            );
            const actual = rows[0];
            if (!actual) throw errorHttp(404, 'Pedido no encontrado.');

            if (actual.estado === nuevoEstado) {
                throw errorHttp(400, `El pedido ya está en "${nuevoEstado}".`);
            }

            if (req.usuario.rol !== 'admin') {
                const indiceActual = ESTADOS.indexOf(actual.estado);
                const indiceNuevo = ESTADOS.indexOf(nuevoEstado);
                if (indiceNuevo < indiceActual) {
                    throw errorHttp(409, 'No se puede devolver el pedido a un estado anterior.');
                }
                const anteriores = ANTERIORES_POR_ESTADO[nuevoEstado];
                if (anteriores && !anteriores.includes(actual.estado)) {
                    throw errorHttp(
                        409,
                        `Para pasar a "${nuevoEstado}" el pedido debe estar en "${anteriores.join('" o "')}".`
                    );
                }
            }

            await cliente.query(
                'update ordenes set estado = $1, actualizado = now() where id = $2',
                [nuevoEstado, actual.id]
            );
            await cliente.query(
                'insert into historial_estados (orden_id, estado, por) values ($1, $2, $3)',
                [actual.id, nuevoEstado, req.usuario.nombre]
            );

            const { rows: [completa] } = await cliente.query(
                `${SELECT_ORDEN} where o.id = $1`, [actual.id]
            );
            return completa;
        });

        res.json({ orden: formatearOrden(orden) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/ordenes/vincular', requireAuth, async (req, res, next) => {
    try {
        if (req.usuario.rol !== 'cliente') {
            throw errorHttp(403, 'Solo un cliente vincula pedidos de invitado.');
        }
        const token = texto(req.body?.invitadoToken, 80);
        if (!token) throw errorHttp(400, 'Falta el token de invitado.');

        const { rowCount } = await consultar(
            `update ordenes
                set cliente_id = $1, cliente_nombre = $2, invitado_token = null,
                    actualizado = now()
              where invitado_token = $3 and cliente_id is null`,
            [req.usuario.id, req.usuario.nombre, token]
        );
        res.json({ vinculadas: rowCount });
    } catch (error) {
        next(error);
    }
});

// ---------------------------------------------------------------------
// Chat por pedido
// ---------------------------------------------------------------------
app.get('/api/ordenes/:id/mensajes', async (req, res, next) => {
    try {
        const usuario = await usuarioOpcional(req);
        const { fila } = await ordenVisible(
            usuario, idValido(req.params.id, 'pedido'), invitadoTokenDe(req)
        );
        res.json({ mensajes: fila.mensajes });
    } catch (error) {
        next(error);
    }
});

app.post('/api/ordenes/:id/mensajes',
    limitar({ max: 20, mensaje: 'Demasiados mensajes seguidos. Espera un minuto.' }),
    async (req, res, next) => {
    try {
        const usuario = await usuarioOpcional(req);
        const { fila, esTaller: taller, esInvitado } = await ordenVisible(
            usuario,
            idValido(req.params.id, 'pedido'),
            texto(req.body?.invitadoToken, 80) || invitadoTokenDe(req)
        );

        const contenido = texto(req.body?.texto, 2000);
        if (!contenido) throw errorHttp(400, 'El mensaje está vacío.');

        const autor = usuario
            ? usuario.nombre
            : (fila.cliente_nombre === 'Invitado' ? 'Invitado' : fila.cliente_nombre);
        const rol = usuario ? usuario.rol : 'cliente';

        if (!usuario && !esInvitado) {
            throw errorHttp(403, 'Solo quien hizo el pedido puede escribir en este chat.');
        }
        if (usuario && !taller && fila.cliente_id !== usuario.id) {
            throw errorHttp(403, 'No puedes escribir en este pedido.');
        }

        const { rows: [mensaje] } = await consultar(
            `insert into mensajes (orden_id, autor, rol, texto)
             values ($1, $2, $3, $4)
             returning id, autor, rol, texto, fecha`,
            [fila.id, autor, rol, contenido]
        );

        res.status(201).json({ mensaje });
    } catch (error) {
        next(error);
    }
});

// ---------------------------------------------------------------------
// Resumen para el panel
// ---------------------------------------------------------------------
app.get('/api/resumen', requireAuth, async (req, res, next) => {
    try {
        if (!esTaller(req.usuario.rol)) {
            throw errorHttp(403, 'El resumen es solo para el taller.');
        }
        const { rows } = await consultar(
            'select estado, count(*)::int as total from ordenes group by estado'
        );
        const porEstado = Object.fromEntries(ESTADOS.map(estado => [estado, 0]));
        rows.forEach(fila => { porEstado[fila.estado] = fila.total; });
        res.json({ porEstado, total: rows.reduce((suma, fila) => suma + fila.total, 0) });
    } catch (error) {
        next(error);
    }
});

// ---------------------------------------------------------------------
// Sesión opcional (para endpoints que sirven a invitados y a usuarios)
// ---------------------------------------------------------------------
async function usuarioOpcional(req) {
    const cabecera = req.get('authorization') || '';
    if (!cabecera) return null;
    if (!cabecera.startsWith('Bearer ')) {
        throw errorHttp(401, 'Cabecera de autorización inválida.');
    }
    const token = cabecera.slice(7).trim();
    if (!token) throw errorHttp(401, 'Falta el token de sesión.');

    const { rows } = await consultar(
        `select u.id, u.nombre, u.email, u.telefono, u.cedula, u.rol, u.creado
           from sesiones s join usuarios u on u.id = s.usuario_id
          where s.token_hash = $1 and s.expira > now()`,
        [hashToken(token)]
    );
    // Si mandaron token y no sirve, se avisa: no se degrada a invitado en silencio.
    if (!rows.length) throw errorHttp(401, 'Sesión vencida o inválida. Vuelve a entrar.');
    return rows[0];
}

// ---------------------------------------------------------------------
// Frontend estático y manejo de errores
// ---------------------------------------------------------------------
// Solo se publica el frontend: nada de código del servidor ni de la base.
const PRIVADO = /^\/(server|db|docs|node_modules|\.git)(\/|$)/;
app.use((req, res, next) => {
    let ruta = req.path;
    try {
        // Evita el bypass con %73erver o %2e%67it.
        ruta = decodeURIComponent(req.path);
    } catch {
        return res.status(400).send('Ruta inválida.');
    }
    if (PRIVADO.test(ruta.toLowerCase())) return res.status(404).send('No encontrado.');
    next();
});

app.use(express.static(RAIZ, {
    dotfiles: 'ignore',
    extensions: ['html'],
    setHeaders: (res, ruta) => {
        if (ruta.endsWith('.js') || ruta.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        }
    }
}));

app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
});

app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'JSON inválido en el cuerpo de la petición.' });
    }
    if (error.type === 'entity.too.large') {
        return res.status(413).json({ error: 'El cuerpo de la petición es demasiado grande.' });
    }
    const status = error.status || 500;
    // Los errores de IA llevan un mensaje pensado para mostrarse al cliente
    // ("falta configurar la clave", "la IA está ocupada"...). No son trazas.
    if (error.codigo) {
        return res.status(status).json({ error: error.message, codigo: error.codigo });
    }
    if (status >= 500) console.error('[api]', error);
    res.status(status).json({ error: status >= 500 ? 'Error interno del servidor.' : error.message });
});

const servidor = (async () => {
    const escuchar = () => new Promise(resolve => {
        const s = app.listen(PUERTO, () => {
            console.log(`[api] KawaProyects3D escuchando en http://127.0.0.1:${PUERTO}`);
            resolve(s);
        });
    });

    if (process.env.AUTO_MIGRAR !== '0') {
        try {
            const { readFileSync } = await import('node:fs');
            const sql = readFileSync(path.join(RAIZ, 'db/schema.sql'), 'utf8');
            await consultar(sql);
            console.log('[api] esquema verificado (db/schema.sql).');
        } catch (error) {
            console.error('[api] No se pudo aplicar el esquema:', error.message);
            console.error('[api] Revisa DATABASE_URL o corre: npm run db:schema');
        }
    }

    // Si el catálogo está vacío, se siembran los productos de pedido rápido.
    // Nunca se duplican: solo inserta cuando la tabla no tiene filas.
    try {
        const { rows: [{ total }] } = await consultar('select count(*)::int as total from catalogo');
        if (total === 0) {
            for (const producto of PRODUCTOS_CATALOGO) {
                await consultar(
                    `insert into catalogo
                        (nombre, tipo, tamano, descripcion, precio_usd, imagen, extras)
                     values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
                    [
                        producto.nombre, producto.tipo, producto.tamano,
                        producto.descripcion, producto.precio, producto.imagen,
                        JSON.stringify(producto.extras || [])
                    ]
                );
            }
            console.log(`[api] catálogo sembrado con ${PRODUCTOS_CATALOGO.length} productos.`);
        }
    } catch (error) {
        console.error('[api] No se pudo sembrar el catálogo:', error.message);
    }

    // Limpieza de sesiones y tokens vencidos al arrancar.
    await consultar('delete from sesiones where expira <= now()').catch(() => {});
    await consultar('delete from tokens_correo where usado or expira <= now()').catch(() => {});

    const correo = estadoCorreo();
    if (correo.modo === 'consola') {
        console.log('[api] correo en modo consola: los enlaces se imprimen en este log.');
    } else {
        console.log(`[api] correo configurado por ${correo.modo} (${correo.remitente}).`);
    }
    console.log(`[api] acceso con Google: ${googleHabilitado() ? 'habilitado' : 'sin configurar'}.`);

    return escuchar();
})();

for (const senal of ['SIGTERM', 'SIGINT']) {
    process.on(senal, async () => {
        console.log(`[api] Cerrando por ${senal}...`);
        const s = await servidor.catch(() => null);
        if (s) s.close();
        await cerrarPool().catch(() => {});
        process.exit(0);
    });
}

export default app;
