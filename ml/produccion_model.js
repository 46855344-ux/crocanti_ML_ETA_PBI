'use strict';

/**
 * Modelo de pronóstico de producción para las franjas de pollo.
 *
 * ML-01 simplificado: combina las ventas históricas del mismo día de la
 * semana con mayor peso para las semanas recientes y calcula una banda de
 * confianza a partir de la desviación estándar de la serie.
 *
 * En producción este módulo puede reemplazarse por la inferencia de un
 * modelo entrenado, manteniendo el mismo contrato {esperado, minimo, maximo}.
 */
const MODELO = 'ml_produccion_v1';
const Z_80 = 1.2816;

function pronosticarFranja(valores, opciones = {}) {
    const serie = (Array.isArray(valores) ? valores : [])
        .map((valor) => Number(valor))
        .filter((valor) => Number.isFinite(valor) && valor >= 0);

    if (serie.length === 0) {
        return {
            esperado: 0,
            minimo: 0,
            maximo: 0,
            muestras: 0,
            confianzaPct: 0,
            modelo: MODELO
        };
    }

    // Peso creciente: la semana más reciente influye más en la preparación.
    let sumaPesos = 0;
    let sumaPonderada = 0;
    serie.forEach((valor, indice) => {
        const peso = indice + 1;
        sumaPesos += peso;
        sumaPonderada += valor * peso;
    });
    const promedioPonderado = sumaPonderada / sumaPesos;

    const promedioSimple = serie.reduce((a, b) => a + b, 0) / serie.length;
    const varianza = serie.reduce(
        (acumulado, valor) => acumulado + Math.pow(valor - promedioSimple, 2),
        0
    ) / serie.length;
    const desviacion = Math.sqrt(varianza);
    const margen = Math.max(1, Math.round(Z_80 * desviacion));
    const esperado = Math.max(0, Math.round(promedioPonderado));

    const minimo = Math.max(0, esperado - margen);
    const maximo = esperado + margen;
    const confianzaPct = serie.length >= 4
        ? 80
        : Math.min(75, 40 + serie.length * 10);

    return {
        esperado,
        minimo,
        maximo,
        muestras: serie.length,
        confianzaPct,
        modelo: opciones.modelo || MODELO
    };
}

module.exports = {
    MODELO,
    pronosticarFranja
};
