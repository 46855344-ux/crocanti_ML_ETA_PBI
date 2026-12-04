-- ============================================================
-- 014 · PUENTE DE MODELOS ML HACIA POWER BI
-- ------------------------------------------------------------
-- Guarda el registro de los modelos entrenados en Colab/Excel,
-- sus métricas, importancia de variables y deja vistas listas
-- para Power BI.
--
-- Ejecutar después de 013. Es idempotente.
-- Los datos se cargan con:
--   npm run exportar-ml
-- o con la celda "Exportar a Neon" del notebook de Colab.
-- ============================================================

-- ------------------------------------------------------------
-- 1) REGISTRO DE MODELOS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ml_modelos (
    modelo_key         TEXT PRIMARY KEY,
    nombre             TEXT NOT NULL,
    version            TEXT,
    algoritmo          TEXT,
    target             TEXT,
    dataset            TEXT,
    metrica_principal  TEXT,
    valor_principal    NUMERIC(14,4),
    metricas           JSONB NOT NULL DEFAULT '{}'::jsonb,
    hiperparametros    JSONB NOT NULL DEFAULT '{}'::jsonb,
    entrenado_en       TIMESTAMPTZ,
    excel_sha256       TEXT,
    run_id             TEXT,
    actualizado_en     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE ml_modelos IS
    'Un registro por modelo entrenado (ETA, demanda, ventas, churn y crédito).';
COMMENT ON COLUMN ml_modelos.metricas IS
    'JSON completo de métricas; la tabla ml_metricas lo expone en filas para Power BI.';

-- ------------------------------------------------------------
-- 2) MÉTRICAS PLANAS (UNA FILA POR MODELO + MÉTRICA)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ml_metricas (
    id               SERIAL PRIMARY KEY,
    modelo_key       TEXT NOT NULL REFERENCES ml_modelos(modelo_key) ON DELETE CASCADE,
    metrica          TEXT NOT NULL,
    valor            NUMERIC(14,4) NOT NULL,
    conjunto         TEXT NOT NULL DEFAULT 'prueba',
    run_id           TEXT,
    actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (modelo_key, metrica)
);

CREATE INDEX IF NOT EXISTS ix_ml_metricas_modelo
    ON ml_metricas (modelo_key);

CREATE INDEX IF NOT EXISTS ix_ml_metricas_metrica
    ON ml_metricas (metrica);

-- ------------------------------------------------------------
-- 3) IMPORTANCIA DE VARIABLES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ml_importancias (
    id               SERIAL PRIMARY KEY,
    modelo_key       TEXT NOT NULL REFERENCES ml_modelos(modelo_key) ON DELETE CASCADE,
    feature          TEXT NOT NULL,
    importancia      NUMERIC(12,6) NOT NULL,
    run_id           TEXT,
    actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (modelo_key, feature)
);

CREATE INDEX IF NOT EXISTS ix_ml_importancias_modelo
    ON ml_importancias (modelo_key, importancia DESC);

-- ------------------------------------------------------------
-- 4) VISTAS PARA POWER BI
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_ml_modelos AS
SELECT
    modelo_key,
    nombre,
    version,
    algoritmo,
    target,
    dataset,
    metrica_principal,
    valor_principal,
    entrenado_en,
    excel_sha256,
    run_id,
    actualizado_en
FROM ml_modelos;

CREATE OR REPLACE VIEW vw_bi_ml_metricas AS
SELECT
    x.id,
    x.modelo_key,
    m.nombre AS modelo,
    m.version,
    m.algoritmo,
    x.metrica,
    x.valor,
    x.conjunto,
    x.run_id
FROM ml_metricas x
JOIN ml_modelos m ON m.modelo_key = x.modelo_key;

CREATE OR REPLACE VIEW vw_bi_ml_importancias AS
SELECT
    i.id,
    i.modelo_key,
    m.nombre AS modelo,
    m.version,
    i.feature,
    i.importancia,
    i.run_id
FROM ml_importancias i
JOIN ml_modelos m ON m.modelo_key = i.modelo_key;

-- Tabla ancha para tarjetas y comparaciones en Power BI.
CREATE OR REPLACE VIEW vw_bi_ml_resumen AS
SELECT
    m.modelo_key,
    m.nombre AS modelo,
    m.version,
    m.algoritmo,
    m.metrica_principal,
    m.valor_principal,
    MAX(CASE WHEN x.metrica = 'mae' THEN x.valor END) AS mae,
    MAX(CASE WHEN x.metrica = 'rmse' THEN x.valor END) AS rmse,
    MAX(CASE WHEN x.metrica = 'r2' THEN x.valor END) AS r2,
    MAX(CASE WHEN x.metrica = 'mape' THEN x.valor END) AS mape,
    MAX(CASE WHEN x.metrica = 'auc' THEN x.valor END) AS auc,
    MAX(CASE WHEN x.metrica = 'accuracy' THEN x.valor END) AS accuracy,
    MAX(CASE WHEN x.metrica = 'precision' THEN x.valor END) AS precision,
    MAX(CASE WHEN x.metrica = 'recall' THEN x.valor END) AS recall,
    MAX(CASE WHEN x.metrica = 'f1' THEN x.valor END) AS f1,
    MAX(CASE WHEN x.metrica = 'baseline_mae' THEN x.valor END) AS baseline_mae,
    MAX(CASE WHEN x.metrica = 'mejora_mae_porcentaje' THEN x.valor END) AS mejora_mae_porcentaje
FROM ml_modelos m
LEFT JOIN ml_metricas x ON x.modelo_key = m.modelo_key
GROUP BY
    m.modelo_key, m.nombre, m.version, m.algoritmo,
    m.metrica_principal, m.valor_principal;

-- ------------------------------------------------------------
-- 5) VERIFICACIÓN
-- ------------------------------------------------------------
SELECT 'ml_modelos' AS tabla, COUNT(*)::int AS filas FROM ml_modelos
UNION ALL
SELECT 'ml_metricas', COUNT(*)::int FROM ml_metricas
UNION ALL
SELECT 'ml_importancias', COUNT(*)::int FROM ml_importancias;
