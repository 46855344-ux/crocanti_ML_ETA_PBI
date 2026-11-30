'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { pronosticarFranja, MODELO } = require('../ml/produccion_model');

test('ML-01 devuelve esperado y rango con historial semanal', () => {
    const resultado = pronosticarFranja([10, 12, 11, 18]);

    assert.equal(resultado.modelo, MODELO);
    assert.ok(resultado.esperado > 0);
    assert.ok(resultado.minimo <= resultado.esperado);
    assert.ok(resultado.maximo >= resultado.esperado);
    assert.equal(resultado.muestras, 4);
    assert.equal(resultado.confianzaPct, 80);
});

test('ML-01 no inventa producción sin historial', () => {
    const resultado = pronosticarFranja([]);

    assert.equal(resultado.esperado, 0);
    assert.equal(resultado.minimo, 0);
    assert.equal(resultado.maximo, 0);
    assert.equal(resultado.muestras, 0);
});

test('ML-01 da más peso a la semana reciente', () => {
    const creciente = pronosticarFranja([5, 5, 5, 20]);
    const decreciente = pronosticarFranja([20, 5, 5, 5]);

    assert.ok(creciente.esperado > decreciente.esperado);
});
