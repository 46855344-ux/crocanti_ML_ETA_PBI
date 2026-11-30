'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { confirmarAbono } = require('../nucleo_banco');

test('confirma un abono vigente y devuelve el número de operación del banco', () => {
    const resultado = confirmarAbono({
        referencia: 'QR-5-ABC',
        monto: '25.50',
        estado: 'QR_GENERADO',
        expira_en: '2099-12-31T23:59:59.000Z'
    });

    assert.equal(resultado.confirmado, true);
    assert.equal(resultado.banco, 'BANCO_ANDINO');
    assert.match(resultado.nroOperacionBanco, /^BA-/);
});

test('rechaza un QR vencido', () => {
    const resultado = confirmarAbono({
        referencia: 'QR-5-ABC',
        monto: '25.50',
        estado: 'QR_GENERADO',
        expira_en: '2020-01-01T00:00:00.000Z'
    });

    assert.equal(resultado.confirmado, false);
    assert.equal(resultado.codigo, 'QR_VENCIDO');
});

test('rechaza un monto inválido', () => {
    const resultado = confirmarAbono({
        referencia: 'QR-5-ABC',
        monto: 0,
        estado: 'QR_GENERADO'
    });

    assert.equal(resultado.confirmado, false);
    assert.equal(resultado.codigo, 'MONTO_INVALIDO');
});

test('un pago ya confirmado se devuelve sin generar otra operación', () => {
    const resultado = confirmarAbono({
        referencia: 'QR-5-ABC',
        monto: '25.50',
        estado: 'CONFIRMADO',
        nro_operacion_banco: 'BA-EXISTENTE',
        confirmado_en: '2026-11-20T10:00:00.000Z'
    });

    assert.equal(resultado.confirmado, true);
    assert.equal(resultado.yaConfirmado, true);
    assert.equal(resultado.nroOperacionBanco, 'BA-EXISTENTE');
});
