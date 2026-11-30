-- ============================================================
-- 012 · CRÉDITO: SIMULACIÓN, CRONOGRAMA Y PAGO DE CUOTAS
-- ============================================================

ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS plazo_meses INTEGER NOT NULL DEFAULT 6;
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS tasa_anual NUMERIC(5,2) NOT NULL DEFAULT 18.00;
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS cuota_mensual NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS total_pagar NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS finalidad TEXT NOT NULL DEFAULT 'Segunda freidora';
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS resumen_compartido JSONB;
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS decidido_en TIMESTAMPTZ;
ALTER TABLE solicitudes_credito
    ADD COLUMN IF NOT EXISTS desembolsado_en TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS credito_cuotas (
    id                  SERIAL PRIMARY KEY,
    solicitud_id        INTEGER NOT NULL REFERENCES solicitudes_credito(id) ON DELETE CASCADE,
    numero              INTEGER NOT NULL,
    fecha_vencimiento   DATE NOT NULL,
    capital             NUMERIC(12,2) NOT NULL DEFAULT 0,
    interes             NUMERIC(12,2) NOT NULL DEFAULT 0,
    cuota               NUMERIC(12,2) NOT NULL DEFAULT 0,
    saldo               NUMERIC(12,2) NOT NULL DEFAULT 0,
    estado              TEXT NOT NULL DEFAULT 'PENDIENTE',
    pagado_en           TIMESTAMPTZ,
    nro_operacion_banco TEXT,
    creado_en           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (solicitud_id, numero)
);

CREATE INDEX IF NOT EXISTS ix_credito_cuotas_solicitud
    ON credito_cuotas (solicitud_id, numero);

CREATE INDEX IF NOT EXISTS ix_credito_cuotas_vencimiento
    ON credito_cuotas (fecha_vencimiento, estado);

SELECT 'solicitudes_credito' AS tabla, COUNT(*) FROM solicitudes_credito
UNION ALL
SELECT 'credito_cuotas', COUNT(*) FROM credito_cuotas;
