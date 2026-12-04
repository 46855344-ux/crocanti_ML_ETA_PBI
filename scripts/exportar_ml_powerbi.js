'use strict';

// ============================================================
// EXPORTAR MODELOS ML A NEON PARA POWER BI
// ------------------------------------------------------------
// Lee ml/modelos_excel/metricas_modelos.json (generado por
// entrenar_modelos_excel.py o por el notebook de Colab) y carga:
//   ml_modelos, ml_metricas y ml_importancias.
//
// Uso:
//   npm run exportar-ml
//
// Requiere haber aplicado sql/014_ml_powerbi.sql.
// ============================================================

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Pool } = require('pg');

const RUTA_METRICAS = path.join(
    __dirname, '..', 'ml', 'modelos_excel', 'metricas_modelos.json'
);

// Métricas que se exponen como filas en ml_metricas.
// La izquierda es el nombre del JSON; la derecha, el nombre canónico.
const MAPA_METRICAS = {
    eta: {
        mae_modelo: 'mae',
        rmse_modelo: 'rmse',
        r2_modelo: 'r2',
        mae_heuristico: 'baseline_mae',
        mejora_mae_porcentaje: 'mejora_mae_porcentaje',
        cobertura_intervalo_actual: 'cobertura_intervalo_actual',
        cobertura_intervalo_calibrado: 'cobertura_intervalo',
        ancho_medio_intervalo_calibrado: 'ancho_intervalo',
        sigma_residual_oob: 'sigma_residual',
        n_entrenamiento: 'n_entrenamiento',
        n_prueba: 'n_prueba'
    },
    demanda: {
        mae_modelo: 'mae',
        rmse_modelo: 'rmse',
        r2_modelo: 'r2',
        mae_baseline_esperado: 'baseline_mae',
        mejora_mae_porcentaje: 'mejora_mae_porcentaje',
        n_entrenamiento: 'n_entrenamiento',
        n_prueba: 'n_prueba'
    },
    ventas: {
        mae_modelo: 'mae',
        rmse_modelo: 'rmse',
        r2_modelo: 'r2',
        mape_modelo: 'mape',
        mae_mejor_baseline: 'baseline_mae',
        mejora_mae_porcentaje: 'mejora_mae_porcentaje',
        n_entrenamiento: 'n_entrenamiento',
        n_prueba: 'n_prueba'
    },
    churn: {
        auc: 'auc',
        accuracy: 'accuracy',
        precision: 'precision',
        recall: 'recall',
        f1: 'f1',
        n_entrenamiento: 'n_entrenamiento',
        n_prueba: 'n_prueba'
    },
    credito_aprobado: {
        auc: 'auc',
        accuracy: 'accuracy',
        precision: 'precision',
        recall: 'recall',
        f1: 'f1',
        n_entrenamiento: 'n_entrenamiento',
        n_prueba: 'n_prueba'
    },
    credito_mora: {
        auc: 'auc',
        accuracy: 'accuracy',
        precision: 'precision',
        recall: 'recall',
        f1: 'f1',
        n_total: 'n_total'
    }
};

function numero(valor) {
    return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

function cargarModelos(datos) {
    const credito = datos.credito || {};
    const definiciones = [
        {
            key: 'eta',
            nombre: 'ETA de entrega',
            seccion: datos.eta,
            resumen: (datos.resumen || {}).eta,
            conjunto: 'prueba'
        },
        {
            key: 'demanda',
            nombre: 'Demanda por franja',
            seccion: datos.demanda,
            resumen: (datos.resumen || {}).demanda,
            conjunto: 'prueba'
        },
        {
            key: 'ventas',
            nombre: 'Ventas diarias',
            seccion: datos.ventas,
            resumen: (datos.resumen || {}).ventas,
            conjunto: 'prueba'
        },
        {
            key: 'churn',
            nombre: 'Churn de clientes',
            seccion: datos.churn,
            resumen: (datos.resumen || {}).churn,
            conjunto: 'prueba'
        },
        {
            key: 'credito_aprobado',
            nombre: 'Crédito aprobado',
            seccion: credito.aprobado,
            resumen: (datos.resumen || {}).credito_aprobado,
            conjunto: 'prueba'
        },
        {
            key: 'credito_mora',
            nombre: 'Crédito mora',
            seccion: credito.mora,
            resumen: (datos.resumen || {}).credito_mora,
            conjunto: 'oof'
        }
    ];

    return definiciones.filter((d) => d.seccion && d.seccion.metricas);
}

async function main() {
    if (!fs.existsSync(RUTA_METRICAS)) {
        throw new Error(
            `No existe ${RUTA_METRICAS}. Ejecuta primero "npm run entrenar-modelos-excel" ` +
            'o descarga los artefactos del notebook de Colab.'
        );
    }
    if (!process.env.DATABASE_URL) {
        throw new Error('Falta DATABASE_URL en crocanti-backend/.env');
    }

    const datos = JSON.parse(fs.readFileSync(RUTA_METRICAS, 'utf8'));
    const runId = `${datos.version || 'modelos_excel'}::${datos.generado_en || ''}`;
    const shaExcel = datos.reproducibilidad
        && datos.reproducibilidad.excel
        && datos.reproducibilidad.excel.sha256;

    const modelos = cargarModelos(datos);
    const filasModelos = [];
    const filasMetricas = [];
    const filasImportancias = [];

    for (const definicion of modelos) {
        const seccion = definicion.seccion;
        const resumen = definicion.resumen || {};
        const principalRaw = resumen.metrica_principal
            || (resumen.mae !== undefined ? 'mae' : 'auc');
        // El resumen de mora usa "auc_oof" como etiqueta, pero el valor
        // numérico está en la clave "auc".
        const principal = principalRaw === 'auc_oof' ? 'auc' : principalRaw;

        filasModelos.push({
            key: definicion.key,
            nombre: definicion.nombre,
            version: seccion.version || null,
            algoritmo: seccion.algoritmo || null,
            target: seccion.target || null,
            dataset: seccion.dataset || datos.dataset || null,
            principal,
            valorPrincipal: numero(resumen[principal]),
            metricas: seccion.metricas || {},
            hiperparametros: seccion.hiperparametros || {},
            entrenadoEn: seccion.entrenado_en || null
        });

        const mapa = MAPA_METRICAS[definicion.key] || {};
        for (const [origen, destino] of Object.entries(mapa)) {
            const valor = numero(seccion.metricas[origen]);
            if (valor !== null) {
                filasMetricas.push({
                    key: definicion.key,
                    metrica: destino,
                    valor,
                    conjunto: definicion.conjunto
                });
            }
        }

        for (const [feature, valor] of Object.entries(seccion.importancia_features || {})) {
            const importancia = numero(valor);
            if (importancia !== null) {
                filasImportancias.push({ key: definicion.key, feature, importancia });
            }
        }
    }

    if (!filasModelos.length) {
        throw new Error('El JSON no contiene secciones de modelos reconocibles.');
    }

    const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false }
    });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Recarga completa: Power BI siempre ve el último entrenamiento.
        await client.query(
            'TRUNCATE ml_importancias, ml_metricas, ml_modelos RESTART IDENTITY CASCADE'
        );

        for (const m of filasModelos) {
            await client.query(
                `INSERT INTO ml_modelos
                    (modelo_key, nombre, version, algoritmo, target, dataset,
                     metrica_principal, valor_principal, metricas, hiperparametros,
                     entrenado_en, excel_sha256, run_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb,
                         $11::timestamptz, $12, $13)`,
                [
                    m.key, m.nombre, m.version, m.algoritmo, m.target, m.dataset,
                    m.principal, m.valorPrincipal,
                    JSON.stringify(m.metricas), JSON.stringify(m.hiperparametros),
                    m.entrenadoEn, shaExcel, runId
                ]
            );
        }

        for (const x of filasMetricas) {
            await client.query(
                `INSERT INTO ml_metricas (modelo_key, metrica, valor, conjunto, run_id)
                 VALUES ($1, $2, $3, $4, $5)`,
                [x.key, x.metrica, x.valor, x.conjunto, runId]
            );
        }

        for (const i of filasImportancias) {
            await client.query(
                `INSERT INTO ml_importancias (modelo_key, feature, importancia, run_id)
                 VALUES ($1, $2, $3, $4)`,
                [i.key, i.feature, i.importancia, runId]
            );
        }

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        client.release();
    }

    const resumen = await pool.query(
        `SELECT
            (SELECT COUNT(*)::int FROM ml_modelos) AS modelos,
            (SELECT COUNT(*)::int FROM ml_metricas) AS metricas,
            (SELECT COUNT(*)::int FROM ml_importancias) AS importancias`
    );
    const conteo = resumen.rows[0];

    console.log('Modelos ML exportados a Neon');
    console.log(`  ml_modelos:       ${conteo.modelos}`);
    console.log(`  ml_metricas:      ${conteo.metricas}`);
    console.log(`  ml_importancias:  ${conteo.importancias}`);
    console.log(`  run_id:           ${runId}`);
    console.log('\nModelos y métrica principal:');
    console.table(filasModelos.map((m) => ({
        modelo: m.key,
        version: m.version,
        metrica: m.principal,
        valor: m.valorPrincipal
    })));

    await pool.end();
}

main().catch((error) => {
    console.error('Error al exportar modelos ML:', error.message);
    process.exit(1);
});
