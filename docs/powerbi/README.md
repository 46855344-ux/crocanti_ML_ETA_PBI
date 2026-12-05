# Power BI · Crocanti Chicken

Este paquete deja listo el **modelo de datos** para que armes el tablero en
Power BI Desktop. No incluye un archivo `.pbix` porque ese formato se genera y
edita desde la aplicación de escritorio de Power BI; aquí tienes las vistas SQL,
los CSV, las relaciones, las medidas DAX, el puente `ml_*` y la guía paso a paso.

> **Para construir el `.pbix` y dejar capturas:** sigue
> [`PASO_A_PASO.md`](PASO_A_PASO.md). Power BI Desktop es gratuito; el `.pbix`
> no se puede generar desde código.

## Archivos

```
powerbi/
├── README.md                  Guía de conexión y construcción del tablero
├── PASO_A_PASO.md             Guía para crear el .pbix y las capturas
├── medidas_dax.txt            Medidas listas para copiar y pegar
├── tema_crocanti.json         Tema visual para Power BI Desktop
├── capturas/                  Capturas de las páginas (se agregan al construir)
└── datos/
    ├── pedidos.csv
    ├── detalle_pedidos.csv
    ├── productos.csv
    ├── repartidores.csv
    ├── ventas_diarias.csv
    ├── ventas_diarias_origen.csv
    ├── simulaciones.csv
    ├── eta_modelo.csv
    ├── produccion.csv
    ├── ml_modelos.csv
    ├── ml_metricas.csv
    ├── ml_importancias.csv
    ├── ml_resumen.csv
    ├── Crocanti_Datos_Simulacion_ML.xlsx
    ├── Crocanti_Historico_3Anios.xlsx
    └── historico/            CSV + metadata del histórico de 3 años
```

El libro **`datos/Crocanti_Datos_Simulacion_ML.xlsx`** contiene 90 días de
operación simulada (27/08/2026 al 24/11/2026) de las apps CLIENTE, ADMIN y
REPARTIDOR. Está pensado para entrenar modelos de ETA, demanda por franja,
ventas diarias, merma, churn y riesgo crediticio. Incluye las hojas `ML_ETA`,
`ML_Demanda`, `ML_Ventas`, `ML_Clientes`, `ML_Credito`, `Resumen_ML` y
`Diccionario_Datos`.

Para regenerarlo:

```powershell
python crocanti-backend/ml/generar_datos_simulacion.py
```

### Histórico de 3 años

El libro **`datos/Crocanti_Historico_3Anios.xlsx`** (2024-01-01 a 2026-12-02)
sirve para que el tablero muestre tendencias, estacionalidad y comparación
interanual desde el primer día. Contiene 37.422 pedidos, 98.139 líneas y
S/ 1.280.984,93 en ventas entregadas, distribuidos en las hojas `Resumen`,
`Pedidos`, `Detalle_Pedidos`, `Ventas_Diarias`, `Ventas_Mensuales`,
`Resumen_Anual`, `Productos`, `Clientes`, `Repartidores` y `Notas`.

Los mismos datos están en `datos/historico/*.csv`; se cargaron en la rama
**`historico`** de Neon, separada de la rama operativa que usa Render, siempre
marcados con `pedidos.origen_datos = 'SIMULADO'` y `simulacion_id`. La rama
operativa conserva solo pedidos reales. Para regenerar, cargar o borrar:

```powershell
cd crocanti-backend
npm.cmd run generar-historico
npm.cmd run cargar-historico                  # valida sin escribir
npm.cmd run cargar-historico -- --cargar
npm.cmd run verificar-historico
npm.cmd run cargar-historico -- --borrar 1
```

En Power BI, usa `vw_bi_ventas_diarias_origen` (o el CSV
`ventas_diarias_origen.csv`) y filtra `origen_datos` para separar lo real de
lo simulado. La API también devuelve solo pedidos `REAL` por defecto; el
histórico se consulta con `?origen=SIMULADO` o `?origen=TODOS`.

> Todos los registros son ficticios y no contienen nombres, teléfonos,
> direcciones ni documentos de personas reales. No los presentes como ventas
> reales.

Importa el tema en Power BI Desktop con **Vista → Temas → Examinar temas**
y selecciona `powerbi/tema_crocanti.json`.

Los CSV se generan desde Neon con:

```powershell
cd crocanti-backend
npm run exportar-ml          # modelos de Colab -> ml_* en Neon
npm run exportar-powerbi     # vistas + ml_* -> powerbi/datos/*.csv
```

## Opción A · Conectar Power BI directamente a Neon (recomendado)

1. En Power BI Desktop: **Inicio → Obtener datos → PostgreSQL**.
2. Completa:
   - **Servidor:** el host de tu cadena de Neon, sin `postgresql://` ni el puerto.
   - **Base de datos:** `neondb` (o el nombre que uses).
   - **Modo de conectividad:** `Import` para un tablero de demostración; `DirectQuery` si quieres datos en vivo.
3. Ingresa el usuario y la contraseña de Neon.
4. En el navegador de Power BI selecciona estas vistas:
   - `vw_bi_pedidos`
   - `vw_bi_detalle`
   - `vw_bi_productos`
   - `vw_bi_repartidores`
   - `vw_bi_ventas_diarias`
   - `vw_bi_ventas_diarias_origen`
   - `vw_bi_simulaciones`
   - `vw_bi_eta`
   - `vw_bi_produccion`
   - `vw_bi_ml_modelos`
   - `vw_bi_ml_metricas`
   - `vw_bi_ml_importancias`
   - `vw_bi_ml_resumen`
5. Pulsa **Cargar**.

## Opción B · Importar los CSV

1. En Power BI Desktop: **Obtener datos → Texto/CSV**.
2. Importa los once archivos de `powerbi/datos/` (incluye `ml_modelos.csv`,
   `ml_metricas.csv`, `ml_importancias.csv` y `ml_resumen.csv`).
3. Renombra las consultas igual que las vistas:
   `vw_bi_pedidos`, `vw_bi_detalle`, etc.
4. Ajusta los tipos:
   - fechas → Date/DateTime,
   - totales → Decimal,
   - minutos → Decimal,
   - IDs → Whole Number.

> Atajo: `carga_csv.pq` + `carga_csv_consultas.txt` crean las once tablas ya
> renombradas y tipadas. Ver «Opción C» en `PASO_A_PASO.md`.

## Relaciones del modelo

```
Calendario[date]        1 ───── *  vw_bi_pedidos[fecha]
Calendario[date]        1 ───── *  vw_bi_produccion[fecha]
vw_bi_pedidos[pedido_id] 1 ───── *  vw_bi_detalle[pedido_id]
vw_bi_productos[producto_id] 1 ── *  vw_bi_detalle[producto_id]
vw_bi_repartidores[repartidor_id] 1 ─ * vw_bi_pedidos[repartidor_id]
vw_bi_pedidos[pedido_id] 1 ───── 1  vw_bi_eta[pedido_id]
vw_bi_ml_modelos[modelo_key] 1 ── * vw_bi_ml_metricas[modelo_key]
vw_bi_ml_modelos[modelo_key] 1 ── * vw_bi_ml_importancias[modelo_key]
vw_bi_ml_modelos[modelo_key] 1 ── * vw_bi_ml_resumen[modelo_key]
```

Para `DirectQuery` las relaciones pueden ser 1:1; Power BI lo ajusta al cargar.

### Tabla Calendario

Crea una tabla calculada:

```DAX
Calendario =
ADDCOLUMNS(
    CALENDAR(MIN(vw_bi_pedidos[fecha]), MAX(vw_bi_pedidos[fecha])),
    "Año", YEAR([Date]),
    "Mes", FORMAT([Date], "MMMM"),
    "NúmeroMes", MONTH([Date]),
    "Día", DAY([Date]),
    "NombreDía", FORMAT([Date], "dddd"),
    "AñoMes", FORMAT([Date], "YYYY-MM")
)
```

Marca `Calendario` como **tabla de fechas** y relaciona `Calendario[Date]` con
`vw_bi_pedidos[fecha]`.

## Páginas sugeridas

### 1. Resumen ejecutivo
- Ventas totales
- Pedidos entregados
- Ticket promedio
- % pagos QR
- Ventas por día
- Ventas por tipo de entrega

### 2. Productos
- Top 10 productos por unidades
- Ventas por categoría
- Productos en promoción
- Ticket promedio por producto

### 3. Delivery y repartidores
- Pedidos delivery vs recojo
- Tiempo promedio de entrega
- Pedidos por repartidor
- Repartidores con turno activo
- Cumplimiento del ETA

### 4. Modelo predictivo ETA
- MAE del modelo
- Error absoluto promedio
- Predicción vs tiempo real
- % de entregas dentro del intervalo
- Comparación contra el ETA heurístico

### 5. Producción ML-01 (interactivo)
- Segmentadores: **Fecha**, **Franja**, **Modelo**.
- Gráfico de líneas: `esperado`, `vendido` y `preparado` por fecha/franja.
- Área de rango: `minimo` y `maximo` para mostrar la banda de confianza.
- Tarjetas: producción esperada, preparado, vendido, merma y % de merma.
- Tabla: fecha, franja, esperado, mínimo, máximo, preparado, vendido, sobrante, error del pronóstico y modelo.
- Indicador: % de franjas donde lo vendido cayó dentro del rango.

### 6. Modelos ML de Colab (interactivo)

Usa las vistas `vw_bi_ml_*` cargadas desde las tablas `ml_*`:

- Selector de modelo: `vw_bi_ml_modelos[nombre]`.
- Tarjetas: `MAE modelo ETA`, `MAE modelo demanda`, `MAE modelo ventas`,
  `AUC churn`, `AUC crédito aprobado`, `AUC crédito mora`.
- Barras: `vw_bi_ml_resumen[modelo]` con `mae` para regresión.
- Barras: `vw_bi_ml_resumen[modelo]` con `auc` para clasificación.
- Matriz: filas `vw_bi_ml_metricas[modelo]`, columnas `metrica`, valores `valor`.
- Top 10 de `vw_bi_ml_importancias[feature]` por `importancia`.
- Tarjeta `Mejora MAE ETA % (Excel)`.

### 7. Calidad y notas (opcional)
- Última actualización de `vw_bi_ml_modelos[actualizado_en]`.
- Modelos con AUC > 0.80.
- Nota visible: “Datos sintéticos con fines académicos”.
- Aviso: el backend sigue usando `eta_rf_v1`.

## Métricas actuales del modelo

El modelo `eta_rf_v1` se entrenó con un dataset sintético de 3,200 registros
(2,560 entrenamiento / 640 prueba), porque Neon todavía no tiene suficientes
pedidos entregados para un entrenamiento real.

| Métrica | Modelo ML | Heurístico anterior |
|---|---:|---:|
| MAE | 3.38 min | 8.51 min |
| RMSE | 4.27 min | 10.45 min |
| R² | 0.940 | — |
| Mejora MAE | **60.3 %** | — |

Para reentrenar:

```powershell
cd crocanti-backend
npm run entrenar-eta
```

Para entrenar los 5 modelos (ETA, demanda, ventas, churn y crédito) desde el
Excel de simulación y dejar métricas reproducibles (semilla, hash del Excel y
versiones de librerías):

```powershell
cd crocanti-backend
npm run entrenar-modelos-excel
```

Los artefactos quedan en `ml/modelos_excel/`.

Cuando haya suficientes pedidos reales, reemplaza el dataset sintético por los
datos de `vw_bi_eta` y vuelve a ejecutar el script.

## Puente de modelos de Colab a Neon

Los modelos de `ml/modelos_excel/` ya se pueden llevar a Power BI sin copiar
JSON a mano. El puente tiene tres pasos:

1. **Esquema:** aplica una sola vez
   `crocanti-backend/sql/014_ml_powerbi.sql`.
   Crea `ml_modelos`, `ml_metricas` y `ml_importancias`, más las vistas
   `vw_bi_ml_modelos`, `vw_bi_ml_metricas`, `vw_bi_ml_importancias` y
   `vw_bi_ml_resumen`.
2. **Carga local:** desde el backend:

   ```powershell
   cd crocanti-backend
   npm.cmd run exportar-ml
   npm.cmd run exportar-powerbi   # regenera también los CSV ml_*.csv
   ```

   `exportar-ml` lee `ml/modelos_excel/metricas_modelos.json` y recarga las
   tablas en una transacción.
3. **Carga desde Colab:** ejecuta la sección **7. Exportar los modelos a Neon**
   del notebook. La celda pide `DATABASE_URL` desde Colab Secrets y hace la
   misma carga con `psycopg2`.

| Objeto | Uso en Power BI |
|---|---|
| `ml_modelos` | Registro de modelos, versión, algoritmo y métrica principal |
| `ml_metricas` | MAE, RMSE, R², AUC, accuracy, F1, etc. en filas |
| `ml_importancias` | Importancia de variables por modelo |
| `vw_bi_ml_resumen` | Tabla ancha para tarjetas y comparaciones |

La celda y el script hacen `TRUNCATE` + `INSERT`: Power BI siempre ve el último
entrenamiento. No uses el rol `powerbi_reader` para exportar; ese rol es solo
`SELECT`.

## Modelo de producción ML-01

`ml/produccion_model.js` calcula la producción esperada por franja usando las
ventas de las últimas 4 semanas del mismo día de la semana, con mayor peso para
las semanas recientes. Devuelve:

- `esperado`: cantidad sugerida.
- `minimo` y `maximo`: banda de confianza del 80 %.
- `confianzaPct`: confianza estimada según la cantidad de semanas disponibles.

La vista `vw_bi_produccion` expone esos valores junto con lo preparado, vendido
y sobrante para los gráficos interactivos de Power BI.

## Actualización de datos

**Con CSV / modelos ML:**

```powershell
cd crocanti-backend
npm run exportar-ml
npm run exportar-powerbi
```

Luego en Power BI: **Actualizar**.

**Con conexión directa a Neon:** pulsa **Actualizar** en Power BI.

## Checklist para publicar en Power BI Service

1. Valida que las páginas **ETA**, **ML-01 Producción** y **Modelos ML** tengan
   los filtros `fecha`, `franja`, `modelo` y `nombre` funcionando.
2. Publica el informe en un workspace de producción.
3. Configura la actualización programada (Import) o las credenciales de origen
   (DirectQuery).
4. Usa el usuario `powerbi_reader` para la conexión, nunca el usuario principal.
   Ese rol es solo de lectura; para exportar `ml_*` usa un usuario de escritura.
5. Configura RLS si el tablero se comparte con otras sedes.
6. Verifica que `produccion.csv`, `eta_modelo.csv` y `ml_*.csv` se regeneren con
   cada actualización.
7. Guarda `powerbi/crocanti_operaciones.pbix` y las capturas de
   `powerbi/capturas/` antes de publicar.
8. Publica una versión de respaldo antes de cambiar medidas o relaciones.

La guía detallada para crear el `.pbix` y las capturas está en
[`PASO_A_PASO.md`](PASO_A_PASO.md).

## Usuario de solo lectura para Power BI

No uses el usuario principal de la aplicación. En Neon puedes crear un rol
de lectura:

```sql
CREATE ROLE powerbi_reader LOGIN PASSWORD 'UNA_CLAVE_SEGURA';
GRANT CONNECT ON DATABASE neondb TO powerbi_reader;
GRANT USAGE ON SCHEMA public TO powerbi_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO powerbi_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT ON TABLES TO powerbi_reader;
```

Si creaste `powerbi_reader` antes de aplicar `014_ml_powerbi.sql`, vuelve a
ejecutar `GRANT SELECT ON ALL TABLES IN SCHEMA public TO powerbi_reader;` para
incluir `ml_*` y las vistas `vw_bi_ml_*`.

## Nota académica

El modelo predictivo usa datos sintéticos porque la base actual tiene muy pocos
pedidos entregados. Para la sustentación, presenta esta limitación y muestra las
métricas del modelo y la comparación contra la fórmula anterior. No presentes los
datos sintéticos como si fueran pedidos reales.
