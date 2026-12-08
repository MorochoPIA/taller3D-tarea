// =====================================================================
// KawaProyects3D — Panel del cliente
// =====================================================================
// Muestra los pedidos del cliente con su estado, historial y chat. Todo el
// texto que viene del servidor se pinta con textContent: nunca innerHTML.
// =====================================================================

import { sesionActual, perfilDe, salir } from './sesion-fachada.js';
import { listarOrdenes, agregarMensaje, sincronizar } from './datos-fachada.js';

const WHATSAPP_TALLER = '584245040671';

const PASOS = [
    { estado: 'Pendiente de Pago', etiqueta: 'Pendiente' },
    { estado: 'En Cola', etiqueta: 'En cola' },
    { estado: 'Imprimiendo', etiqueta: 'Imprimiendo' },
    { estado: 'Control de Calidad', etiqueta: 'Control' },
    { estado: 'Listo para Entrega', etiqueta: 'Listo' },
    { estado: 'Enviado', etiqueta: 'Enviado' },
    { estado: 'Entregado', etiqueta: 'Entregado' }
];

const GRUPOS = {
    proceso: ['Pendiente de Pago', 'En Cola', 'Imprimiendo', 'Control de Calidad'],
    listos: ['Listo para Entrega', 'Enviado'],
    entregados: ['Entregado']
};

const TIPOS = {
    letrero_neon: 'Letrero Neón Flex LED',
    letrero_pvc: 'Letrero PVC con luz indirecta',
    letrero_3d: 'Letras 3D en relieve',
    llavero: 'Llavero personalizado',
    reconocimiento_3d: 'Reconocimiento 3D',
    reconocimiento_2d: 'Reconocimiento plano 2D',
    figura: 'Figura técnica 3D'
};

const btnSalir = document.getElementById('btn-salir');
const btnRefrescar = document.getElementById('btn-refrescar');
const btnWhatsapp = document.getElementById('btn-whatsapp');
const lista = document.getElementById('lista-pedidos');
const stats = document.getElementById('stats');
const filtros = document.getElementById('filtros');
const toast = document.getElementById('toast');

let usuario = null;
let ordenes = [];
let filtro = 'todos';
let chatAbierto = null;
let pedidosAbiertos = new Set();
let historialAbierto = new Set();
let mensajesPendientes = new Map();
let cargando = false;
let ultimaCarga = 0;
let enfocarChat = false;

// ------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------
function crear(tag, { clase, texto, attrs } = {}) {
    const nodo = document.createElement(tag);
    if (clase) nodo.className = clase;
    if (texto != null) nodo.textContent = texto;
    if (attrs) {
        for (const [clave, valor] of Object.entries(attrs)) {
            if (valor === true) nodo.setAttribute(clave, '');
            else if (valor !== false && valor != null) nodo.setAttribute(clave, String(valor));
        }
    }
    return nodo;
}

function fechaLarga(iso) {
    if (!iso) return '';
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleString('es-VE', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
}

function fechaCorta(iso) {
    if (!iso) return '';
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleDateString('es-VE', { day: '2-digit', month: 'short' });
}

function dinero(valor) {
    return `$${(Number(valor) || 0).toFixed(2)}`;
}

function tipoBonito(tipo) {
    if (TIPOS[tipo]) return TIPOS[tipo];
    const limpio = String(tipo || 'pedido').replaceAll('_', ' ').trim();
    return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function grupoDe(estado) {
    if (GRUPOS.entregados.includes(estado)) return 'entregado';
    if (GRUPOS.listos.includes(estado)) return 'listo';
    if (estado === 'Pendiente de Pago') return 'pendiente';
    return 'proceso';
}

function indiceEstado(estado) {
    return PASOS.findIndex(paso => paso.estado === estado);
}

function mostrarToast(mensaje, tipo = 'ok') {
    toast.textContent = mensaje;
    toast.className = tipo === 'error' ? 'toast error' : 'toast';
    toast.hidden = false;
    clearTimeout(mostrarToast.temporizador);
    mostrarToast.temporizador = setTimeout(() => { toast.hidden = true; }, 4200);
}

// ------------------------------------------------------------
// Carga de datos
// ------------------------------------------------------------
async function cargar({ silencioso = false } = {}) {
    if (cargando || !usuario) return;
    cargando = true;
    if (!silencioso) {
        btnRefrescar.disabled = true;
        btnRefrescar.textContent = 'Actualizando…';
    }

    try {
        sincronizar();
        // Los pedidos en Borrador son de una función retirada (ADR-022):
        // si quedaron en la base, no se le muestran al cliente.
        ordenes = (await listarOrdenes({ clienteId: usuario.id_cliente }))
            .filter(orden => orden.estado !== 'Borrador');
        ultimaCarga = Date.now();
        render();
    } catch (error) {
        if (error?.status === 401) {
            window.location.replace('login.html?next=cliente.html');
            return;
        }
        if (!silencioso) {
            mostrarToast(error.message || 'No se pudieron cargar los pedidos.', 'error');
        }
    } finally {
        cargando = false;
        btnRefrescar.disabled = false;
        btnRefrescar.textContent = 'Actualizar';
    }
}

// ------------------------------------------------------------
// Resumen
// ------------------------------------------------------------
function renderStats() {
    const total = ordenes.length;
    const enProceso = ordenes.filter(o => GRUPOS.proceso.includes(o.estado)).length;
    const listos = ordenes.filter(o => GRUPOS.listos.includes(o.estado)).length;
    const entregados = ordenes.filter(o => GRUPOS.entregados.includes(o.estado)).length;
    const invertido = ordenes.reduce((suma, o) => suma + (Number(o.total) || 0), 0);

    const datos = [
        { etiqueta: 'Pedidos', valor: total, pie: total ? `${dinero(invertido)} en total` : 'Aún sin pedidos' },
        { etiqueta: 'En proceso', valor: enProceso, pie: enProceso ? 'El taller está trabajando' : 'Nada en cola' },
        { etiqueta: 'Listos o enviados', valor: listos, pie: listos ? 'Coordina la entrega' : 'Sin novedades' },
        { etiqueta: 'Entregados', valor: entregados, pie: entregados ? 'Gracias por confiar' : 'Todavía ninguno' }
    ];

    stats.replaceChildren(...datos.map(dato => {
        const tarjeta = crear('article', { clase: 'stat' });
        tarjeta.append(
            crear('span', { clase: 'stat-label', texto: dato.etiqueta }),
            crear('span', { clase: 'stat-valor', texto: String(dato.valor) }),
            crear('span', { clase: 'stat-pie', texto: dato.pie })
        );
        return tarjeta;
    }));
    stats.hidden = false;
}

// ------------------------------------------------------------
// Pedidos
// ------------------------------------------------------------
function lineadetiempo(orden) {
    const actual = indiceEstado(orden.estado);
    const lista = crear('ol', { clase: 'pasos' });

    PASOS.forEach((paso, indice) => {
        const hecho = actual >= 0 && indice <= actual;
        const esActual = indice === actual;
        const item = crear('li', { clase: hecho ? (esActual ? 'hecho actual' : 'hecho') : '' });
        item.append(crear('span', { clase: 'punto', attrs: { 'aria-hidden': 'true' } }));

        const rotulo = crear('span', { clase: 'paso-label', texto: paso.etiqueta });
        const movimiento = Array.isArray(orden.historial)
            ? orden.historial.find(h => h.estado === paso.estado)
            : null;
        if (movimiento?.fecha) {
            rotulo.append(crear('span', { clase: 'paso-fecha', texto: fechaCorta(movimiento.fecha) }));
        }
        item.append(rotulo);
        lista.append(item);
    });

    return lista;
}

function bloqueHistorial(orden) {
    const caja = crear('div', { clase: 'desplegable', attrs: { id: `historial-${orden.id}` } });
    caja.append(crear('h4', { texto: 'Historial del pedido' }));

    const movimientos = Array.isArray(orden.historial) ? [...orden.historial] : [];
    if (!movimientos.length) {
        caja.append(crear('p', { clase: 'chat-vacio', texto: 'El pedido todavía no tiene movimientos.' }));
        return caja;
    }

    const listaHistorial = crear('ul', { clase: 'historial-lista' });
    movimientos.forEach(movimiento => {
        const item = crear('li');
        item.append(
            crear('strong', { texto: movimiento.estado || 'Sin estado' }),
            crear('small', {
                texto: `${fechaLarga(movimiento.fecha)}${movimiento.por ? ` · ${movimiento.por}` : ''}`
            })
        );
        listaHistorial.append(item);
    });
    caja.append(listaHistorial);
    return caja;
}

function bloqueChat(orden) {
    const caja = crear('div', { clase: 'desplegable', attrs: { id: `chat-${orden.id}` } });
    caja.append(crear('h4', { texto: 'Mensajes con el taller' }));

    const mensajes = Array.isArray(orden.mensajes) ? orden.mensajes : [];
    const contenedorMensajes = crear('div', { clase: 'chat-mensajes' });

    if (!mensajes.length) {
        contenedorMensajes.append(crear('p', {
            clase: 'chat-vacio',
            texto: 'Todavía no hay mensajes. Escribe abajo para coordinar tu pedido con el operador.'
        }));
    } else {
        mensajes.forEach(mensaje => {
            const propio = mensaje.rol === 'cliente';
            const burbuja = crear('div', { clase: propio ? 'chat-mensaje propio' : 'chat-mensaje' });
            burbuja.append(
                crear('span', { clase: 'chat-autor', texto: propio ? 'Tú' : (mensaje.autor || 'Taller') }),
                crear('p', { texto: mensaje.texto }),
                crear('span', { clase: 'chat-fecha', texto: fechaLarga(mensaje.fecha) })
            );
            contenedorMensajes.append(burbuja);
        });
    }
    caja.append(contenedorMensajes);

    const formulario = crear('form', { clase: 'chat-envio' });
    const entrada = crear('input', {
        attrs: {
            type: 'text',
            id: `mensaje-${orden.id}`,
            name: 'mensaje',
            maxlength: '600',
            placeholder: 'Escribe un mensaje para el taller…',
            autocomplete: 'off',
            'aria-label': 'Mensaje para el taller'
        }
    });
    entrada.value = mensajesPendientes.get(orden.id) || '';
    entrada.addEventListener('input', () => {
        mensajesPendientes.set(orden.id, entrada.value);
    });

    const enviar = crear('button', { clase: 'btn primary', texto: 'Enviar', attrs: { type: 'submit' } });

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const texto = entrada.value.trim();
        if (!texto) return;
        enviar.disabled = true;
        enviar.textContent = 'Enviando…';
        try {
            await agregarMensaje(orden.id, usuario, texto);
            mensajesPendientes.delete(orden.id);
            await cargar({ silencioso: true });
            mostrarToast('Mensaje enviado al taller.');
            enfocarChat = orden.id;
        } catch (error) {
            enviar.disabled = false;
            enviar.textContent = 'Enviar';
            mostrarToast(error.message || 'No se pudo enviar el mensaje.', 'error');
        }
    });

    formulario.append(entrada, enviar);
    caja.append(formulario);
    return caja;
}

function tarjetaPedido(orden) {
    const grupo = grupoDe(orden.estado);
    const total = Number(orden.total) || 0;
    const anticipo = total * 0.5;
    const saldo = total - anticipo;
    const expandido = pedidosAbiertos.has(orden.id);

    const tarjeta = crear('article', {
        clase: expandido ? 'pedido abierto' : 'pedido',
        attrs: { 'data-id': orden.id }
    });

    // Resumen compacto: se toca la tarjeta para ver el resto.
    const resumen = crear('button', {
        clase: 'pedido-resumen',
        attrs: {
            type: 'button',
            'aria-expanded': expandido ? 'true' : 'false',
            'aria-controls': `detalle-${orden.id}`
        }
    });

    const cabecera = crear('span', { clase: 'pedido-top' });
    const identificacion = crear('span', { clase: 'pedido-id' });
    identificacion.append(
        crear('strong', { texto: `Pedido #${orden.id}` }),
        crear('small', { texto: `Creado el ${fechaLarga(orden.creado)}` })
    );
    const badge = crear('span', { clase: `badge ${grupo}`, texto: orden.estado || 'Sin estado' });
    cabecera.append(identificacion, badge);
    resumen.append(cabecera);

    resumen.append(crear('span', { clase: 'pedido-tipo', texto: tipoBonito(orden.tipo) }));

    const linea = crear('span', { clase: 'pedido-linea' });
    const monto = crear('span', { clase: 'pedido-monto' });
    monto.append('Total ', crear('b', { texto: `${dinero(total)} USD` }));
    const pista = crear('span', { clase: 'pedido-pista' });
    const pistaTexto = crear('span', { texto: expandido ? 'Ocultar detalle' : 'Ver detalle' });
    pista.append(pistaTexto, crear('span', { clase: 'chevron', texto: '▾', attrs: { 'aria-hidden': 'true' } }));
    linea.append(monto, pista);
    resumen.append(linea);

    tarjeta.append(resumen);

    const cuerpo = crear('div', {
        clase: 'pedido-cuerpo',
        attrs: { id: `detalle-${orden.id}` }
    });
    cuerpo.hidden = !expandido;

    resumen.addEventListener('click', () => {
        const estabaAbierto = pedidosAbiertos.has(orden.id);
        if (estabaAbierto) pedidosAbiertos.delete(orden.id);
        else pedidosAbiertos.add(orden.id);
        cuerpo.hidden = estabaAbierto;
        tarjeta.classList.toggle('abierto', !estabaAbierto);
        resumen.setAttribute('aria-expanded', estabaAbierto ? 'false' : 'true');
        pistaTexto.textContent = estabaAbierto ? 'Ver detalle' : 'Ocultar detalle';
    });

    if (orden.detalle) {
        cuerpo.append(crear('p', { clase: 'pedido-detalle', texto: orden.detalle }));
    }

    const meta = crear('div', { clase: 'pedido-meta' });
    if (orden.ancho || orden.alto) {
        const medida = crear('span');
        medida.append('Medidas: ', crear('b', { texto: `${orden.ancho || '?'} × ${orden.alto || '?'} cm` }));
        meta.append(medida);
    }
    if (orden.cantidad) {
        const cantidad = crear('span');
        cantidad.append('Cantidad: ', crear('b', { texto: String(orden.cantidad) }));
        meta.append(cantidad);
    }
    const actualizado = crear('span');
    actualizado.append('Última actualización: ', crear('b', { texto: fechaLarga(orden.actualizado || orden.creado) }));
    meta.append(actualizado);
    cuerpo.append(meta);

    const pago = crear('div', { clase: 'pedido-pago' });
    const cajaTotal = crear('div');
    cajaTotal.append(crear('small', { texto: 'Total' }), crear('strong', { texto: `${dinero(total)} USD` }));
    const cajaAnticipo = crear('div');
    cajaAnticipo.append(crear('small', { texto: 'Anticipo (50%)' }), crear('strong', { texto: `${dinero(anticipo)} USD` }));
    const cajaSaldo = crear('div');
    cajaSaldo.append(crear('small', { texto: 'Saldo al entregar' }), crear('strong', { texto: `${dinero(saldo)} USD` }));
    pago.append(cajaTotal, cajaAnticipo, cajaSaldo);
    cuerpo.append(pago);

    cuerpo.append(lineadetiempo(orden));

    const acciones = crear('div', { clase: 'pedido-acciones' });

    const botonHistorial = crear('button', {
        clase: historialAbierto.has(orden.id) ? 'btn ghost activo' : 'btn ghost',
        texto: 'Historial',
        attrs: {
            type: 'button',
            'aria-expanded': historialAbierto.has(orden.id) ? 'true' : 'false',
            'aria-controls': `historial-${orden.id}`
        }
    });
    botonHistorial.addEventListener('click', () => {
        if (historialAbierto.has(orden.id)) historialAbierto.delete(orden.id);
        else historialAbierto.add(orden.id);
        render();
    });
    acciones.append(botonHistorial);

    const cantidadMensajes = Array.isArray(orden.mensajes) ? orden.mensajes.length : 0;
    const chatEstaAbierto = chatAbierto === orden.id;
    const botonChat = crear('button', {
        clase: chatEstaAbierto ? 'btn ghost activo' : 'btn ghost',
        texto: `Mensajes (${cantidadMensajes})`,
        attrs: { type: 'button', 'aria-expanded': chatEstaAbierto ? 'true' : 'false', 'aria-controls': `chat-${orden.id}` }
    });
    botonChat.addEventListener('click', () => {
        chatAbierto = chatEstaAbierto ? null : orden.id;
        enfocarChat = chatAbierto;
        render();
    });
    acciones.append(botonChat);

    const textoWhatsApp = encodeURIComponent(
        `Hola KawaProyects3D, soy ${usuario.nombre}. Les escribo por el pedido #${orden.id} (${tipoBonito(orden.tipo)}) por ${dinero(total)} USD.`
    );
    const enlaceWhatsApp = crear('a', {
        clase: 'btn whatsapp',
        texto: 'WhatsApp',
        attrs: {
            href: `https://wa.me/${WHATSAPP_TALLER}?text=${textoWhatsApp}`,
            target: '_blank',
            rel: 'noopener'
        }
    });
    enlaceWhatsApp.style.width = 'auto';
    acciones.append(enlaceWhatsApp);

    cuerpo.append(acciones);

    if (historialAbierto.has(orden.id)) cuerpo.append(bloqueHistorial(orden));
    if (chatEstaAbierto) cuerpo.append(bloqueChat(orden));

    tarjeta.append(cuerpo);
    return tarjeta;
}

function render() {
    renderStats();

    const visibles = ordenes.filter(orden => filtro === 'todos' || GRUPOS[filtro]?.includes(orden.estado))
        .sort((a, b) => Number(b.id) - Number(a.id));

    if (!ordenes.length) {
        const vacio = crear('div', { clase: 'vacio' });
        vacio.append(
            crear('span', { clase: 'vacio-icono', texto: '◇', attrs: { 'aria-hidden': 'true' } }),
            crear('strong', { texto: 'Todavía no tienes pedidos' }),
            crear('p', { texto: 'Cuando cotices o agendes uno, aquí verás su estado, su historial y el chat con el taller.' }),
            crear('a', { clase: 'btn primary', texto: 'Agendar nuevo pedido', attrs: { href: 'cotizar.html' } })
        );
        lista.replaceChildren(vacio);
        return;
    }

    if (!visibles.length) {
        const vacio = crear('div', { clase: 'vacio' });
        vacio.append(
            crear('strong', { texto: 'No hay pedidos en este filtro' }),
            crear('p', { texto: 'Prueba con “Todos” para ver el resto de tus pedidos.' })
        );
        lista.replaceChildren(vacio);
        return;
    }

    lista.replaceChildren(...visibles.map(tarjetaPedido));

    if (enfocarChat) {
        const entrada = document.getElementById(`mensaje-${enfocarChat}`);
        if (entrada) {
            entrada.focus();
            const caja = entrada.closest('.desplegable');
            if (caja) caja.scrollIntoView({ block: 'nearest' });
        }
        enfocarChat = false;
    }

    document.querySelectorAll('.chat-mensajes').forEach(caja => {
        caja.scrollTop = caja.scrollHeight;
    });
}

// ------------------------------------------------------------
// Arranque
// ------------------------------------------------------------
function montarUsuario(perfil) {
    const nombre = String(perfil.nombre || 'Cliente').trim();
    const primerNombre = nombre.split(/\s+/)[0] || 'Cliente';

    document.getElementById('saludo').textContent = `Hola, ${primerNombre}`;
    document.getElementById('saludo-sub').textContent =
        'Aquí ves el avance de tus pedidos, hablas con el taller y arrancas uno nuevo.';

    const estado = document.getElementById('estado-cuenta');
    estado.replaceChildren();
    if (perfil.emailVerificado === false) {
        estado.append(
            crear('span', { clase: 'punto-alerta', attrs: { 'aria-hidden': 'true' } }),
            'Correo sin confirmar'
        );
    } else {
        estado.append(
            crear('span', { clase: 'punto-ok', attrs: { 'aria-hidden': 'true' } }),
            `Correo confirmado${perfil.email ? ` · ${perfil.email}` : ''}`
        );
    }
    estado.hidden = false;

    const saludoWhatsApp = encodeURIComponent(
        `Hola KawaProyects3D, soy ${nombre}. Quiero coordinar un pedido.`
    );
    btnWhatsapp.href = `https://wa.me/${WHATSAPP_TALLER}?text=${saludoWhatsApp}`;
}

filtros.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-filtro]');
    if (!boton) return;
    filtro = boton.dataset.filtro;
    filtros.querySelectorAll('.filtro').forEach(otro => {
        otro.classList.toggle('activo', otro === boton);
    });
    render();
});

btnRefrescar.addEventListener('click', () => cargar());

btnSalir.addEventListener('click', async () => {
    btnSalir.disabled = true;
    try {
        await salir();
    } catch (error) {
        console.warn('No se pudo cerrar la sesión en el servidor:', error.message);
    }
    window.location.replace('login.html');
});

// Refresco suave para ver los cambios de estado y los mensajes del taller.
setInterval(() => {
    if (document.hidden) return;
    if (document.activeElement?.closest('.chat-envio')) return;
    if (Date.now() - ultimaCarga < 12000) return;
    cargar({ silencioso: true });
}, 20000);

document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - ultimaCarga > 20000) {
        cargar({ silencioso: true });
    }
});

try {
    const sesion = await sesionActual();
    if (!sesion) {
        window.location.replace('login.html?next=cliente.html');
    } else {
        usuario = perfilDe(sesion.user);

        if (['admin', 'operador', 'despachador'].includes(usuario.rol)) {
            window.location.replace('taller.html');
        } else if (usuario.perfilCompleto === false) {
            window.location.replace('login.html?modo=completar');
        } else {
            montarUsuario(usuario);
            await cargar();
        }
    }
} catch (error) {
    console.error('No se pudo abrir el panel:', error);
    mostrarToast('No se pudo abrir tu panel. Recarga la página.', 'error');
}
