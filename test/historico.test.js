'use strict';

// Valida los artefactos de 3 años generados por
// ml/generar_historico_3anios.py. No toca la base de datos.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parsearCsv } = require('../scripts/lib/csv');

const DIR = path.join(__dirname, '..', '..', 'powerbi', 'datos', 'historico');
const EXISTE = fs.existsSync(path.join(DIR, 'simulacion_metadata.json'));

function leer(nombre) {
    return parsearCsv(fs.readFileSync(path.join(DIR, nombre), 'utf8'));
}

test('histórico simulado de 3 años: integridad y trazabilidad', {
    skip: EXISTE ? false : 'Faltan los CSV; ejecuta npm.cmd run generar-historico'
}, () => {
    const meta = JSON.parse(
        fs.readFileSync(path.join(DIR, 'simulacion_metadata.json'), 'utf8')
    );
    const pedidos = leer('pedidos.csv');
    const detalles = leer('detalle_pedidos.csv');
    const eventos = leer('eventos_pedido.csv');
    const pagos = leer('pagos.csv');
    const etas = leer('eta_predicciones.csv');
    const diarias = leer('ventas_diarias.csv');
    const mensuales = leer('resumen_mensual.csv');

    assert.equal(meta.semilla, 20261203);
    assert.equal(meta.desde, '2024-01-01');
    assert.equal(meta.hasta, '2026-12-02');
    assert.equal(meta.origen_datos, 'SIMULADO');
    assert.equal(pedidos.length, meta.pedidos);
    assert.equal(detalles.length, meta.detalles);
    assert.equal(eventos.length, meta.eventos);
    assert.equal(pagos.length, meta.pagos);
    assert.equal(etas.length, meta.eta_predicciones);

    // Tres años calendario completos (2026 hasta el 02/12).
    const anios = new Set(pedidos.map((p) => Number(p.anio)));
    assert.deepEqual([...anios].sort(), [2024, 2025, 2026]);
    assert.equal(diarias.length, meta.dias);
    assert.equal(mensuales.length, 36);

    // UUID y número de orden únicos; todo marcado como simulado.
    const uuids = new Set();
    const numeros = new Set();
    const estadosValidos = new Set([
        'ENTREGADO', 'ENTREGADO_PAGADO', 'CANCELADO', 'NO_ENTREGADO'
    ]);
    for (const p of pedidos) {
        assert.ok(!uuids.has(p.uuid_operation), `UUID repetido: ${p.uuid_operation}`);
        uuids.add(p.uuid_operation);
        assert.ok(!numeros.has(p.numero_orden), `Orden repetida: ${p.numero_orden}`);
        numeros.add(p.numero_orden);
        assert.equal(p.origen_datos, 'SIMULADO');
        assert.ok(estadosValidos.has(p.estado), `Estado no histórico: ${p.estado}`);
        assert.ok(p.creado_en >= '2024-01-01');
        assert.ok(p.creado_en <= '2026-12-03');
    }

    // El total de cada pedido debe cuadrar con su detalle + delivery.
    const sumas = new Map();
    for (const d of detalles) {
        sumas.set(d.pedido_id, (sumas.get(d.pedido_id) || 0) + Number(d.subtotal));
    }
    let descuadres = 0;
    for (const p of pedidos) {
        const esperado = Number(p.total) - Number(p.costo_delivery);
        const real = sumas.get(p.pedido_id) || 0;
        if (Math.abs(real - esperado) > 0.02) descuadres += 1;
        assert.ok([0, 5, 5.5, 6].includes(Number(p.costo_delivery)));
    }
    assert.equal(descuadres, 0, `${descuadres} pedidos no cuadran`);

    // Ventas anuales crecientes y estacionalidad de diciembre.
    const porAnio = new Map();
    const porMes = new Map();
    const diasPorMes = new Map();
    for (const m of mensuales) {
        const anio = Number(m.anio);
        porAnio.set(anio, (porAnio.get(anio) || 0) + Number(m.ventas));
        porMes.set(`${anio}-${Number(m.mes)}`, Number(m.ventas));
    }
    for (const d of diarias) {
        const clave = `${d.anio}-${Number(d.mes)}`;
        diasPorMes.set(clave, (diasPorMes.get(clave) || 0) + 1);
    }
    assert.ok(porAnio.get(2025) > porAnio.get(2024));
    assert.ok(porAnio.get(2026) > porAnio.get(2025));
    // 2026 solo tiene 2 días de diciembre, por eso la comparación usa los
    // años completos.
    for (const anio of [2024, 2025]) {
        const diciembre = porMes.get(`${anio}-12`) / diasPorMes.get(`${anio}-12`);
        const septiembre = porMes.get(`${anio}-9`) / diasPorMes.get(`${anio}-9`);
        assert.ok(
            diciembre > septiembre,
            `Diciembre debería superar a septiembre en ${anio}`
        );
    }
});
