-- ============================================================
-- 013 · PRONÓSTICO ML-01 Y VISTA DE PRODUCCIÓN PARA POWER BI
-- ============================================================

ALTER TABLE produccion
    ADD COLUMN IF NOT EXISTS esperado INTEGER NOT NULL DEFAULT 0;
ALTER TABLE produccion
    ADD COLUMN IF NOT EXISTS minimo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE produccion
    ADD COLUMN IF NOT EXISTS maximo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE produccion
    ADD COLUMN IF NOT EXISTS modelo TEXT NOT NULL DEFAULT 'ml_produccion_v1';

CREATE OR REPLACE VIEW vw_bi_produccion AS
SELECT
    fecha,
    franja,
    EXTRACT(DOW FROM fecha)::int AS dia_semana,
    esperado,
    minimo,
    maximo,
    sugerido,
    preparado,
    vendido,
    sobrante,
    (vendido - esperado) AS error_pronostico,
    CASE
        WHEN preparado > 0
        THEN ROUND((sobrante::numeric / preparado), 4)
        ELSE 0
    END AS tasa_merma,
    CASE
        WHEN vendido BETWEEN minimo AND maximo THEN TRUE
        ELSE FALSE
    END AS dentro_del_rango,
    modelo,
    actualizado_en
FROM produccion;

SELECT 'vw_bi_produccion' AS vista, COUNT(*) FROM vw_bi_produccion;
