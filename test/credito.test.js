'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { crearApp } = require('../app');

const TOKEN_COMITE = 'CROCANTI-COMITE';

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

function crearPoolCredito(opciones = {}) {
    const consultas = [];
    const solicitudBase = opciones.solicitud || {
        id: 7,
        usuario_id: 2,
        monto_solicitado: '3000.00',
        ventas_ultimo_mes: '473.50',
        autoriza_compartir: true,
        estado: 'ENVIADO',
        observacion: '',
        plazo_meses: 12,
        tasa_anual: '18.00',
        cuota_mensual: '275.00',
        total_pagar: '3300.00',
        finalidad: 'Segunda freidora',
        resumen_compartido: null,
        decidido_en: null,
        desembolsado_en: null,
        creado_en: '2026-11-23T10:00:00.000Z',
        actualizado_en: '2026-11-23T10:00:00.000Z'
    };

    async function responder(text, values = []) {
        const sql = String(text).trim();
        consultas.push({ sql, values });

        if (/to_char\([\s\S]*date_trunc\('month'/i.test(sql)) {
            return {
                rows: [
                    { mes: '2026-10', ventas: '200.00', comprobantes: 4 },
                    { mes: '2026-11', ventas: '273.50', comprobantes: 5 }
                ],
                rowCount: 2
            };
        }

        if (/INTERVAL '30 days'/i.test(sql) && /COUNT\(\*\)::int AS comprobantes/i.test(sql)) {
            return {
                rows: [{ comprobantes: 9, ventas: '473.50', ticket: '52.61' }],
                rowCount: 1
            };
        }

        if (/INSERT INTO solicitudes_credito/i.test(sql)) {
            return {
                rows: [{
                    ...solicitudBase,
                    monto_solicitado: values[1],
                    ventas_ultimo_mes: values[2],
                    plazo_meses: values[3],
                    tasa_anual: values[4],
                    cuota_mensual: values[5],
                    total_pagar: values[6],
                    finalidad: values[7],
                    resumen_compartido: JSON.parse(values[8])
                }],
                rowCount: 1
            };
        }

        if (/UPDATE solicitudes_credito/i.test(sql) && /RETURNING \*/i.test(sql)) {
            return {
                rows: [{
                    ...solicitudBase,
                    estado: values[0],
                    observacion: values[1],
                    decidido_en: '2026-11-23T12:00:00.000Z',
                    desembolsado_en: values[0] === 'DESEMBOLSADO'
                        ? '2026-11-23T12:00:00.000Z'
                        : null
                }],
                rowCount: 1
            };
        }

        if (/FROM credito_cuotas/i.test(sql) && /SELECT \*/i.test(sql)) {
            return { rows: [], rowCount: 0 };
        }

        if (/INSERT INTO credito_cuotas/i.test(sql)) {
            return { rows: [], rowCount: 1 };
        }

        if (/FROM credito_cuotas c/i.test(sql)) {
            return {
                rows: [{
                    id: 21,
                    solicitud_id: 7,
                    numero: 1,
                    fecha_vencimiento: '2026-12-23',
                    capital: '250.00',
                    interes: '25.00',
                    cuota: '275.00',
                    saldo: '2750.00',
                    estado: 'PENDIENTE',
                    pagado_en: null,
                    nro_operacion_banco: null,
                    usuario_id: 2,
                    solicitud_estado: 'APROBADO',
                    monto_solicitado: '3000.00'
                }],
                rowCount: 1
            };
        }

        if (/UPDATE credito_cuotas/i.test(sql) && /RETURNING \*/i.test(sql)) {
            return {
                rows: [{
                    id: values[1],
                    solicitud_id: 7,
                    numero: 1,
                    fecha_vencimiento: '2026-12-23',
                    capital: '250.00',
                    interes: '25.00',
                    cuota: '275.00',
                    saldo: '2750.00',
                    estado: 'PAGADA',
                    pagado_en: '2026-11-23T13:00:00.000Z',
                    nro_operacion_banco: values[0]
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

test('POST /api/credito/cuota simula cuota y cronograma con monto y plazo', async () => {
    const app = crearApp(crearPoolCredito(), { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/credito/cuota`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ monto: 3000, plazoMeses: 12 })
        });

        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.monto, 3000);
        assert.equal(cuerpo.plazoMeses, 12);
        assert.equal(cuerpo.tasaAnual, 18);
        assert.ok(cuerpo.cuotaMensual > 0);
        assert.ok(cuerpo.totalPagar > 3000);
        assert.equal(cuerpo.cronograma.length, 12);
        assert.equal(cuerpo.cronograma[11].saldo, 0);
    });
});

test('POST /api/credito/solicitudes exige autorización y comparte solo agregados', async () => {
    const pool = crearPoolCredito();
    const app = crearApp(pool, { auth: false });

    await conServidor(app, async (url) => {
        const sinAutorizacion = await fetch(`${url}/api/credito/solicitudes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                montoSolicitado: 3000,
                plazoMeses: 12,
                autorizaCompartir: false
            })
        });
        assert.equal(sinAutorizacion.status, 400);

        const respuesta = await fetch(`${url}/api/credito/solicitudes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                montoSolicitado: 3000,
                plazoMeses: 12,
                autorizaCompartir: true,
                finalidad: 'Segunda freidora'
            })
        });

        assert.equal(respuesta.status, 201);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.plazoMeses, 12);
        assert.ok(cuerpo.resumenCompartido.ventasPorMes.length > 0);
        assert.equal(cuerpo.resumenCompartido.comprobantesTotal, 9);
        assert.equal(cuerpo.resumenCompartido.clientes, undefined);
        assert.ok(
            cuerpo.resumenCompartido.ventasPorMes.every((m) => m.clientes === undefined)
        );
    });
});

test('la decisión del comité exige token y actualiza el estado', async () => {
    const app = crearApp(crearPoolCredito(), { auth: false });

    await conServidor(app, async (url) => {
        const sinToken = await fetch(`${url}/api/credito/solicitudes/7/decision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: 'APROBADO' })
        });
        assert.equal(sinToken.status, 403);

        const conToken = await fetch(`${url}/api/credito/solicitudes/7/decision`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-comite-token': TOKEN_COMITE
            },
            body: JSON.stringify({ estado: 'APROBADO', observacion: 'Aprobado por comité' })
        });
        assert.equal(conToken.status, 200);
        const cuerpo = await conToken.json();
        assert.equal(cuerpo.solicitud.estado, 'APROBADO');
    });
});

test('POST /api/credito/cuotas/:id/pagar confirma con el banco y marca la cuota', async () => {
    const app = crearApp(crearPoolCredito(), { auth: false });

    await conServidor(app, async (url) => {
        const respuesta = await fetch(`${url}/api/credito/cuotas/21/pagar`, {
            method: 'POST'
        });

        assert.equal(respuesta.status, 200);
        const cuerpo = await respuesta.json();
        assert.equal(cuerpo.ok, true);
        assert.equal(cuerpo.confirmadoPorBanco, true);
        assert.equal(cuerpo.cuota.estado, 'PAGADA');
        assert.match(cuerpo.cuota.nroOperacionBanco, /^BA-/);
    });
});
