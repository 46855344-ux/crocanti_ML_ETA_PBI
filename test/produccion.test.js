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

function crearPoolProduccion() {
    const consultas = [];
    const preparado = [];

    async function responder(text, values = []) {
        const sql = String(text).trim();
        consultas.push({ sql, values });

        if (/SELECT EXTRACT\(DOW FROM \$1::date\)/i.test(sql)) {
            return { rows: [{ dow: 2 }], rowCount: 1 };
        }

        if (/to_char\([\s\S]*date_trunc\([\s\S]*'week'/i.test(sql)) {
            return {
                rows: [
                    { semana: '2026-11-02', hora: 12, unidades: 10 },
                    { semana: '2026-11-09', hora: 12, unidades: 12 },
                    { semana: '2026-11-16', hora: 12, unidades: 11 },
                    { semana: '2026-11-23', hora: 12, unidades: 18 },
                    { semana: '2026-11-09', hora: 19, unidades: 8 }
                ],
                rowCount: 5
            };
        }

        if (/SUM\(d\.cantidad\)::int AS unidades/i.test(sql) &&
            /GROUP BY 1/i.test(sql)) {
            return {
                rows: [
                    { hora: 12, unidades: 7 },
                    { hora: 19, unidades: 5 }
                ],
                rowCount: 2
            };
        }

        if (/SELECT franja, preparado, sobrante/i.test(sql)) {
            return { rows: preparado, rowCount: preparado.length };
        }

        if (/INSERT INTO produccion/i.test(sql)) {
            if (/RETURNING \*/i.test(sql)) {
                preparado.push({
                    franja: values[1],
                    preparado: values[7],
                    sobrante: values[9]
                });
                return {
                    rows: [{
                        fecha: values[0],
                        franja: values[1],
                        sugerido: values[2],
                        esperado: values[3],
                        minimo: values[4],
                        maximo: values[5],
                        modelo: values[6],
                        preparado: values[7],
                        vendido: values[8],
                        sobrante: values[9]
                    }],
                    rowCount: 1
                };
            }
            return { rows: [], rowCount: 1 };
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

test('GET /api/produccion/sugerida devuelve las próximas 3 franjas con rango ML-01', async () => {
    const pool = crearPoolProduccion();
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(
            `${url}/api/produccion/sugerida?fecha=2026-12-01`
        );
        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.modelo, 'ml_produccion_v1');
        assert.equal(cuerpo.franjas.length, 3);
        assert.ok(cuerpo.franjas[0].esperado > 0);
        assert.ok(cuerpo.franjas[0].minimo <= cuerpo.franjas[0].esperado);
        assert.ok(cuerpo.franjas[0].maximo >= cuerpo.franjas[0].esperado);
        assert.equal(cuerpo.franjas[0].modelo, 'ml_produccion_v1');
        assert.ok(cuerpo.totalEsperado > 0);
        assert.ok(cuerpo.totalMinimo <= cuerpo.totalEsperado);
        assert.ok(cuerpo.totalMaximo >= cuerpo.totalEsperado);
    });
});

test('POST /api/produccion/preparado registra preparado y sobrante real', async () => {
    const pool = crearPoolProduccion();
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/produccion/preparado`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fecha: '2026-12-01',
                franja: '11-13',
                preparado: 20,
                sobrante: 3
            })
        });

        assert.equal(respuesta.status, 201);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.franja.preparado, 20);
        assert.equal(cuerpo.franja.sobrante, 3);
        assert.equal(cuerpo.franja.esperado, cuerpo.franja.sugerido);
    });
});

test('POST /api/produccion/preparado rechaza sobrante mayor a lo preparado', async () => {
    const app = crearApp(crearPoolProduccion(), { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/produccion/preparado`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fecha: '2026-12-01',
                franja: '11-13',
                preparado: 10,
                sobrante: 11
            })
        });

        assert.equal(respuesta.status, 400);
    });
});
