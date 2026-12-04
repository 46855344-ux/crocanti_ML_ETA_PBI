'use strict';

// ============================================================
// PREPARAR BASE HISTÓRICA SEPARADA
// ------------------------------------------------------------
// Aplica el esquema completo (001–015) en la base apuntada por
// DATABASE_URL_HISTORICO. No toca la base operativa de Render.
//
// Uso:
//   1. En Neon SQL Editor: CREATE DATABASE crocanti_historico;
//   2. Agrega DATABASE_URL_HISTORICO=... en .env
//   3. npm.cmd run preparar-historico
//   4. npm.cmd run cargar-historico -- --cargar --historico
// ============================================================

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const SQL_DIR = path.join(__dirname, '..', 'sql');
const ARCHIVOS = [
    '001_sync_neon.sql',
    '002_dedupe_productos.sql',
    '003_repartidor_pagos_cocina.sql',
    '004_seguridad_usuarios.sql',
    '005_caja_credito.sql',
    '006_produccion.sql',
    '007_calificaciones.sql',
    '008_mapa_eta.sql',
    '009_catalogo_inicial.sql',
    '010_eta_predicciones.sql',
    '011_powerbi_views.sql',
    '012_credito_cuotas.sql',
    '013_ml_produccion_powerbi.sql',
    '014_ml_powerbi.sql',
    '015_datos_simulados.sql'
];

async function main() {
    const url = process.env.DATABASE_URL_HISTORICO;
    if (!url) {
        throw new Error(
            'Define DATABASE_URL_HISTORICO en crocanti-backend/.env. ' +
            'Debe apuntar a la base nueva (por ejemplo, crocanti_historico).'
        );
    }

    const pool = new Pool({
        connectionString: url,
        ssl: { rejectUnauthorized: false }
    });
    const client = await pool.connect();
    try {
        const base = await client.query('SELECT current_database() AS base');
        console.log(`Base histórica: ${base.rows[0].base}`);
        console.log('Aplicando esquema 001–015...\n');

        for (const archivo of ARCHIVOS) {
            const ruta = path.join(SQL_DIR, archivo);
            if (!fs.existsSync(ruta)) {
                throw new Error(`No existe ${ruta}`);
            }
            const sql = fs.readFileSync(ruta, 'utf8');
            await client.query(sql);
            console.log(`✅ ${archivo}`);
        }

        const conteos = await client.query(`
            SELECT
                (SELECT COUNT(*) FROM productos)::int AS productos,
                (SELECT COUNT(*) FROM tiendas)::int AS tiendas,
                (SELECT COUNT(*) FROM pedidos)::int AS pedidos
        `);
        console.log('\nBase preparada:');
        console.table(conteos.rows);
        console.log('Siguiente paso:');
        console.log('  npm.cmd run cargar-historico -- --cargar --historico');
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error(`\n❌ ${error.message}`);
    process.exitCode = 1;
});
