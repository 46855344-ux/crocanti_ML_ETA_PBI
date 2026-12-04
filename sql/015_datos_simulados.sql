-- ============================================================
-- 015 · TRAZABILIDAD DE DATOS SIMULADOS · CROCANTI · NEON
-- ------------------------------------------------------------
-- Los pedidos históricos sintéticos (3 años) se cargan en las
-- mismas tablas que los reales, pero SIEMPRE marcados:
--   pedidos.origen_datos = 'SIMULADO'
--   pedidos.simulacion_id = <fila de simulaciones_datos>
--
-- Esto permite:
--   - filtrar reportes operativos con origen_datos = 'REAL';
--   - borrar una simulación completa con un solo DELETE;
--   - comparar simulado vs. real en Power BI.
--
-- Ejecutar después de 001–014. Es idempotente.
-- ============================================================

-- ------------------------------------------------------------
-- 1) COLUMNAS DE TRAZABILIDAD EN PEDIDOS
-- ------------------------------------------------------------
ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS origen_datos TEXT NOT NULL DEFAULT 'REAL';
ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS simulacion_id INTEGER;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_pedidos_origen_datos'
          AND conrelid = 'pedidos'::regclass
    ) THEN
        ALTER TABLE pedidos
            ADD CONSTRAINT ck_pedidos_origen_datos
            CHECK (origen_datos IN ('REAL', 'SIMULADO'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_pedidos_origen_fecha
    ON pedidos (origen_datos, creado_en);

CREATE INDEX IF NOT EXISTS ix_pedidos_simulacion
    ON pedidos (simulacion_id);

-- ------------------------------------------------------------
-- 2) REGISTRO DE SIMULACIONES
--    Cada carga queda identificada por nombre, semilla y rango.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS simulaciones_datos (
    id                SERIAL PRIMARY KEY,
    nombre            TEXT NOT NULL UNIQUE,
    semilla           BIGINT NOT NULL,
    desde             DATE NOT NULL,
    hasta             DATE NOT NULL,
    pedidos_generados INTEGER NOT NULL DEFAULT 0,
    ventas_totales    NUMERIC(14,2) NOT NULL DEFAULT 0,
    metadata          JSONB NOT NULL DEFAULT '{}'::jsonb,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_pedidos_simulacion'
          AND conrelid = 'pedidos'::regclass
    ) THEN
        ALTER TABLE pedidos
            ADD CONSTRAINT fk_pedidos_simulacion
            FOREIGN KEY (simulacion_id)
            REFERENCES simulaciones_datos(id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- ------------------------------------------------------------
-- 3) VISTAS DE POWER BI CON TRAZABILIDAD
--    Se recrean porque 011 pudo haberse aplicado antes de 015.
--    Si se vuelve a aplicar 011, ejecutar 015 otra vez al final.
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_pedidos AS
WITH eventos AS (
    SELECT
        pedido_id,
        MIN(fecha_hora) FILTER (WHERE upper(estado) = 'EN_CAMINO') AS en_camino_en,
        MAX(fecha_hora) FILTER (WHERE upper(estado) LIKE 'ENTREGADO%') AS entregado_en
    FROM eventos_pedido
    GROUP BY pedido_id
),
ultimo_pago AS (
    SELECT DISTINCT ON (pedido_id)
        pedido_id, medio, estado, confirmado_en
    FROM pagos
    ORDER BY pedido_id, creado_en DESC
)
SELECT
    p.id AS pedido_id,
    p.numero_orden,
    p.creado_en,
    p.creado_en::date AS fecha,
    EXTRACT(HOUR FROM p.creado_en)::int AS hora,
    EXTRACT(DOW FROM p.creado_en)::int AS dia_semana,
    CASE WHEN EXTRACT(DOW FROM p.creado_en) IN (0, 6) THEN 1 ELSE 0 END AS es_fin_semana,
    p.estado,
    p.tienda,
    p.tipo_entrega,
    p.tipo_pago,
    p.total,
    p.costo_delivery,
    u.nombre AS cliente_nombre,
    u.correo AS cliente_correo,
    p.repartidor_id,
    r.nombre AS repartidor_nombre,
    r.correo AS repartidor_correo,
    pa.medio AS pago_medio,
    pa.estado AS pago_estado,
    ev.en_camino_en,
    ev.entregado_en,
    CASE
        WHEN ev.entregado_en IS NOT NULL
        THEN ROUND((EXTRACT(EPOCH FROM (ev.entregado_en - p.creado_en)) / 60.0)::numeric, 2)
        ELSE NULL
    END AS minutos_entrega,
    COALESCE(
        CASE
            WHEN p.latitud_entrega IS NOT NULL
                 AND p.longitud_entrega IS NOT NULL
                 AND t.latitud IS NOT NULL
                 AND t.longitud IS NOT NULL
            THEN ROUND((
                6371 * 2 * ASIN(SQRT(
                    POWER(SIN(RADIANS(t.latitud - p.latitud_entrega) / 2), 2) +
                    COS(RADIANS(t.latitud)) *
                    COS(RADIANS(p.latitud_entrega)) *
                    POWER(SIN(RADIANS(t.longitud - p.longitud_entrega) / 2), 2)
                ))
            )::numeric, 2)
            ELSE NULL
        END,
        ep.distancia_km
    ) AS distancia_km,
    ep.eta_minutos,
    ep.eta_minimo,
    ep.eta_maximo,
    ep.modelo AS modelo_eta,
    ep.carga_cocina,
    ep.repartidores_disponibles,
    ep.cantidad_items,
    ep.hora_sin,
    ep.dia_semana AS dia_semana_prediccion,
    p.origen_datos,
    p.simulacion_id
FROM pedidos p
LEFT JOIN usuarios u ON u.id = p.usuario_id
LEFT JOIN usuarios r ON r.id = p.repartidor_id
LEFT JOIN tiendas t ON t.id = p.tienda_id
LEFT JOIN eventos ev ON ev.pedido_id = p.id
LEFT JOIN ultimo_pago pa ON pa.pedido_id = p.id
LEFT JOIN eta_predicciones ep ON ep.pedido_id = p.id;

CREATE OR REPLACE VIEW vw_bi_detalle AS
SELECT
    d.id AS detalle_id,
    d.pedido_id,
    p.numero_orden,
    p.creado_en::date AS fecha,
    p.estado,
    p.tienda,
    p.tipo_entrega,
    p.tipo_pago,
    d.producto_id,
    d.nombre_producto,
    COALESCE(pr.categoria, 'Sin categoría') AS categoria,
    d.cantidad,
    d.precio_unitario,
    d.subtotal,
    (upper(p.estado) LIKE 'ENTREGADO%') AS es_venta,
    p.origen_datos
FROM detalle_pedido d
JOIN pedidos p ON p.id = d.pedido_id
LEFT JOIN productos pr ON pr.id = d.producto_id;

-- Ventas diarias separadas por origen (REAL / SIMULADO).
CREATE OR REPLACE VIEW vw_bi_ventas_diarias_origen AS
SELECT
    fecha,
    origen_datos,
    COUNT(*)::int AS pedidos,
    COALESCE(SUM(total), 0) AS ventas,
    COALESCE(ROUND(AVG(total), 2), 0) AS ticket_promedio,
    COALESCE(SUM(CASE WHEN upper(tipo_pago) LIKE '%QR%' THEN total ELSE 0 END), 0) AS ventas_qr,
    COALESCE(SUM(CASE WHEN upper(tipo_pago) LIKE '%EFECTIVO%' THEN total ELSE 0 END), 0) AS ventas_efectivo,
    COUNT(*) FILTER (WHERE upper(tipo_entrega) = 'DELIVERY')::int AS pedidos_delivery,
    COUNT(*) FILTER (WHERE upper(tipo_entrega) = 'RECOJO')::int AS pedidos_recojo
FROM vw_bi_pedidos
WHERE upper(estado) LIKE 'ENTREGADO%'
GROUP BY fecha, origen_datos
ORDER BY fecha, origen_datos;

-- Resumen de cada simulación y cuánto se cargó realmente.
CREATE OR REPLACE VIEW vw_bi_simulaciones AS
SELECT
    s.id,
    s.nombre,
    s.semilla,
    s.desde,
    s.hasta,
    s.pedidos_generados,
    s.ventas_totales,
    s.metadata,
    s.creado_en,
    s.actualizado_en,
    COUNT(p.id)::int AS pedidos_cargados,
    COALESCE(
        SUM(p.total) FILTER (WHERE upper(p.estado) LIKE 'ENTREGADO%'),
        0
    ) AS ventas_cargadas
FROM simulaciones_datos s
LEFT JOIN pedidos p ON p.simulacion_id = s.id
GROUP BY s.id;

-- ------------------------------------------------------------
-- 4) VERIFICACIÓN
-- ------------------------------------------------------------
SELECT
    COUNT(*) FILTER (WHERE origen_datos = 'REAL') AS pedidos_reales,
    COUNT(*) FILTER (WHERE origen_datos = 'SIMULADO') AS pedidos_simulados
FROM pedidos;

SELECT * FROM vw_bi_simulaciones ORDER BY id DESC;
