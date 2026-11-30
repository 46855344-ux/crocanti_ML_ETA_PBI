'use strict';

// ============================================================
// PRUEBA DE CONEXIÓN A NEON POSTGRESQL
// ------------------------------------------------------------
// Uso:
//   npm run probar-conexion
//   node scripts/probar_conexion.js
//
// Lee DATABASE_URL desde .env, conecta, ejecuta consultas de
// lectura y avisa si falta alguna tabla de las migraciones.
// ============================================================

require('dotenv').config();

const { Client } = require('pg');

const TABLAS_ESPERADAS = [
    'productos',
    'pedidos',
    'usuarios',
    'sync_operaciones',
    'pagos',
    'repartidores',
    'tiendas'
];

async function main() {
    if (!process.env.DATABASE_URL) {
        throw new Error(
            'DATABASE_URL no está definido. Copia .env.example a .env y pega la cadena de Neon.'
        );
    }

    const url = new URL(process.env.DATABASE_URL);
    const host = url.hostname;
    // Se quita sslmode del URL para evitar el aviso de pg; el SSL se
    // configura explícitamente abajo.
    url.searchParams.delete('sslmode');

    const client = new Client({
        connectionString: url.toString(),
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 15000
    });

    await client.connect();

    try {
        const info = await client.query(`
            SELECT NOW() AS ahora,
                   current_database() AS base,
                   current_user AS usuario
        `);
        const fila = info.rows[0];

        console.log('✅ Conexión a Neon correcta');
        console.log(`   Host:   ${host}`);
        console.log(`   Base:   ${fila.base}`);
        console.log(`   Usuario: ${fila.usuario}`);
        console.log(`   Hora del servidor: ${new Date(fila.ahora).toISOString()}`);

        const tablas = await client.query(`
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
            ORDER BY table_name
        `);
        const presentes = new Set(tablas.rows.map((filaTabla) => filaTabla.table_name));
        const faltantes = TABLAS_ESPERADAS.filter((tabla) => !presentes.has(tabla));

        console.log(`   Tablas públicas: ${presentes.size}`);

        if (faltantes.length > 0) {
            console.log(`⚠️  Faltan tablas: ${faltantes.join(', ')}`);
            console.log('   Aplica las migraciones de sql/ en orden (001 a 013).');
        } else {
            const productos = await client.query('SELECT count(*)::int AS n FROM productos');
            console.log(`   Productos: ${productos.rows[0].n}`);
            console.log('✅ La base tiene las tablas principales.');
        }
    } finally {
        await client.end();
    }
}

main().catch((error) => {
    console.error(`❌ Error de conexión a Neon: ${error.message}`);
    console.error(
        'Revisa DATABASE_URL en .env, que el proyecto de Neon esté activo y que la clave sea correcta.'
    );
    process.exitCode = 1;
});
