// ============================================================
// SEMILLA — usuarios y pedidos de demostración
// ============================================================
//   node --env-file-if-exists=.env db/seed.js
//
// Es idempotente: si el correo ya existe, no lo duplica. Si ya hay
// pedidos, tampoco vuelve a crearlos.
// ============================================================

import { consultar, transaccion, cerrarPool } from '../server/db.js';
import { hashearClave } from '../server/auth.js';
import { randomBytes } from 'node:crypto';
import { PRODUCTOS_CATALOGO } from '../catalogo-semilla.js';

const CUENTAS = [
    { nombre: 'Administrador Kawa', email: 'admin@kawa.local', telefono: '0424-0000001', cedula: '31012830', rol: 'admin', clave: 'admin123' },
    { nombre: 'Luis Operador', email: 'operador@kawa.local', telefono: '0424-0000002', cedula: '31438161', rol: 'operador', clave: 'operador123' },
    { nombre: 'Carla Despacho', email: 'despachador@kawa.local', telefono: '0424-0000003', cedula: '30099859', rol: 'despachador', clave: 'despacho123' },
    { nombre: 'María Cliente', email: 'cliente@kawa.local', telefono: '0424-0000004', cedula: '12345678', rol: 'cliente', clave: 'cliente123' }
];

async function sembrarUsuarios() {
    const ids = {};
    for (const cuenta of CUENTAS) {
        const { rows } = await consultar(
            `insert into usuarios (nombre, email, telefono, cedula, rol, clave_hash, email_verificado)
             values ($1, $2, $3, $4, $5, $6, true)
             on conflict (lower(email)) do update set nombre = excluded.nombre,
                                                     email_verificado = true
             returning id`,
            [
                cuenta.nombre, cuenta.email, cuenta.telefono, cuenta.cedula,
                cuenta.rol, await hashearClave(cuenta.clave)
            ]
        ).catch(async error => {
            // `on conflict (lower(email))` necesita el nombre del índice en PG.
            if (error.code !== '42P10') throw error;
            const { rows: [existente] } = await consultar(
                'select id from usuarios where lower(email) = $1', [cuenta.email]
            );
            if (existente) return { rows: [existente] };
            const claveHash = await hashearClave(cuenta.clave);
            return consultar(
                `insert into usuarios (nombre, email, telefono, cedula, rol, clave_hash, email_verificado)
                 values ($1, $2, $3, $4, $5, $6, true) returning id`,
                [cuenta.nombre, cuenta.email, cuenta.telefono, cuenta.cedula, cuenta.rol, claveHash]
            );
        });
        ids[cuenta.rol] = rows[0].id;
        console.log(`[seed] usuario ${cuenta.rol}: ${cuenta.email} (id ${rows[0].id})`);
    }
    return ids;
}

async function sembrarOrdenes(ids) {
    const { rows: [{ total }] } = await consultar('select count(*)::int as total from ordenes');
    if (total > 0) {
        console.log(`[seed] ya hay ${total} pedidos; no se crean ejemplos.`);
        return;
    }

    const pedidos = [
        {
            clienteId: ids.cliente,
            nombre: 'María Cliente',
            tipo: 'llavero',
            detalle: 'Cant: 12 | Medidas: -x- cm | Llaveros con el logo del colegio',
            cantidad: 12,
            ancho: null,
            alto: null,
            total: 26.40,
            estado: 'Imprimiendo',
            historial: [['Pendiente de Pago', 'María Cliente'], ['En Cola', 'Administrador Kawa'], ['Imprimiendo', 'Luis Operador']],
            mensajes: [
                ['María Cliente', 'cliente', '¿Cuánto tarda el pedido?'],
                ['Administrador Kawa', 'admin', 'Listo en 2 días hábiles, te aviso cuando salga.']
            ]
        },
        {
            clienteId: ids.cliente,
            nombre: 'María Cliente',
            tipo: 'reconocimiento_3d',
            detalle: 'Cant: 1 | Medidas: -x- cm | Trofeo 20 cm',
            cantidad: 1,
            ancho: null,
            alto: null,
            total: 25.00,
            estado: 'Listo para Entrega',
            historial: [['Listo para Entrega', 'Luis Operador']],
            mensajes: []
        },
        {
            clienteId: null,
            nombre: 'Invitado',
            tipo: 'letrero_neon',
            detalle: 'Cant: 1 | Medidas: 50x25cm | Letrero "Belleza Eterna"',
            cantidad: 1,
            ancho: 50,
            alto: 25,
            total: 56.25,
            estado: 'Pendiente de Pago',
            invitadoToken: randomBytes(16).toString('hex'),
            historial: [['Pendiente de Pago', 'Invitado']],
            mensajes: []
        }
    ];

    for (const pedido of pedidos) {
        await transaccion(async cliente => {
            const { rows: [orden] } = await cliente.query(
                `insert into ordenes
                    (cliente_id, invitado_token, cliente_nombre, tipo, detalle,
                     ancho_cm, alto_cm, cantidad, total_usd, estado)
                 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                 returning id`,
                [
                    pedido.clienteId, pedido.invitadoToken || null, pedido.nombre,
                    pedido.tipo, pedido.detalle, pedido.ancho, pedido.alto,
                    pedido.cantidad, pedido.total, pedido.estado
                ]
            );

            for (const [estado, por] of pedido.historial) {
                await cliente.query(
                    'insert into historial_estados (orden_id, estado, por) values ($1, $2, $3)',
                    [orden.id, estado, por]
                );
            }
            for (const [autor, rol, texto] of pedido.mensajes) {
                await cliente.query(
                    'insert into mensajes (orden_id, autor, rol, texto) values ($1, $2, $3, $4)',
                    [orden.id, autor, rol, texto]
                );
            }
            console.log(`[seed] pedido ${orden.id} (${pedido.tipo}, ${pedido.estado})`);
        });
    }
}

async function sembrarCatalogo() {
    const { rows: [{ total }] } = await consultar('select count(*)::int as total from catalogo');
    if (total > 0) {
        console.log(`[seed] ya hay ${total} productos en el catálogo; no se duplican.`);
        return;
    }

    for (const producto of PRODUCTOS_CATALOGO) {
        await consultar(
            `insert into catalogo
                (nombre, tipo, tamano, descripcion, precio_usd, imagen, extras)
             values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
            [
                producto.nombre,
                producto.tipo,
                producto.tamano,
                producto.descripcion,
                producto.precio,
                producto.imagen,
                JSON.stringify(producto.extras || [])
            ]
        );
        console.log(`[seed] producto: ${producto.nombre}`);
    }
}

try {
    const ids = await sembrarUsuarios();
    await sembrarOrdenes(ids);
    await sembrarCatalogo();
    console.log('[seed] listo.');
} catch (error) {
    console.error('[seed] error:', error.message);
    process.exitCode = 1;
} finally {
    await cerrarPool();
}
