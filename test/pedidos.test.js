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

function crearPoolPedidos() {
    const consultas = [];

    const client = {
        async query(text, values = []) {
            const sql = String(text).trim();
            consultas.push({ sql, values });

            if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(sql)) return { rows: [], rowCount: 0 };

            if (/SELECT id FROM usuarios/i.test(sql)) return { rows: [{ id: 9 }], rowCount: 1 };
            if (/SELECT id FROM tiendas/i.test(sql)) return { rows: [{ id: 2 }], rowCount: 1 };

            if (/INSERT INTO pedidos/i.test(sql)) {
                return {
                    rows: [{
                        id: 100,
                        numero_orden: values[0],
                        total: values[1],
                        tienda: values[2],
                        tienda_id: values[3],
                        usuario_id: values[4],
                        tipo_pago: values[5],
                        codigo_operacion: values[6],
                        direccion_entrega: values[7],
                        estado: values[8],
                        fecha: values[9],
                        uuid_operation: values[10]
                    }],
                    rowCount: 1
                };
            }

            if (/INSERT INTO detalle_pedido/i.test(sql)) return { rows: [], rowCount: 1 };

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

test('POST /api/auth/login devuelve el id del usuario', async () => {
    const pool = {
        async query() {
            return {
                rows: [{
                    id: 4,
                    nombre: 'Ana',
                    correo: 'ana@crocanti.pe',
                    rol: 'cliente',
                    telefono: '',
                    clave: '123456'
                }],
                rowCount: 1
            };
        }
    };
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ correo: 'ana@crocanti.pe', clave: '123456' })
        });
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.id, 4);
    });
});

test('GET /api/tiendas traduce snake_case a camelCase', async () => {
    const pool = {
        async query() {
            return {
                rows: [{ id: 2, nombre: 'Tienda Chiclayo Centro', direccion: 'Av. 1', telefono: '123', activa: true }],
                rowCount: 1
            };
        }
    };
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/tiendas`);
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.deepEqual(cuerpo, [{
            id: 2,
            nombre: 'Tienda Chiclayo Centro',
            direccion: 'Av. 1',
            telefono: '123',
            activa: true
        }]);
    });
});

test('POST /api/pedidos guarda cabecera, resuelve cliente/tienda y detalle', async () => {
    const pool = crearPoolPedidos();
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                numeroOrden: 'ORD-000001',
                total: 20.5,
                tienda: 'Tienda Chiclayo Centro',
                tipoPago: 'Efectivo',
                usuarioCorreo: 'ana@crocanti.pe',
                detalles: [
                    { productoId: 3, nombreProducto: 'Pollo Entero', cantidad: 2, precioUnitario: 10.25 }
                ]
            })
        });

        assert.equal(respuesta.status, 201);
        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.id, 100);
        assert.equal(cuerpo.usuarioId, 9);
        assert.equal(cuerpo.tiendaId, 2);
        assert.equal(cuerpo.detalles.length, 1);
        assert.equal(cuerpo.detalles[0].subtotal, 20.5);
        assert.ok(pool.consultas.some((c) => /INSERT INTO detalle_pedido/i.test(c.sql)));
        assert.ok(pool.consultas.some((c) => /DELETE FROM detalle_pedido/i.test(c.sql)));
        assert.ok(pool.consultas.some((c) => /\(SELECT id FROM productos WHERE id = \$2\)/i.test(c.sql)));
        assert.ok(pool.consultas.some((c) => /COMMIT/i.test(c.sql)));
    });
});

test('POST /api/pedidos responde 400 sin número de orden', async () => {
    const app = crearApp(crearPoolPedidos(), { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ total: 10 })
        });
        assert.equal(respuesta.status, 400);
    });
});

function crearPoolDelivery() {
    const consultas = [];

    const client = {
        async query(text, values = []) {
            const sql = String(text).trim();
            consultas.push({ sql, values });

            if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(sql)) return { rows: [], rowCount: 0 };
            if (/SELECT id FROM usuarios/i.test(sql)) return { rows: [{ id: 9 }], rowCount: 1 };
            if (/SELECT id FROM tiendas/i.test(sql)) return { rows: [{ id: 2 }], rowCount: 1 };
            if (/SELECT latitud, longitud FROM tiendas/i.test(sql)) {
                return {
                    rows: [{ latitud: '-6.7714000', longitud: '-79.8409000' }],
                    rowCount: 1
                };
            }
            if (/INSERT INTO pedidos/i.test(sql)) {
                return {
                    rows: [{
                        id: 101,
                        numero_orden: values[0],
                        total: values[1],
                        tienda: values[2],
                        tienda_id: values[3],
                        usuario_id: values[4],
                        tipo_pago: values[5],
                        codigo_operacion: values[6],
                        direccion_entrega: values[7],
                        estado: values[8],
                        fecha: values[9],
                        uuid_operation: values[10],
                        tipo_entrega: values[11],
                        costo_delivery: values[12],
                        telefono_entrega: values[13],
                        latitud_entrega: values[14],
                        longitud_entrega: values[15]
                    }],
                    rowCount: 1
                };
            }
            if (/DELETE FROM detalle_pedido/i.test(sql)) return { rows: [], rowCount: 1 };
            if (/INSERT INTO detalle_pedido/i.test(sql)) return { rows: [], rowCount: 1 };
            if (/INSERT INTO eventos_pedido/i.test(sql)) return { rows: [], rowCount: 1 };
            if (/INSERT INTO pagos/i.test(sql)) return { rows: [], rowCount: 0 };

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

test('POST /api/pedidos rechaza un delivery fuera de los 5 km', async () => {
    const pool = crearPoolDelivery();
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                numeroOrden: 'ORD-DELIVERY-LEJOS',
                total: 30,
                tienda: 'Tienda Chiclayo Centro',
                tipoEntrega: 'DELIVERY',
                direccionEntrega: 'Zona alejada',
                telefonoEntrega: '999111222',
                latitudEntrega: -6.9000000,
                longitudEntrega: -79.9000000,
                detalles: []
            })
        });

        assert.equal(respuesta.status, 409);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'FUERA_DE_ZONA');
        assert.ok(cuerpo.distanciaKm > 5);
        assert.ok(pool.consultas.some((c) => /^ROLLBACK$/i.test(c.sql)));
        assert.equal(
            pool.consultas.some((c) => /INSERT INTO pedidos/i.test(c.sql)),
            false
        );
    });
});

test('POST /api/pedidos rechaza un delivery sin coordenadas', async () => {
    const app = crearApp(crearPoolDelivery(), { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                numeroOrden: 'ORD-DELIVERY-SIN-MAPA',
                total: 30,
                tienda: 'Tienda Chiclayo Centro',
                tipoEntrega: 'DELIVERY',
                direccionEntrega: 'Texto libre',
                telefonoEntrega: '999111222',
                detalles: []
            })
        });

        assert.equal(respuesta.status, 400);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'COORDENADAS_REQUERIDAS');
    });
});

test('POST /api/pedidos acepta un delivery dentro de la zona de 5 km', async () => {
    const pool = crearPoolDelivery();
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                numeroOrden: 'ORD-DELIVERY-CERCA',
                total: 30,
                tienda: 'Tienda Chiclayo Centro',
                tipoEntrega: 'DELIVERY',
                direccionEntrega: 'Casa',
                telefonoEntrega: '999111222',
                latitudEntrega: -6.7750000,
                longitudEntrega: -79.8430000,
                detalles: []
            })
        });

        assert.equal(respuesta.status, 201);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.tipoEntrega, 'DELIVERY');
        assert.ok(cuerpo.distanciaDelivery <= 5);
        assert.ok(pool.consultas.some((c) => /COMMIT/i.test(c.sql)));
    });
});

test('GET /api/pedidos/:id/repartidor-ubicacion devuelve el punto en camino', async () => {
    const pool = {
        async query(text) {
            const sql = String(text).trim();
            if (/FROM pedidos p/i.test(sql) && /repartidores r/i.test(sql)) {
                return {
                    rows: [{
                        id: 5,
                        estado: 'EN_CAMINO',
                        tipo_entrega: 'DELIVERY',
                        latitud_entrega: '-6.7750000',
                        longitud_entrega: '-79.8430000',
                        cliente_correo: 'ana@crocanti.pe',
                        repartidor_nombre: 'Repartidor Demo',
                        repartidor_latitud: '-6.7800000',
                        repartidor_longitud: '-79.8500000',
                        actualizado_en: '2026-11-23T10:00:00.000Z'
                    }],
                    rowCount: 1
                };
            }
            return { rows: [], rowCount: 0 };
        }
    };
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos/5/repartidor-ubicacion`);
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.disponible, true);
        assert.equal(cuerpo.latitud, -6.78);
        assert.equal(cuerpo.longitud, -79.85);
        assert.equal(cuerpo.repartidorNombre, 'Repartidor Demo');
    });
});

test('GET /api/pedidos/:id/repartidor-ubicacion no muestra el punto antes de EN_CAMINO', async () => {
    const pool = {
        async query(text) {
            const sql = String(text).trim();
            if (/FROM pedidos p/i.test(sql) && /repartidores r/i.test(sql)) {
                return {
                    rows: [{
                        id: 5,
                        estado: 'LISTO',
                        tipo_entrega: 'DELIVERY',
                        latitud_entrega: '-6.7750000',
                        longitud_entrega: '-79.8430000',
                        cliente_correo: 'ana@crocanti.pe',
                        repartidor_nombre: 'Repartidor Demo',
                        repartidor_latitud: '-6.7800000',
                        repartidor_longitud: '-79.8500000',
                        actualizado_en: '2026-11-23T10:00:00.000Z'
                    }],
                    rowCount: 1
                };
            }
            return { rows: [], rowCount: 0 };
        }
    };
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos/5/repartidor-ubicacion`);
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.disponible, false);
        assert.match(cuerpo.motivo, /aún no está en camino/);
    });
});

test('GET /api/pedidos incluye las horas de cocina para el tablero del cocinero', async () => {
    const pool = {
        async query(text) {
            const sql = String(text).trim();
            if (/SELECT p\.\*/i.test(sql) && /AS en_cocina_desde/i.test(sql)) {
                return {
                    rows: [{
                        id: 5,
                        numero_orden: 'ORD-000005',
                        total: '25.50',
                        tienda: 'Tienda Chiclayo Centro',
                        tienda_id: 2,
                        usuario_id: 9,
                        tipo_pago: 'Efectivo',
                        codigo_operacion: '',
                        direccion_entrega: '',
                        estado: 'EN_COCINA',
                        fecha: '23/11/2026 10:00',
                        uuid_operation: 'uuid-5',
                        repartidor_id: null,
                        cliente_nombre: 'Ana',
                        cliente_correo: 'ana@crocanti.pe',
                        tienda_nombre: 'Tienda Chiclayo Centro',
                        tienda_latitud: null,
                        tienda_longitud: null,
                        repartidor_nombre: null,
                        repartidor_correo: null,
                        pago_estado: null,
                        pago_referencia: null,
                        pago_nro_operacion_banco: null,
                        creado_en: '2026-11-23T10:00:00.000Z',
                        en_cocina_desde: '2026-11-23T10:05:00.000Z'
                    }],
                    rowCount: 1
                };
            }
            if (/FROM detalle_pedido/i.test(sql)) return { rows: [], rowCount: 0 };
            return { rows: [], rowCount: 0 };
        }
    };
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/pedidos`);
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo[0].creadoEn, '2026-11-23T10:00:00.000Z');
        assert.equal(cuerpo[0].enCocinaDesde, '2026-11-23T10:05:00.000Z');
    });
});
