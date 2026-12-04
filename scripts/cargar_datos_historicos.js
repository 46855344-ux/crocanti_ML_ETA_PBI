'use strict';

// ============================================================
// CARGA DEL HISTÓRICO SIMULADO A NEON
// ------------------------------------------------------------
// Lee los CSV de powerbi/datos/historico/ y los carga en las
// tablas reales, siempre marcados con:
//   pedidos.origen_datos = 'SIMULADO'
//   pedidos.simulacion_id = <id de simulaciones_datos>
//
// Por defecto SOLO VALIDA. Para escribir en Neon:
//   npm.cmd run cargar-historico -- --cargar
//
// Borrar una simulación completa:
//   npm.cmd run cargar-historico -- --borrar 3
//
// La carga es idempotente: los UUID son deterministas y los
// INSERT usan ON CONFLICT. Reejecutar no duplica pedidos.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const { parsearCsv } = require('./lib/csv');
require('dotenv').config();

const DIR_POR_DEFECTO = path.join(
    __dirname, '..', '..', 'powerbi', 'datos', 'historico'
);

const ESTADOS_VALIDOS = new Set([
    'ENTREGADO', 'ENTREGADO_PAGADO', 'CANCELADO', 'NO_ENTREGADO'
]);

function parsearArgumentos() {
    const args = process.argv.slice(2);
    const opciones = {
        dir: DIR_POR_DEFECTO,
        cargar: false,
        borrar: null,
        lote: 500,
        simulacion: null,
        historico: false
    };
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === '--cargar') opciones.cargar = true;
        else if (arg === '--historico') opciones.historico = true;
        else if (arg === '--dir') opciones.dir = path.resolve(args[++i]);
        else if (arg === '--borrar') opciones.borrar = Number(args[++i]);
        else if (arg === '--lote') opciones.lote = Math.max(50, Number(args[++i]) || 500);
        else if (arg === '--simulacion') opciones.simulacion = args[++i];
        else if (arg === '--ayuda' || arg === '-h') {
            console.log('Uso: node scripts/cargar_datos_historicos.js [opciones]');
            console.log('  --cargar              Escribe en Neon (sin esto solo valida)');
            console.log('  --historico           Usa DATABASE_URL_HISTORICO en vez de DATABASE_URL');
            console.log('  --dir <ruta>          Carpeta de CSV (powerbi/datos/historico)');
            console.log('  --lote <n>            Filas por INSERT (500 por defecto)');
            console.log('  --simulacion <nombre> Nombre lógico de la simulación');
            console.log('  --borrar <id>         Borra pedidos y registro de esa simulación');
            process.exit(0);
        } else {
            throw new Error(`Opción desconocida: ${arg}`);
        }
    }
    if (opciones.borrar !== null && (!Number.isInteger(opciones.borrar) || opciones.borrar <= 0)) {
        throw new Error('--borrar requiere un id entero positivo.');
    }
    return opciones;
}

function leerCsv(dir, nombre) {
    const ruta = path.join(dir, nombre);
    if (!fs.existsSync(ruta)) {
        throw new Error(`Falta el archivo: ${ruta}. Ejecuta npm.cmd run generar-historico.`);
    }
    return parsearCsv(fs.readFileSync(ruta, 'utf8'));
}

function leerJson(dir, nombre) {
    return JSON.parse(fs.readFileSync(path.join(dir, nombre), 'utf8'));
}

function numero(valor, defecto = 0) {
    const n = Number(valor);
    return Number.isFinite(n) ? n : defecto;
}

function nuloSiVacio(valor) {
    return valor === undefined || valor === null || valor === '' ? null : valor;
}

function uuid5(nombre) {
    const hash = crypto.createHash('sha1').update(nombre).digest();
    hash[6] = (hash[6] & 0x0f) | 0x50;
    hash[8] = (hash[8] & 0x3f) | 0x80;
    const hex = hash.subarray(0, 16).toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function insertarLote(client, tabla, columnas, filas, conflicto = '', tamano = 500) {
    let insertadas = 0;
    for (let inicio = 0; inicio < filas.length; inicio += tamano) {
        const lote = filas.slice(inicio, inicio + tamano);
        const valores = [];
        const grupos = lote.map((fila) => {
            const marcadores = fila.map((valor) => {
                valores.push(valor);
                return `$${valores.length}`;
            });
            return `(${marcadores.join(', ')})`;
        });
        const sql = `INSERT INTO ${tabla} (${columnas.join(', ')})\nVALUES ${grupos.join(', ')}\n${conflicto}`;
        const resultado = await client.query(sql, valores);
        insertadas += resultado.rowCount || 0;
        process.stdout.write(`\r  ${tabla}: ${Math.min(inicio + lote.length, filas.length)}/${filas.length}`);
    }
    process.stdout.write('\n');
    return insertadas;
}

function validar(meta, pedidos, detalles, eventos, pagos, etas, clientes, repartidores) {
    const errores = [];
    if (meta.origen_datos !== 'SIMULADO') {
        errores.push('La metadata no está marcada como SIMULADO.');
    }
    if (pedidos.length !== meta.pedidos) {
        errores.push(`Pedidos CSV (${pedidos.length}) != metadata (${meta.pedidos}).`);
    }
    if (detalles.length !== meta.detalles) {
        errores.push(`Detalle CSV (${detalles.length}) != metadata (${meta.detalles}).`);
    }
    if (eventos.length !== meta.eventos) {
        errores.push(`Eventos CSV (${eventos.length}) != metadata (${meta.eventos}).`);
    }
    if (pagos.length !== meta.pagos) {
        errores.push(`Pagos CSV (${pagos.length}) != metadata (${meta.pagos}).`);
    }
    if (etas.length !== meta.eta_predicciones) {
        errores.push(`ETA CSV (${etas.length}) != metadata (${meta.eta_predicciones}).`);
    }

    const ids = new Set();
    const uuids = new Set();
    const sumaDetalle = new Map();
    for (const p of pedidos) {
        if (ids.has(p.pedido_id)) errores.push(`pedido_id repetido: ${p.pedido_id}`);
        ids.add(p.pedido_id);
        if (uuids.has(p.uuid_operation)) errores.push(`uuid repetido: ${p.uuid_operation}`);
        uuids.add(p.uuid_operation);
        if (p.origen_datos !== 'SIMULADO') {
            errores.push(`Pedido ${p.pedido_id} sin origen SIMULADO.`);
        }
        if (!ESTADOS_VALIDOS.has(p.estado)) {
            errores.push(`Pedido ${p.pedido_id} con estado accionable/no histórico: ${p.estado}`);
        }
    }
    for (const d of detalles) {
        if (!ids.has(d.pedido_id)) {
            errores.push(`Detalle ${d.detalle_id} apunta a pedido inexistente ${d.pedido_id}.`);
        }
        sumaDetalle.set(d.pedido_id, (sumaDetalle.get(d.pedido_id) || 0) + numero(d.subtotal));
    }
    if (errores.length > 80) errores.length = 80;

    let descuadres = 0;
    for (const p of pedidos) {
        const suma = Number((sumaDetalle.get(p.pedido_id) || 0).toFixed(2));
        const esperado = Number((numero(p.total) - numero(p.costo_delivery)).toFixed(2));
        if (Math.abs(suma - esperado) > 0.02) {
            descuadres += 1;
            if (descuadres <= 5) {
                errores.push(`Pedido ${p.pedido_id}: detalle ${suma} != total-delivery ${esperado}.`);
            }
        }
    }
    if (descuadres > 5) errores.push(`... y ${descuadres - 5} pedidos más con descuadre.`);

    if (errores.length) {
        throw new Error(`Validación fallida:\n - ${errores.join('\n - ')}`);
    }
    return {
        pedidos: pedidos.length,
        detalles: detalles.length,
        eventos: eventos.length,
        pagos: pagos.length,
        etas: etas.length,
        clientes: clientes.length,
        repartidores: repartidores.length
    };
}

async function borrarSimulacion(client, id) {
    const antes = await client.query('SELECT nombre FROM simulaciones_datos WHERE id = $1', [id]);
    if (!antes.rows.length) {
        throw new Error(`No existe la simulación con id ${id}.`);
    }
    const borrados = await client.query('DELETE FROM pedidos WHERE simulacion_id = $1', [id]);
    await client.query('DELETE FROM simulaciones_datos WHERE id = $1', [id]);
    console.log(`✅ Simulación ${id} (${antes.rows[0].nombre}) eliminada.`);
    console.log(`   Pedidos borrados: ${borrados.rowCount}. El detalle, pagos y eventos se borraron en cascada.`);
    console.log('   Los usuarios simulados se conservan para no romper otros registros.');
}

async function cargar(client, opciones, meta, pedidos, detalles, eventos, pagos, etas,
                      clientes, repartidores) {
    const nombre = opciones.simulacion || meta.nombre;

    const simulacion = await client.query(`
        INSERT INTO simulaciones_datos
            (nombre, semilla, desde, hasta, pedidos_generados, ventas_totales, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (nombre) DO UPDATE SET
            semilla = EXCLUDED.semilla,
            desde = EXCLUDED.desde,
            hasta = EXCLUDED.hasta,
            pedidos_generados = EXCLUDED.pedidos_generados,
            ventas_totales = EXCLUDED.ventas_totales,
            metadata = EXCLUDED.metadata,
            actualizado_en = NOW()
        RETURNING id
    `, [
        nombre, meta.semilla, meta.desde, meta.hasta, meta.pedidos,
        meta.ventas_totales, JSON.stringify(meta)
    ]);
    const simulacionId = simulacion.rows[0].id;
    console.log(`Simulación: ${nombre} (id ${simulacionId})`);

    // 1) Clientes simulados (sin acceso: clave inválida).
    const filasClientes = clientes.map((c) => [
        c.nombre, c.correo, '!sin-acceso!', 'cliente', c.telefono || null
    ]);
    const usuariosClientes = await insertarLote(
        client, 'usuarios',
        ['nombre', 'correo', 'clave', 'rol', 'telefono'],
        filasClientes,
        'ON CONFLICT (correo) DO UPDATE SET nombre = EXCLUDED.nombre, telefono = EXCLUDED.telefono',
        opciones.lote
    );
    const idPorCorreo = new Map();
    for (const fila of filasClientes) {
        // Se consulta en bloque al final; aquí solo se prepara el mapa.
        idPorCorreo.set(fila[1], null);
    }
    const correos = [...idPorCorreo.keys()];
    const consultaUsuarios = await client.query(
        'SELECT id, lower(correo) AS correo FROM usuarios WHERE lower(correo) = ANY($1::text[])',
        [correos.map((c) => c.toLowerCase())]
    );
    for (const fila of consultaUsuarios.rows) {
        idPorCorreo.set(fila.correo, fila.id);
    }
    console.log(`  Usuarios cliente: ${usuariosClientes} insertados/actualizados`);

    // 2) Repartidores simulados.
    const filasRepartidoresUsuarios = repartidores.map((r) => [
        r.nombre, r.correo, '!sin-acceso!', 'repartidor', r.telefono || null
    ]);
    await insertarLote(
        client, 'usuarios',
        ['nombre', 'correo', 'clave', 'rol', 'telefono'],
        filasRepartidoresUsuarios,
        'ON CONFLICT (correo) DO UPDATE SET nombre = EXCLUDED.nombre, telefono = EXCLUDED.telefono',
        opciones.lote
    );
    const consultaRepartidores = await client.query(
        'SELECT id, lower(correo) AS correo FROM usuarios WHERE lower(correo) = ANY($1::text[])',
        [repartidores.map((r) => r.correo.toLowerCase())]
    );
    const idPorCorreoRepartidor = new Map();
    for (const fila of consultaRepartidores.rows) idPorCorreoRepartidor.set(fila.correo, fila.id);
    const filasRepartidores = repartidores.map((r) => [
        idPorCorreoRepartidor.get(r.correo.toLowerCase()), false, true
    ]).filter((f) => f[0]);
    await insertarLote(
        client, 'repartidores',
        ['usuario_id', 'turno_activo', 'disponible'],
        filasRepartidores,
        'ON CONFLICT (usuario_id) DO NOTHING',
        opciones.lote
    );

    // 3) Catálogo y tiendas: se exige que existan, no se inventan.
    const productosDb = await client.query(
        'SELECT id, lower(trim(nombre)) AS nombre FROM productos'
    );
    const idPorProducto = new Map(productosDb.rows.map((p) => [p.nombre, p.id]));
    const tiendasDb = await client.query(
        'SELECT id, lower(trim(nombre)) AS nombre FROM tiendas'
    );
    const idPorTienda = new Map(tiendasDb.rows.map((t) => [t.nombre, t.id]));

    const faltantesProducto = new Set();
    const faltantesTienda = new Set();
    for (const d of detalles) {
        if (!idPorProducto.has(d.producto.toLowerCase().trim())) faltantesProducto.add(d.producto);
    }
    for (const p of pedidos) {
        if (!idPorTienda.has(p.tienda.toLowerCase().trim())) faltantesTienda.add(p.tienda);
    }
    if (faltantesProducto.size) {
        throw new Error(
            `Productos no encontrados: ${[...faltantesProducto].join(', ')}. ` +
            'Ejecuta npm.cmd run seed-catalogo antes de cargar.'
        );
    }
    if (faltantesTienda.size) {
        throw new Error(
            `Tiendas no encontradas: ${[...faltantesTienda].join(', ')}. ` +
            'Aplica sql/001_sync_neon.sql antes de cargar.'
        );
    }

    // 4) Pedidos.
    const filasPedidos = pedidos.map((p) => [
        p.numero_orden,
        numero(p.total),
        p.tienda,
        p.tipo_pago,
        p.codigo_operacion || '',
        p.direccion_entrega || '',
        p.estado,
        p.fecha,
        p.uuid_operation,
        idPorCorreo.get(p.cliente_correo.toLowerCase()) || null,
        idPorTienda.get(p.tienda.toLowerCase().trim()) || null,
        p.tipo_entrega,
        p.repartidor_correo
            ? (idPorCorreoRepartidor.get(p.repartidor_correo.toLowerCase()) || null)
            : null,
        numero(p.costo_delivery),
        p.telefono_entrega || '',
        p.latitud_entrega === '' ? null : numero(p.latitud_entrega, null),
        p.longitud_entrega === '' ? null : numero(p.longitud_entrega, null),
        p.creado_en,
        'SIMULADO',
        simulacionId
    ]);
    const insertadosPedidos = await insertarLote(
        client, 'pedidos',
        ['numero_orden', 'total', 'tienda', 'tipo_pago', 'codigo_operacion',
         'direccion_entrega', 'estado', 'fecha', 'uuid_operation', 'usuario_id',
         'tienda_id', 'tipo_entrega', 'repartidor_id', 'costo_delivery',
         'telefono_entrega', 'latitud_entrega', 'longitud_entrega', 'creado_en',
         'origen_datos', 'simulacion_id'],
        filasPedidos,
        `ON CONFLICT (uuid_operation) DO UPDATE SET
            simulacion_id = EXCLUDED.simulacion_id,
            origen_datos = EXCLUDED.origen_datos`,
        Math.min(opciones.lote, 400)
    );
    console.log(`  Pedidos: ${insertadosPedidos} insertados/actualizados`);

    // 5) Mapa uuid -> id remoto (también para pedidos ya existentes).
    const uuids = pedidos.map((p) => p.uuid_operation);
    const mapaPedidos = new Map();
    for (let i = 0; i < uuids.length; i += 500) {
        const bloque = uuids.slice(i, i + 500);
        const resultado = await client.query(
            'SELECT id, uuid_operation FROM pedidos WHERE uuid_operation = ANY($1::text[])',
            [bloque]
        );
        for (const fila of resultado.rows) mapaPedidos.set(fila.uuid_operation, fila.id);
    }
    const pedidoPorIdLocal = new Map();
    for (const p of pedidos) {
        if (!mapaPedidos.has(p.uuid_operation)) {
            throw new Error(`No se pudo resolver el pedido ${p.numero_orden} después del INSERT.`);
        }
        if (idPorCorreo.get(p.cliente_correo.toLowerCase()) === undefined ||
            idPorCorreo.get(p.cliente_correo.toLowerCase()) === null) {
            throw new Error(`No se encontró el cliente simulado ${p.cliente_correo}.`);
        }
        pedidoPorIdLocal.set(Number(p.pedido_id), p);
    }

    // 6) Detalle, eventos, pagos y ETA.
    const filasDetalle = detalles.map((d) => [
        mapaPedidos.get(pedidoPorIdLocal.get(Number(d.pedido_id)).uuid_operation),
        idPorProducto.get(d.producto.toLowerCase().trim()),
        d.producto,
        numero(d.cantidad),
        numero(d.precio_unitario)
    ]);
    await insertarLote(
        client, 'detalle_pedido',
        ['pedido_id', 'producto_id', 'nombre_producto', 'cantidad', 'precio_unitario'],
        filasDetalle,
        'ON CONFLICT (pedido_id, producto_id) DO NOTHING',
        Math.min(opciones.lote * 2, 1000)
    );

    const filasEventos = eventos.map((e) => {
        const pedido = pedidoPorIdLocal.get(Number(e.pedido_id));
        const pedidoId = mapaPedidos.get(pedido.uuid_operation);
        return [
            uuid5(`evento|${pedido.uuid_operation}|${e.estado}`),
            pedidoId,
            e.estado,
            e.fecha_hora,
            e.nota || ''
        ];
    });
    await insertarLote(
        client, 'eventos_pedido',
        ['uuid_operation', 'pedido_id', 'estado', 'fecha_hora', 'nota'],
        filasEventos,
        'ON CONFLICT (uuid_operation) DO NOTHING',
        Math.min(opciones.lote * 2, 1000)
    );

    const filasPagos = pagos.map((p) => {
        const pedido = pedidoPorIdLocal.get(Number(p.pedido_id));
        return [
            p.uuid_operation,
            mapaPedidos.get(pedido.uuid_operation),
            p.medio,
            numero(p.monto),
            p.referencia,
            p.estado,
            p.creado_en,
            nuloSiVacio(p.confirmado_en)
        ];
    });
    await insertarLote(
        client, 'pagos',
        ['uuid_operation', 'pedido_id', 'medio', 'monto', 'referencia', 'estado',
         'creado_en', 'confirmado_en'],
        filasPagos,
        'ON CONFLICT (uuid_operation) DO NOTHING',
        Math.min(opciones.lote * 2, 1000)
    );

    const filasEtas = etas.map((e) => {
        const pedido = pedidoPorIdLocal.get(Number(e.pedido_id));
        return [
            mapaPedidos.get(pedido.uuid_operation),
            numero(e.eta_minutos),
            numero(e.eta_minimo),
            numero(e.eta_maximo),
            e.modelo,
            numero(e.distancia_km),
            numero(e.carga_cocina),
            numero(e.repartidores_disponibles),
            numero(e.hora_sin),
            numero(e.dia_semana),
            numero(e.cantidad_items),
            numero(e.total),
            e.creado_en
        ];
    });
    await insertarLote(
        client, 'eta_predicciones',
        ['pedido_id', 'eta_minutos', 'eta_minimo', 'eta_maximo', 'modelo',
         'distancia_km', 'carga_cocina', 'repartidores_disponibles', 'hora_sin',
         'dia_semana', 'cantidad_items', 'total', 'creado_en'],
        filasEtas,
        `ON CONFLICT (pedido_id) DO UPDATE SET
            eta_minutos = EXCLUDED.eta_minutos,
            eta_minimo = EXCLUDED.eta_minimo,
            eta_maximo = EXCLUDED.eta_maximo,
            modelo = EXCLUDED.modelo,
            actualizado_en = NOW()`,
        Math.min(opciones.lote * 2, 1000)
    );

    const resumen = await client.query(`
        SELECT
            COUNT(*)::int AS pedidos,
            COALESCE(SUM(total) FILTER (WHERE upper(estado) LIKE 'ENTREGADO%'), 0) AS ventas
        FROM pedidos
        WHERE simulacion_id = $1
    `, [simulacionId]);
    await client.query(`
        UPDATE simulaciones_datos
        SET pedidos_generados = $2,
            ventas_totales = $3,
            actualizado_en = NOW()
        WHERE id = $1
    `, [simulacionId, resumen.rows[0].pedidos, resumen.rows[0].ventas]);

    console.log('\n✅ Carga terminada.');
    console.log(`   Simulación id: ${simulacionId}`);
    console.log(`   Pedidos en Neon: ${resumen.rows[0].pedidos}`);
    console.log(`   Ventas entregadas: S/ ${Number(resumen.rows[0].ventas).toFixed(2)}`);
    console.log(`   Para borrar: npm.cmd run cargar-historico -- --borrar ${simulacionId}`);
}

function crearPool(usarHistorico = false) {
    const url = usarHistorico
        ? process.env.DATABASE_URL_HISTORICO
        : process.env.DATABASE_URL;
    if (!url) {
        throw new Error(
            usarHistorico
                ? 'DATABASE_URL_HISTORICO no está definido en crocanti-backend/.env'
                : 'DATABASE_URL no está definido en crocanti-backend/.env'
        );
    }
    return new Pool({
        connectionString: url,
        ssl: { rejectUnauthorized: false }
    });
}

async function verificarEsquema(client) {
    const esquema = await client.query(`
        SELECT
            EXISTS (SELECT 1 FROM information_schema.tables
                    WHERE table_schema = 'public' AND table_name = 'simulaciones_datos') AS simulaciones,
            EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'pedidos'
                      AND column_name = 'origen_datos') AS origen
    `);
    if (!esquema.rows[0].simulaciones || !esquema.rows[0].origen) {
        throw new Error(
            'Falta aplicar sql/015_datos_simulados.sql. ' +
            'Ejecuta: npm.cmd run aplicar-sql -- sql/015_datos_simulados.sql'
        );
    }
}

async function main() {
    const opciones = parsearArgumentos();

    // El borrado no necesita leer los CSV: funciona aunque falten.
    if (opciones.borrar !== null) {
        const pool = crearPool(opciones.historico);
        const client = await pool.connect();
        try {
            await verificarEsquema(client);
            await borrarSimulacion(client, opciones.borrar);
        } finally {
            client.release();
            await pool.end();
        }
        return;
    }

    const meta = leerJson(opciones.dir, 'simulacion_metadata.json');
    const pedidos = leerCsv(opciones.dir, 'pedidos.csv');
    const detalles = leerCsv(opciones.dir, 'detalle_pedidos.csv');
    const eventos = leerCsv(opciones.dir, 'eventos_pedido.csv');
    const pagos = leerCsv(opciones.dir, 'pagos.csv');
    const etas = leerCsv(opciones.dir, 'eta_predicciones.csv');
    const clientes = leerCsv(opciones.dir, 'clientes.csv');
    const repartidores = leerCsv(opciones.dir, 'repartidores.csv');

    const conteos = validar(meta, pedidos, detalles, eventos, pagos, etas, clientes, repartidores);
    console.log('✅ Validación OK');
    console.log(`   Periodo: ${meta.desde} -> ${meta.hasta}`);
    console.log(`   Pedidos: ${conteos.pedidos.toLocaleString('es-PE')}`);
    console.log(`   Detalle: ${conteos.detalles.toLocaleString('es-PE')}`);
    console.log(`   Eventos: ${conteos.eventos.toLocaleString('es-PE')}`);
    console.log(`   Pagos: ${conteos.pagos.toLocaleString('es-PE')}`);
    console.log(`   ETA: ${conteos.etas.toLocaleString('es-PE')}`);
    console.log(`   Clientes: ${conteos.clientes} · Repartidores: ${conteos.repartidores}`);
    console.log(`   Ventas: S/ ${Number(meta.ventas_totales).toFixed(2)}`);

    if (!opciones.cargar) {
        console.log('\nModo validación: no se escribió nada en Neon.');
        console.log('Para cargar en la base principal: npm.cmd run cargar-historico -- --cargar');
        console.log('Para cargar en la base histórica: npm.cmd run cargar-historico -- --cargar --historico');
        return;
    }

    const pool = crearPool(opciones.historico);
    const client = await pool.connect();
    try {
        await verificarEsquema(client);
        await client.query('BEGIN');
        try {
            await cargar(client, opciones, meta, pedidos, detalles, eventos, pagos, etas,
                         clientes, repartidores);
            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        }
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error(`\n❌ ${error.message}`);
    process.exitCode = 1;
});
