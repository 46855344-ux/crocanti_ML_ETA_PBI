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

test('GET /api/analitica/tablero devuelve ventas de hoy y comparación semanal', async () => {
    const consultas = [];
    const pool = {
        async query(text, values = []) {
            const sql = String(text).trim();
            consultas.push({ sql, values });

            if (/COUNT\(\*\) FILTER/i.test(sql) && /FROM pedidos p/i.test(sql)) {
                const esHoy = values[0] === '2026-11-23';
                return {
                    rows: [{
                        pedidos: esHoy ? 5 : 4,
                        ventas: esHoy ? '500.00' : '400.00',
                        ticket_promedio: '100.00',
                        total_qr: esHoy ? '400.00' : '300.00',
                        total_efectivo: '100.00',
                        tiempo_medio: esHoy ? '30.0' : '35.0'
                    }],
                    rowCount: 1
                };
            }

            if (/FROM produccion/i.test(sql)) {
                const esHoy = values[0] === '2026-11-23';
                return { rows: [{ merma: esHoy ? 3 : 2 }], rowCount: 1 };
            }

            if (/EXTRACT\(HOUR FROM \(p\.creado_en AT TIME ZONE 'America\/Lima'\)\)/i.test(sql)) {
                return {
                    rows: [
                        { hora: 8, pedidos: 1, ventas: '50.00' },
                        { hora: 12, pedidos: 2, ventas: '200.00' },
                        { hora: 13, pedidos: 1, ventas: '100.00' },
                        { hora: 19, pedidos: 2, ventas: '200.00' }
                    ],
                    rowCount: 4
                };
            }

            if (/FROM detalle_pedido d/i.test(sql)) {
                return {
                    rows: [
                        { nombre_producto: 'Pollo Entero', unidades: 3, ventas: '150.00' }
                    ],
                    rowCount: 1
                };
            }

            if (/to_char\(/i.test(sql) && /'YYYY-MM-DD'/i.test(sql)) {
                return {
                    rows: [{ fecha: '2026-11-23', pedidos: 5, total: '500.00' }],
                    rowCount: 1
                };
            }

            if (/SELECT estado, COUNT\(\*\) AS cantidad/i.test(sql)) {
                return {
                    rows: [{ estado: 'ENTREGADO', cantidad: 5 }],
                    rowCount: 1
                };
            }

            if (/FROM calificaciones/i.test(sql)) {
                return { rows: [{ promedio: '4.5', total: 8 }], rowCount: 1 };
            }

            return { rows: [], rowCount: 0 };
        }
    };
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(
            `${url}/api/analitica/tablero?fecha=2026-11-23`
        );
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.hoy.ventas, 500);
        assert.equal(cuerpo.hoy.pedidos, 5);
        assert.equal(cuerpo.hoy.ticketPromedio, 100);
        assert.equal(cuerpo.hoy.tiempoMedioEntregaMin, 30);
        assert.equal(cuerpo.hoy.mermaUnidades, 3);
        assert.equal(cuerpo.comparacion.fecha, '2026-11-16');
        assert.equal(cuerpo.comparacion.ventas, 400);
        assert.equal(cuerpo.comparacion.pedidos, 4);
        assert.equal(cuerpo.comparacion.variacionVentasPct, 25);
        assert.equal(cuerpo.comparacion.variacionPedidosPct, 25);
        assert.equal(cuerpo.ventasPorFranja.length, 7);
        assert.equal(cuerpo.ventasPorFranja[0].franja, '11-13');
        assert.equal(cuerpo.ventasPorFranja[0].ventas, 200);
        assert.equal(cuerpo.ventasPorFranja[6].franja, 'otros');
        assert.equal(cuerpo.ventasPorFranja[6].ventas, 50);
        assert.equal(cuerpo.topProductos[0].nombre, 'Pollo Entero');
        assert.equal(cuerpo.topProductos[0].unidades, 3);
    });
});
