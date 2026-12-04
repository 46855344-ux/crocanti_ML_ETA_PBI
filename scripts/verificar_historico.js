'use strict';

// Verificación rápida de la simulación cargada en Neon.
// Uso: npm.cmd run verificar-historico

const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function main() {
    const usarHistorico = process.argv.includes('--historico');
    const url = usarHistorico
        ? process.env.DATABASE_URL_HISTORICO
        : process.env.DATABASE_URL;

    if (!url) {
        throw new Error(
            usarHistorico
                ? 'DATABASE_URL_HISTORICO no está definido en .env'
                : 'DATABASE_URL no está definido en .env'
        );
    }
    const pool = new Pool({
        connectionString: url,
        ssl: { rejectUnauthorized: false }
    });
    try {
        const base = await pool.query('SELECT current_database() AS base');
        console.log(`Base verificada: ${base.rows[0].base}${usarHistorico ? ' (histórica)' : ''}`);

        const origenes = await pool.query(`
            SELECT origen_datos, COUNT(*)::int AS pedidos,
                   COALESCE(SUM(total), 0)::numeric(14,2) AS total
            FROM pedidos
            GROUP BY origen_datos
            ORDER BY origen_datos
        `);
        console.log('\nPedidos por origen:');
        console.table(origenes.rows);

        const simulaciones = await pool.query('SELECT * FROM vw_bi_simulaciones ORDER BY id');
        console.log('Simulaciones:');
        console.table(simulaciones.rows.map((s) => ({
            id: s.id,
            nombre: s.nombre,
            desde: s.desde,
            hasta: s.hasta,
            generados: s.pedidos_generados,
            cargados: s.pedidos_cargados,
            ventas: s.ventas_cargadas
        })));

        const vistas = await pool.query(`
            SELECT 'vw_bi_pedidos' AS vista, COUNT(*)::int AS filas FROM vw_bi_pedidos
            UNION ALL SELECT 'vw_bi_detalle', COUNT(*)::int FROM vw_bi_detalle
            UNION ALL SELECT 'vw_bi_eta', COUNT(*)::int FROM vw_bi_eta
            UNION ALL SELECT 'vw_bi_ventas_diarias', COUNT(*)::int FROM vw_bi_ventas_diarias
            UNION ALL SELECT 'vw_bi_ventas_diarias_origen', COUNT(*)::int FROM vw_bi_ventas_diarias_origen
        `);
        console.log('Vistas Power BI:');
        console.table(vistas.rows);

        const eta = await pool.query(`
            SELECT
                ROUND(AVG(error_absoluto)::numeric, 2) AS error_absoluto_promedio,
                COUNT(*)::int AS pedidos_con_entrega
            FROM vw_bi_eta
            WHERE modelo_eta IS NOT NULL
        `);
        console.log('ETA:');
        console.table(eta.rows);

        const tablas = await pool.query(`
            SELECT 'usuarios' AS tabla, COUNT(*)::int AS filas FROM usuarios
            UNION ALL SELECT 'productos', COUNT(*)::int FROM productos
            UNION ALL SELECT 'pedidos', COUNT(*)::int FROM pedidos
            UNION ALL SELECT 'detalle_pedido', COUNT(*)::int FROM detalle_pedido
            UNION ALL SELECT 'pagos', COUNT(*)::int FROM pagos
            UNION ALL SELECT 'eventos_pedido', COUNT(*)::int FROM eventos_pedido
            UNION ALL SELECT 'repartidores', COUNT(*)::int FROM repartidores
            UNION ALL SELECT 'eta_predicciones', COUNT(*)::int FROM eta_predicciones
            UNION ALL SELECT 'simulaciones_datos', COUNT(*)::int FROM simulaciones_datos
        `);
        console.log('Tablas:');
        console.table(tablas.rows);
    } finally {
        await pool.end();
    }
}

main().catch((error) => {
    console.error(`❌ ${error.message}`);
    process.exitCode = 1;
});
