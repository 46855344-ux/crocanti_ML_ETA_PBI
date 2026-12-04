'use strict';

// ============================================================
// CICLO COMPLETO DE VENTA · CROCANTI CHICKEN
// ------------------------------------------------------------
// Ejecuta el flujo real contra la API publicada en Render:
//
//   cliente -> pedido -> cocina -> repartidor -> entrega
//   -> foto -> QR confirmado -> calificación -> caja/analítica
//
// Uso:
//   npm.cmd run simular-ciclo
//   npm.cmd run simular-ciclo -- --base http://127.0.0.1:3000
//
// Variables opcionales:
//   CROCANTI_BASE_URL
//   CROCANTI_ADMIN_CORREO / CROCANTI_ADMIN_CLAVE
//   CROCANTI_COCINA_CORREO / CROCANTI_COCINA_CLAVE
//   CROCANTI_REPARTIDOR_CORREO / CROCANTI_REPARTIDOR_CLAVE
//
// El script crea un pedido REAL (no simulado) y un cliente nuevo.
// No borra datos. Cada ejecución agrega un pedido de demostración.
// ============================================================

const crypto = require('crypto');

const BASE = (process.env.CROCANTI_BASE_URL || 'https://crocanti-ml-eta-pbi-api-backend.onrender.com')
    .replace(/\/+$/, '');
const ADMIN = {
    correo: process.env.CROCANTI_ADMIN_CORREO || 'admin@crocanti.com',
    clave: process.env.CROCANTI_ADMIN_CLAVE || 'admin123'
};
const COCINA = {
    correo: process.env.CROCANTI_COCINA_CORREO || 'cocina@crocanti.com',
    clave: process.env.CROCANTI_COCINA_CLAVE || 'cocina123'
};
const REPARTIDOR = {
    correo: process.env.CROCANTI_REPARTIDOR_CORREO || 'repartidor@crocanti.pe',
    clave: process.env.CROCANTI_REPARTIDOR_CLAVE || 'repartidor123'
};

const TIENDA_CENTRO = {
    nombre: 'Tienda Chiclayo Centro',
    latitud: -6.7714,
    longitud: -79.8409
};
const DESTINO = {
    latitud: -6.7750,
    longitud: -79.8380,
    direccion: 'Av. Demo 123, Chiclayo'
};
const COSTO_DELIVERY = 6.00;
const FOTO_DEMO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII=';

function dosDigitos(valor) {
    return String(valor).padStart(2, '0');
}

function fechaTexto(ahora = new Date()) {
    return `${dosDigitos(ahora.getDate())}/${dosDigitos(ahora.getMonth() + 1)}/` +
        `${ahora.getFullYear()} ${dosDigitos(ahora.getHours())}:${dosDigitos(ahora.getMinutes())}`;
}

function fechaIso(ahora = new Date()) {
    return `${ahora.getFullYear()}-${dosDigitos(ahora.getMonth() + 1)}-${dosDigitos(ahora.getDate())}`;
}

function numero(valor) {
    return Number(Number(valor).toFixed(2));
}

async function api(ruta, opciones = {}) {
    const { method = 'GET', token, body } = opciones;
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const respuesta = await fetch(`${BASE}${ruta}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const texto = await respuesta.text();
    let datos;
    try {
        datos = texto ? JSON.parse(texto) : null;
    } catch {
        datos = texto;
    }
    if (!respuesta.ok) {
        const detalle = typeof datos === 'string'
            ? datos.slice(0, 300)
            : JSON.stringify(datos).slice(0, 300);
        throw new Error(`${method} ${ruta} -> ${respuesta.status}: ${detalle}`);
    }
    return datos;
}

async function login(correo, clave) {
    const datos = await api('/api/auth/login', {
        method: 'POST',
        body: { correo, clave }
    });
    if (!datos || !datos.token) throw new Error(`Login sin token para ${correo}`);
    return datos;
}

async function registrarCliente() {
    const sufijo = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
    const correo = `ciclo.${sufijo}@crocanti.pe`;
    const clave = 'Ciclo12345';
    const datos = await api('/api/auth/register', {
        method: 'POST',
        body: {
            nombre: 'Cliente Ciclo Demo',
            correo,
            clave,
            telefono: '999777666'
        }
    });
    if (!datos || !datos.token) throw new Error('El registro no devolvió token');
    return { ...datos, clave };
}

async function elegirProductos() {
    const productos = await api('/api/productos');
    if (!Array.isArray(productos) || !productos.length) {
        throw new Error('No hay productos disponibles');
    }
    const disponibles = productos.filter((p) => p.disponible !== false);
    const principal = disponibles.find((p) =>
        ['Pollo', 'Combos'].includes(String(p.categoria || ''))
    ) || disponibles[0];
    const bebida = disponibles.find((p) =>
        String(p.categoria || '') === 'Bebidas' && p.id !== principal.id
    ) || disponibles.find((p) => p.id !== principal.id) || principal;

    const lineas = [
        { producto: principal, cantidad: 1 },
        { producto: bebida, cantidad: 1 }
    ];
    return lineas.map(({ producto, cantidad }) => ({
        productoId: Number(producto.id),
        nombreProducto: String(producto.nombre || ''),
        cantidad,
        precioUnitario: numero(producto.precio)
    }));
}

async function elegirTienda() {
    const tiendas = await api('/api/tiendas');
    if (Array.isArray(tiendas) && tiendas.length) {
        const centro = tiendas.find((t) =>
            String(t.nombre || '').toLowerCase().includes('centro')
        );
        return centro || tiendas[0];
    }
    return { id: 1, nombre: TIENDA_CENTRO.nombre };
}

async function main() {
    console.log(`Ciclo completo contra: ${BASE}\n`);

    const salud = await api('/api/health');
    console.log(`1. Salud API: ${salud.ok ? 'OK' : 'desconocida'}`);

    const admin = await login(ADMIN.correo, ADMIN.clave);
    const cocina = await login(COCINA.correo, COCINA.clave);
    const repartidor = await login(REPARTIDOR.correo, REPARTIDOR.clave);
    const cliente = await registrarCliente();
    console.log(`2. Roles listos: admin, cocina, repartidor, cliente ${cliente.correo}`);

    await api('/api/repartidor/turno', {
        method: 'PUT',
        token: repartidor.token,
        body: {
            activo: true,
            latitud: -6.7720,
            longitud: -79.8390
        }
    });
    console.log('3. Turno del repartidor activo');

    const lineas = await elegirProductos();
    const tienda = await elegirTienda();
    const subtotal = lineas.reduce(
        (total, linea) => total + linea.cantidad * linea.precioUnitario,
        0
    );
    const total = numero(subtotal + COSTO_DELIVERY);
    const numeroOrden = `CICLO-${Date.now().toString(36).toUpperCase()}`;
    const pedido = await api('/api/pedidos', {
        method: 'POST',
        token: cliente.token,
        body: {
            numeroOrden,
            total,
            tienda: tienda.nombre,
            tiendaId: Number(tienda.id),
            tipoPago: 'QR',
            codigoOperacion: `QR-CICLO-${numeroOrden}`,
            direccionEntrega: DESTINO.direccion,
            estado: 'PENDIENTE',
            fecha: fechaTexto(),
            uuidOperation: crypto.randomUUID(),
            usuarioCorreo: cliente.correo,
            tipoEntrega: 'DELIVERY',
            costoDelivery: COSTO_DELIVERY,
            telefonoEntrega: '999777666',
            latitudEntrega: DESTINO.latitud,
            longitudEntrega: DESTINO.longitud,
            detalles: lineas
        }
    });
    console.log(`4. Pedido creado: #${pedido.id} ${pedido.numeroOrden} · S/ ${pedido.total}`);

    await api(`/api/pedidos/${pedido.id}/estado`, {
        method: 'PUT',
        token: cocina.token,
        body: { estado: 'EN_COCINA', nota: 'Ciclo demo: cocina' }
    });
    await api(`/api/pedidos/${pedido.id}/estado`, {
        method: 'PUT',
        token: cocina.token,
        body: { estado: 'LISTO', nota: 'Ciclo demo: listo' }
    });
    console.log('5. Cocina: EN_COCINA -> LISTO');

    await api(`/api/pedidos/${pedido.id}/asignar`, {
        method: 'PUT',
        token: admin.token,
        body: { repartidorCorreo: REPARTIDOR.correo }
    });
    console.log('6. Pedido asignado al repartidor');

    await api(`/api/pedidos/${pedido.id}/estado`, {
        method: 'PUT',
        token: repartidor.token,
        body: { estado: 'EN_CAMINO', nota: 'Ciclo demo: en camino' }
    });
    await api('/api/entregas', {
        method: 'POST',
        token: repartidor.token,
        body: {
            pedidoId: pedido.id,
            fotoBase64: FOTO_DEMO,
            latitud: DESTINO.latitud,
            longitud: DESTINO.longitud
        }
    });
    await api(`/api/pedidos/${pedido.id}/estado`, {
        method: 'PUT',
        token: repartidor.token,
        body: { estado: 'ENTREGADO', nota: 'Ciclo demo: entregado' }
    });
    console.log('7. Repartidor: EN_CAMINO -> evidencia -> ENTREGADO');

    const qr = await api('/api/pagos/qr', {
        method: 'POST',
        token: admin.token,
        body: { pedidoId: pedido.id }
    });
    const pago = await api(`/api/pagos/${pedido.id}`, { token: admin.token });
    const pagoId = (pago && pago.id) || qr.id;
    if (!pagoId) throw new Error('No se pudo obtener el pago del pedido');
    const confirmado = await api(`/api/pagos/${pagoId}/confirmar`, {
        method: 'POST',
        token: admin.token
    });
    console.log(`8. QR confirmado: ${confirmado.nroOperacionBanco}`);

    const calificacion = await api(`/api/pedidos/${pedido.id}/calificar`, {
        method: 'POST',
        token: cliente.token,
        body: { estrellas: 5, comentario: 'Ciclo completo de demostración' }
    });
    console.log(`9. Cliente calificó: ${calificacion.estrellas} estrellas`);

    const detalle = await api(`/api/pedidos/${pedido.id}`, { token: admin.token });
    const caja = await api(`/api/caja/cierre?fecha=${fechaIso()}`, { token: admin.token });
    const tablero = await api(`/api/analitica/tablero?fecha=${fechaIso()}`, {
        token: admin.token
    });

    console.log('\n--- RESUMEN DEL CICLO ---');
    console.log(`Pedido: #${detalle.id} ${detalle.numeroOrden}`);
    console.log(`Estado: ${detalle.estado}`);
    console.log(`Total: S/ ${Number(detalle.total).toFixed(2)}`);
    console.log(`Repartidor: ${detalle.repartidorNombre || REPARTIDOR.correo}`);
    console.log(`Pago: ${detalle.pagoEstado || confirmado.estado}`);
    console.log(`Caja del día: ${caja.pedidos || 0} pedidos, S/ ${Number(caja.totalVentas || caja.ventas || 0).toFixed(2)}`);
    console.log(`Analítica: ${tablero.pedidos || 0} pedidos, S/ ${Number(tablero.ventas || 0).toFixed(2)}`);

    console.log('\nListo. Este pedido es REAL y ya debe aparecer en ADMIN, caja,');
    console.log('analítica, Neon, Power BI y Colab (si consultan la base).');
}

main().catch((error) => {
    console.error(`\n❌ Ciclo falló: ${error.message}`);
    process.exitCode = 1;
});
