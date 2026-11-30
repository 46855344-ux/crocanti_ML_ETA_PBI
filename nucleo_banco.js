'use strict';

/**
 * Simulación del núcleo del Banco Andino.
 *
 * La app Repartidor nunca cambia el estado del pago por sí sola: solicita
 * la verificación a la API y esta consulta el núcleo bancario. Solo cuando
 * el núcleo devuelve un abono confirmado se actualiza la fila de `pagos`.
 *
 * En un entorno real esta función se reemplazaría por la llamada al core
 * bancario o por la validación de su webhook firmado.
 */
function confirmarAbono(pago, opciones = {}) {
    if (!pago || !pago.referencia) {
        return {
            confirmado: false,
            codigo: 'REFERENCIA_INVALIDA',
            mensaje: 'El pago no tiene una referencia bancaria válida'
        };
    }

    const ahora = opciones.ahora ? new Date(opciones.ahora) : new Date();
    if (Number.isNaN(ahora.getTime())) {
        return {
            confirmado: false,
            codigo: 'RELOJ_INVALIDO',
            mensaje: 'No se pudo validar la fecha del abono'
        };
    }

    if (pago.estado === 'CONFIRMADO' && pago.nro_operacion_banco) {
        return {
            confirmado: true,
            yaConfirmado: true,
            banco: 'BANCO_ANDINO',
            nroOperacionBanco: pago.nro_operacion_banco,
            confirmadoEn: pago.confirmado_en || ahora.toISOString()
        };
    }

    if (pago.expira_en) {
        const expira = new Date(pago.expira_en);
        if (!Number.isNaN(expira.getTime()) && expira.getTime() < ahora.getTime()) {
            return {
                confirmado: false,
                codigo: 'QR_VENCIDO',
                mensaje: 'El QR de cobro ya venció. Genera uno nuevo.'
            };
        }
    }

    const monto = Number(pago.monto);
    if (!Number.isFinite(monto) || monto <= 0) {
        return {
            confirmado: false,
            codigo: 'MONTO_INVALIDO',
            mensaje: 'El monto del abono no es válido'
        };
    }

    const sufijo = Math.random().toString(36).slice(2, 8).toUpperCase();
    const nroOperacionBanco = `BA-${ahora.getTime().toString(36).toUpperCase()}-${sufijo}`;

    return {
        confirmado: true,
        banco: 'BANCO_ANDINO',
        nroOperacionBanco,
        confirmadoEn: ahora.toISOString()
    };
}

module.exports = { confirmarAbono };
