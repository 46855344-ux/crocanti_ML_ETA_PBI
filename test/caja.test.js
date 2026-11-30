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

function datosConciliados() {
    return {
        ventas: {
            pedidos: 3,
            total_ventas: '45.00',
            total_entregado: '45.00',
            total_qr_recojo: '10.00',
            total_qr_contraentrega: '20.00',
            total_efectivo: '15.00'
        },
        totalAbonos: '30.00',
        pagosDetalle: [
            {
                id: 101,
                pedido_id: 1,
                monto: '10.00',
                referencia: 'QR-1',
                nro_operacion_banco: 'BA-1',
                fecha_abono: '2026-11-23T10:00:00.000Z',
                numero_orden: 'ORD-1',
                tipo_pago: 'QR',
                tipo_entrega: 'RECOJO'
            },
            {
                id: 102,
                pedido_id: 2,
                monto: '20.00',
                referencia: 'QR-2',
                nro_operacion_banco: 'BA-2',
                fecha_abono: '2026-11-23T10:30:00.000Z',
                numero_orden: 'ORD-2',
                tipo_pago: 'QR',
                tipo_entrega: 'DELIVERY'
            }
        ],
        pedidosQr: [
            {
                id: 1,
                numero_orden: 'ORD-1',
                total: '10.00',
                estado: 'ENTREGADO_PAGADO',
                tipo_entrega: 'RECOJO',
                tipo_pago: 'QR',
                pago_id: 101,
                pago_estado: 'CONFIRMADO',
                pago_monto: '10.00',
                nro_operacion_banco: 'BA-1',
                pago_referencia: 'QR-1'
            },
            {
                id: 2,
                numero_orden: 'ORD-2',
                total: '20.00',
                estado: 'ENTREGADO_PAGADO',
                tipo_entrega: 'DELIVERY',
                tipo_pago: 'QR',
                pago_id: 102,
                pago_estado: 'CONFIRMADO',
                pago_monto: '20.00',
                nro_operacion_banco: 'BA-2',
                pago_referencia: 'QR-2'
            }
        ]
    };
}

function datosConDiferencias() {
    const datos = datosConciliados();
    datos.totalAbonos = '15.00';
    datos.pagosDetalle = [
        datos.pagosDetalle[0],
        {
            id: 103,
            pedido_id: 99,
            monto: '5.00',
            referencia: 'QR-99',
            nro_operacion_banco: 'BA-99',
            fecha_abono: '2026-11-23T11:00:00.000Z',
            numero_orden: 'ORD-99',
            tipo_pago: 'QR',
            tipo_entrega: 'DELIVERY'
        }
    ];
    datos.pedidosQr[1] = {
        ...datos.pedidosQr[1],
        estado: 'ENTREGADO',
        pago_id: null,
        pago_estado: null,
        pago_monto: null,
        nro_operacion_banco: null,
        pago_referencia: null
    };
    return datos;
}

function crearPoolCaja(datos) {
    const consultas = [];

    async function responder(text, values = []) {
        const sql = String(text).trim();
        consultas.push({ sql, values });

        if (/FROM pedidos p/i.test(sql) &&
            /total_qr_contraentrega/i.test(sql)
        ) {
            return { rows: [datos.ventas], rowCount: 1 };
        }

        if (/FROM pagos pg/i.test(sql) && /fecha_abono/i.test(sql)) {
            return { rows: datos.pagosDetalle, rowCount: datos.pagosDetalle.length };
        }

        if (/FROM pagos/i.test(sql) && /AS total_abonos/i.test(sql)) {
            return { rows: [{ total_abonos: datos.totalAbonos }], rowCount: 1 };
        }

        if (/FROM pedidos p/i.test(sql) && /LEFT JOIN LATERAL/i.test(sql)) {
            return { rows: datos.pedidosQr, rowCount: datos.pedidosQr.length };
        }

        if (/FROM cierres_caja/i.test(sql)) {
            return { rows: [], rowCount: 0 };
        }

        if (/INSERT INTO cierres_caja/i.test(sql)) {
            return {
                rows: [{
                    id: 8,
                    fecha: values[0],
                    total_ventas: values[1],
                    total_entregado: values[2],
                    total_efectivo: values[3],
                    total_qr: values[4],
                    total_abonos: values[5],
                    diferencia: values[6],
                    estado: 'CERRADO',
                    justificacion: values[7],
                    cerrado_en: '2026-11-23T12:00:00.000Z'
                }],
                rowCount: 1
            };
        }

        return { rows: [], rowCount: 0 };
    }

    return {
        consultas,
        async query(text, values = []) {
            return responder(text, values);
        },
        async connect() {
            return {
                query: (text, values = []) => responder(text, values),
                release: () => {}
            };
        }
    };
}

test('GET /api/caja/cierre separa QR, contraentrega con QR y efectivo', async () => {
    const pool = crearPoolCaja(datosConciliados());
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/caja/cierre?fecha=2026-11-23`);
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.totalQrRecojo, 10);
        assert.equal(cuerpo.totalQrContraentrega, 20);
        assert.equal(cuerpo.totalQr, 30);
        assert.equal(cuerpo.totalEfectivo, 15);
        assert.equal(cuerpo.totalAbonos, 30);
        assert.equal(cuerpo.diferencia, 0);
        assert.equal(cuerpo.cantidadDiferencias, 0);
        assert.equal(cuerpo.requiereJustificacion, false);
        assert.deepEqual(cuerpo.pedidosSinAbono, []);
        assert.deepEqual(cuerpo.abonosSinPedido, []);
        assert.ok(
            pool.consultas.some((c) =>
                /COALESCE\(confirmado_en, creado_en\)[\s\S]*America\/Lima/i.test(c.sql)
            )
        );
    });
});

test('GET /api/caja/cierre lista pedidos sin abono y abonos sin pedido', async () => {
    const pool = crearPoolCaja(datosConDiferencias());
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/caja/cierre?fecha=2026-11-23`);
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.totalQr, 30);
        assert.equal(cuerpo.totalAbonos, 15);
        assert.equal(cuerpo.diferencia, 15);
        assert.equal(cuerpo.requiereJustificacion, true);
        assert.equal(cuerpo.cantidadDiferencias, 2);
        assert.equal(cuerpo.pedidosSinAbono.length, 1);
        assert.equal(cuerpo.pedidosSinAbono[0].numeroOrden, 'ORD-2');
        assert.equal(cuerpo.totalPedidosSinAbono, 20);
        assert.equal(cuerpo.abonosSinPedido.length, 1);
        assert.equal(cuerpo.abonosSinPedido[0].referencia, 'QR-99');
        assert.equal(cuerpo.totalAbonosSinPedido, 5);
    });
});

test('POST /api/caja/cerrar rechaza diferencias sin justificar', async () => {
    const pool = crearPoolCaja(datosConDiferencias());
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/caja/cerrar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fecha: '2026-11-23' })
        });

        assert.equal(respuesta.status, 400);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.codigo, 'DIFERENCIAS_SIN_JUSTIFICAR');
        assert.equal(cuerpo.cantidadDiferencias, 2);
        assert.equal(
            pool.consultas.some((c) => /INSERT INTO cierres_caja/i.test(c.sql)),
            false
        );
    });
});

test('POST /api/caja/cerrar acepta diferencias justificadas', async () => {
    const pool = crearPoolCaja(datosConDiferencias());
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/caja/cerrar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fecha: '2026-11-23',
                justificacion: 'El banco abonó un pedido de la caja anterior'
            })
        });

        assert.equal(respuesta.status, 201);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.ok, true);
        assert.equal(cuerpo.cierre.totalQr, 30);
        assert.equal(cuerpo.cierre.totalAbonos, 15);
        assert.equal(cuerpo.cierre.diferencia, 15);
        assert.equal(cuerpo.conciliacion.cantidadDiferencias, 2);
        assert.match(cuerpo.cierre.justificacion, /caja anterior/);
    });
});

test('POST /api/caja/cerrar no exige justificación cuando todo concilia', async () => {
    const pool = crearPoolCaja(datosConciliados());
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/caja/cerrar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fecha: '2026-11-23' })
        });

        assert.equal(respuesta.status, 201);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.cierre.diferencia, 0);
        assert.equal(cuerpo.conciliacion.cantidadDiferencias, 0);
    });
});
