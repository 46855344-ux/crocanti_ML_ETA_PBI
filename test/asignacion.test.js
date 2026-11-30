'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { crearApp } = require('../app');

async function conServidor(app, fn) {
    const servidor = app.listen(0);
    await new Promise((resolve) => servidor.once('listening', resolve));
    const { port } = servidor.address();
    try {
        return await fn(`http://127.0.0.1:${port}`);
    } finally {
        await new Promise((resolve) => servidor.close(resolve));
    }
}

function crearPedido(id, opciones = {}) {
    return {
        id,
        numero_orden: `ORD-${id}`,
        estado: opciones.estado || 'LISTO',
        tipo_entrega: opciones.tipoEntrega || 'DELIVERY',
        repartidor_id: opciones.repartidorId ?? null,
        tienda_id: opciones.tiendaId ?? 1,
        latitud_entrega: opciones.latitud ?? '-6.7714000',
        longitud_entrega: opciones.longitud ?? '-79.8409000'
    };
}

function crearPoolAsignacion(opciones = {}) {
    const pedidos = new Map(
        (opciones.pedidos || []).map((pedido) => [pedido.id, pedido])
    );
    const consultas = [];
    const repartidor = opciones.repartidor || {
        id: 6,
        nombre: 'Repartidor Demo',
        correo: 'repartidor@crocanti.pe',
        turno_activo: true,
        disponible: true
    };
    const cargaActual = opciones.cargaActual ?? 0;

    const client = {
        async query(text, values = []) {
            const sql = String(text).trim();
            consultas.push({ sql, values });

            if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(sql)) return { rows: [], rowCount: 0 };

            if (/FROM usuarios u/i.test(sql) && /LEFT JOIN repartidores/i.test(sql)) {
                return repartidor
                    ? { rows: [repartidor], rowCount: 1 }
                    : { rows: [], rowCount: 0 };
            }

            if (/FROM pedidos[\s\S]*WHERE id = ANY\(\$1::int\[\]\)/i.test(sql)) {
                const ids = values[0] || [];
                const filas = ids.map((id) => pedidos.get(Number(id))).filter(Boolean);
                return { rows: filas, rowCount: filas.length };
            }

            if (/SELECT COUNT\(\*\)::int AS n/i.test(sql) && /repartidor_id = \$1/i.test(sql)) {
                return { rows: [{ n: cargaActual }], rowCount: 1 };
            }

            if (/INSERT INTO repartidores/i.test(sql)) return { rows: [], rowCount: 1 };

            if (/UPDATE pedidos[\s\S]*SET repartidor_id = \$1/i.test(sql)) {
                return { rows: [], rowCount: (values[1] || []).length };
            }

            if (/INSERT INTO eventos_pedido/i.test(sql)) return { rows: [], rowCount: 1 };

            return { rows: [], rowCount: 0 };
        },
        release() {}
    };

    return {
        consultas,
        async connect() { return client; },
        async query(text, values) { return client.query(text, values); }
    };
}

async function asignar(url, id, cuerpo) {
    return fetch(`${url}/api/pedidos/${id}/asignar`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo)
    });
}

test('asigna un pedido listo a un repartidor disponible', async () => {
    const pool = crearPoolAsignacion({
        pedidos: [crearPedido(10)]
    });
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await asignar(url, 10, {
            repartidorCorreo: 'repartidor@crocanti.pe'
        });

        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.ok, true);
        assert.equal(cuerpo.repartidorId, 6);
        assert.deepEqual(cuerpo.pedidoIds, [10]);
        assert.equal(cuerpo.totalPedidos, 1);
        assert.ok(pool.consultas.some((c) => /^COMMIT$/i.test(c.sql)));
    });
});

test('agrupa hasta 3 pedidos cercanos en una sola salida', async () => {
    const pool = crearPoolAsignacion({
        pedidos: [
            crearPedido(10),
            crearPedido(11, { latitud: '-6.7750000', longitud: '-79.8430000' }),
            crearPedido(12, { latitud: '-6.7790000', longitud: '-79.8460000' })
        ],
        cargaActual: 0
    });
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await asignar(url, 10, {
            repartidorCorreo: 'repartidor@crocanti.pe',
            pedidoIds: [10, 11, 12]
        });

        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.totalPedidos, 3);
        assert.equal(cuerpo.cargaRepartidor, 3);
        assert.ok(cuerpo.distanciaMaximaKm <= 2);
    });
});

test('rechaza agrupar más de 3 pedidos', async () => {
    const app = crearApp(crearPoolAsignacion(), { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await asignar(url, 10, {
            repartidorCorreo: 'repartidor@crocanti.pe',
            pedidoIds: [10, 11, 12, 13]
        });

        assert.equal(respuesta.status, 400);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'MAXIMO_PEDIDOS_POR_SALIDA');
    });
});

test('rechaza una salida con pedidos lejanos', async () => {
    const pool = crearPoolAsignacion({
        pedidos: [
            crearPedido(10, { latitud: '-6.7714000', longitud: '-79.8409000' }),
            crearPedido(11, { latitud: '-6.9000000', longitud: '-79.9000000' })
        ]
    });
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await asignar(url, 10, {
            repartidorCorreo: 'repartidor@crocanti.pe',
            pedidoIds: [10, 11]
        });

        assert.equal(respuesta.status, 409);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'PEDIDOS_NO_CERCANOS');
    });
});

test('rechaza la asignación si el repartidor no está disponible', async () => {
    const pool = crearPoolAsignacion({
        pedidos: [crearPedido(10)],
        repartidor: {
            id: 6,
            nombre: 'Repartidor Demo',
            correo: 'repartidor@crocanti.pe',
            turno_activo: false,
            disponible: true
        }
    });
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await asignar(url, 10, {
            repartidorCorreo: 'repartidor@crocanti.pe'
        });

        assert.equal(respuesta.status, 409);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'REPARTIDOR_NO_DISPONIBLE');
    });
});

test('rechaza la salida si supera la capacidad de 3 pedidos del repartidor', async () => {
    const pool = crearPoolAsignacion({
        pedidos: [
            crearPedido(10),
            crearPedido(11, { latitud: '-6.7750000', longitud: '-79.8430000' })
        ],
        cargaActual: 2
    });
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await asignar(url, 10, {
            repartidorCorreo: 'repartidor@crocanti.pe',
            pedidoIds: [10, 11]
        });

        assert.equal(respuesta.status, 409);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'CAPACIDAD_REPARTIDOR');
    });
});
