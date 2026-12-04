# Modelos predictivos · Crocanti Chicken

Este módulo contiene el modelo de ETA que usa el backend y el pipeline
reproducible que entrena **ETA, demanda, ventas, churn y crédito** desde el
Excel de simulación.

## Entrenamiento reproducible de los 5 casos de uso

Comando oficial (desde `crocanti-backend`):

```powershell
python ml/entrenar_modelos_excel.py
# o
npm run entrenar-modelos-excel
```

El script lee `powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx`:

| Hoja | Objetivo | Modelo |
|---|---|---|
| `ML_ETA` | `minutos_entrega` | `RandomForestRegressor` |
| `ML_Demanda` | `vendido` por franja | `PoissonRegressor` con one-hot de franja y día |
| `ML_Ventas` | `ventas` diarias | `RandomForestRegressor` con lags |
| `ML_Clientes` | `riesgo_churn` | `RandomForestClassifier` |
| `ML_Credito` | `aprobado` | `LogisticRegression` (scorecard) |
| `ML_Credito` | `mora_30d` (solo aprobados) | `RandomForestClassifier` |

Salidas en `ml/modelos_excel/`:

| Archivo | Contenido |
|---|---|
| `modelo_eta_excel.json` | Bosque ETA exportado |
| `modelo_demanda.json` | Poisson con escalador, coeficientes y categorías |
| `modelo_ventas.json` | Bosque de ventas diarias con lags |
| `modelo_churn.json` | Bosque de churn con probabilidad por hoja |
| `modelo_credito_aprobado.json` | Scorecard logístico de aprobación |
| `modelo_credito_mora.json` | Bosque de mora (solo aprobados) |
| `metricas_eta.json`, `metricas_demanda.json`, `metricas_ventas.json` | Métricas por modelo |
| `metricas_churn.json`, `metricas_credito.json` | Churn y crédito (aprobación + mora) |
| `metricas_modelos.json` | Resumen de los 5 casos de uso + reproducibilidad |

### Resultados de regresión (semilla 42)

| Modelo | Split | MAE | RMSE | R² | Línea base | Mejora MAE |
|---|---|---|---:|---:|---:|---:|---:|
| ETA | 80/20 aleatorio (2,708 / 678) | **4.70 min** | 5.89 min | 0.430 | heurístico: 7.10 min | **33.8 %** |
| Demanda | temporal, últimas 18 fechas (426 / 108) | **2.71 u.** | 3.44 u. | 0.375 | `esperado`: 3.03 u. | **10.5 %** |
| Ventas | temporal, últimas 18 fechas (71 / 18 días) | **S/ 149.17** | S/ 217.93 | 0.613 | lag 7: S/ 248.30 | **39.9 %** |

### Resultados de clasificación (semilla 42)

| Modelo | Split | AUC | Accuracy | F1 | Línea base |
|---|---|---:|---:|---:|---|
| Churn | 80/20 estratificado (336 / 84) | **0.859** | 0.917 | 0.667 | mayoría: 0.869 |
| Crédito · aprobado | 80/20 estratificado (192 / 48) | **0.954** | 0.854 | 0.829 | mayoría: 0.588 |
| Crédito · mora | 5-fold OOF (99 aprobados) | **0.637** | 0.697 | 0.211 | mayoría: 0.788 |

Validaciones adicionales:

- **ETA:** validación temporal con las últimas fechas → MAE 4.62 min, R² 0.397.
- **ETA:** validación cruzada 5-fold sobre entrenamiento → MAE 4.679 ± 0.105 min
  (Ridge 4.611, HistGradientBoosting 4.744). Se elige RandomForest por
  compatibilidad con el exportador JSON y el intervalo por dispersión de árboles.
- **Demanda:** `TimeSeriesSplit(5)` sobre entrenamiento → MAE 2.417 ± 0.247 u.
  (Ridge 2.537). Alpha elegido por validación temporal: `1.0`.
- **Ventas:** `TimeSeriesSplit(3)` sobre entrenamiento → MAE S/ 161.78 ± 8.52.
  Se excluye el último día (`2026-11-24`) porque el Excel se generó a las 20:00
  y esa jornada está incompleta. Los lags se recalculan solo con días previos.
- **Churn:** CV AUC 0.852 ± 0.053. Se excluye `dias_sin_pedido` porque en este
  Excel define exactamente el target (regla tautológica: accuracy 1.0).
- **Crédito aprobado:** CV AUC 0.947 ± 0.018; se elige regresión logística por
  interpretabilidad (RandomForest 0.948, HistGradientBoosting 0.942).
- **Crédito mora:** solo 99 aprobados y 21 morosos; AUC OOF 0.637. El umbral
  0.5 prioriza recall, así que la accuracy (0.697) queda por debajo de la clase
  mayoritaria (0.788). Es un tamiz débil, no una decisión crediticia.
- **Intervalo ETA:** el intervalo actual del backend (media ± 1.645 desviaciones
  entre árboles) cubre 55.8 % con un ancho medio de 9.5 min. Al sumar el ruido
  residual OOB (`sigma_residual_oob = 5.94`), el intervalo calibrado cubre
  93.8 % con un ancho de 21.9 min. El JSON ya guarda `sigma_residual_oob` para
  conectarlo en el paso 3.

### Reproducibilidad

- Semilla global `42` para splits, RandomForest y validaciones.
- El **SHA-256 del Excel** y las versiones de Python, NumPy, scikit-learn y
  openpyxl quedan registrados en `metricas_modelos.json`.
- ETA usa holdout aleatorio 80/20. Demanda usa corte temporal: entrena con las
  primeras 71 fechas y prueba con las últimas 18 (corte `2026-11-06`), excluyendo
  el `2026-11-24` por ser una jornada incompleta.
- Ventas usa corte temporal 71/18 días y también excluye el `2026-11-24`.
  Churn y aprobación usan holdout estratificado 80/20; mora usa validación
  cruzada estratificada de 5 folds.
- Los datos son simulados: las métricas son evidencia académica, no resultados
  de producción real.

> El modelo activo del backend sigue siendo `eta_rf_v1` (entrenado con el
> dataset sintético anterior). Los artefactos de `ml/modelos_excel/` quedan
> listos para conectarse cuando se implementen los endpoints (paso 3 del plan).

### Gráficos para la sustentación

`ml/graficos_modelos_colab.py` entrena los mismos modelos y genera:

- Resumen de R² y AUC.
- ETA: real vs predicho, residuales e importancia.
- Demanda: serie diaria, promedio por franja y coeficientes Poisson.
- Ventas: serie histórica vs pronóstico e importancia.
- Churn: matriz de confusión, ROC e importancia.
- Crédito: matrices, ROC, coeficientes e importancia (aprobación y mora).

En Colab:

```python
%run graficos_modelos_colab.py
```

Las figuras se muestran con `plt.show()` y quedan como PNG en
`ml/graficos_ml/` (o en la carpeta definida por `GRAFICOS_DIR`).

## Modelo de ETA activo en el backend

Predice los minutos de entrega de un pedido usando un **RandomForestRegressor**
entrenado con variables operativas:

| Variable | Descripción |
|---|---|
| `distancia_km` | Distancia tienda → entrega |
| `carga_cocina` | Pedidos en cocina/listos al calcular el ETA |
| `repartidores_disponibles` | Repartidores con turno activo |
| `hora_sin` | Hora del pedido (0–23) |
| `dia_semana` | Día de la semana (0 = domingo) |
| `es_fin_semana` | 1 si sábado/domingo |
| `cantidad_items` | Unidades totales del pedido |
| `total` | Monto del pedido |
| `es_delivery` | 1 delivery / 0 recojo |

La variable objetivo es `minutos_entrega`.

## Archivos

| Archivo | Función |
|---|---|
| `entrenar_modelos_excel.py` | Entrena los 5 casos de uso desde el Excel y deja métricas reproducibles |
| `graficos_modelos_colab.py` | Genera las figuras de los modelos para Colab |
| `graficos_ml/` | PNG generados por el script de gráficos |
| `modelos_excel/` | Modelos y métricas de ETA, demanda, ventas, churn y crédito |
| `entrenar_eta.py` | Versión anterior: entrena solo ETA con dataset sintético |
| `modelo_eta.json` | Bosque activo en el backend para inferencia en Node.js |
| `metricas_eta.json` | Métricas, features e importancia del modelo activo |
| `datos_eta_sinteticos.csv` | Dataset académico de 3,200 registros |
| `generar_datos_simulacion.py` | Genera el Excel con datos de las 3 apps para ML |
| `eta_model.js` | Inferencia en Node.js (sin Python en producción) |
| `exportar_datos_reales.js` | Exporta pedidos reales desde `vw_bi_eta` |

## Excel de simulación para ML

`python ml/generar_datos_simulacion.py` crea
`powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx` con 25 hojas y 90 días de
operación ficticia. Las hojas listas para entrenar son:

| Hoja | Uso |
|---|---|
| `ML_ETA` | Objetivo `minutos_entrega`; features de distancia, carga, repartidores, hora y día. |
| `ML_Demanda` | Objetivo `vendido` por franja; incluye lags y promedio de 7 días. |
| `ML_Ventas` | Objetivo `ventas` diarias; incluye ventas de ayer y promedio semanal. |
| `ML_Clientes` | Objetivo `riesgo_churn` por cliente anonimizado. |
| `ML_Credito` | Objetivos `aprobado` y `mora_30d` para riesgo crediticio. |

El libro también incluye `Pedidos`, `Detalle_Pedidos`, `Pagos`, `Produccion`,
`Ventas_Diarias`, `Caja_Diaria`, `Credito_Solicitudes`, `Diccionario_Datos` y
`Resumen_ML`. Todos los datos son simulados y no contienen PII.

Para entrenar los 5 casos de uso a partir de este libro:

```powershell
cd crocanti-backend
python ml/entrenar_modelos_excel.py
```

Los modelos, métricas y el hash del Excel quedan en `ml/modelos_excel/`.

## Histórico operativo de 3 años

`python ml/generar_historico_3anios.py` crea un dataset reproducible para
Power BI y pruebas de carga:

- `powerbi/datos/Crocanti_Historico_3Anios.xlsx` (10 hojas).
- `powerbi/datos/historico/*.csv` (pedidos, detalle, eventos, pagos, ETA,
  clientes, repartidores, ventas diarias y resúmenes).

```powershell
cd crocanti-backend
python ml/generar_historico_3anios.py
npm.cmd run cargar-historico -- --cargar
npm.cmd run verificar-historico
```

El cargador marca todo con `origen_datos = 'SIMULADO'` y `simulacion_id`; se
puede borrar con `npm.cmd run cargar-historico -- --borrar <id>`.

> No entrenes un modelo y lo evalúes con el mismo dataset sintético: las
> métricas saldrían artificialmente buenas. Este histórico es para visualización
> y carga, no para sustituir la validación con datos reales.

## Métricas del modelo ETA activo (sintético v1)

Este es el modelo `eta_rf_v1` que hoy responde en el backend:

| Métrica | Modelo ML | Heurístico anterior |
|---|---:|---:|
| MAE | **3.38 min** | 8.51 min |
| RMSE | **4.27 min** | 10.45 min |
| R² | **0.940** | — |
| Mejora MAE | **60.3 %** | — |

> El R² 0.94 está inflado por el generador sintético anterior, que producía
> una señal más limpia. El modelo entrenado desde el Excel (`eta_rf_excel_v1`,
> R² 0.430) es más honesto porque el objetivo incluye ruido operativo; sus
> métricas y artefactos están en `ml/modelos_excel/`.

## Cómo se integró

El endpoint `GET /api/pedidos/:id/eta`:

1. Calcula distancia, carga de cocina, repartidores, hora, día, ítems y total.
2. Llama a `predecirEta()` del modelo.
3. Devuelve `etaMinutos`, `etaMinimo`, `etaMaximo`, `modelo` y `desviacionMinutos`.
4. Guarda la predicción en `eta_predicciones`.
5. Si el modelo falla, usa la fórmula heurística anterior como respaldo.

Las apps CLIENTE y REPARTIDOR muestran el rango estimado (`mín–máx min`).

## Reentrenar con datos reales

1. Exporta los pedidos entregados:

```powershell
cd crocanti-backend
npm run exportar-datos-eta
```

2. Verifica que haya al menos 100 filas. Si hay menos, el modelo sintético sigue
   siendo la mejor opción para la demo.

3. Reentrena:

```powershell
python ml/entrenar_eta.py --datos real
```

El script sobrescribe `ml/modelo_eta.json`; reinicia el backend para que cargue
el nuevo modelo.

## Requisitos de Python

```powershell
python -m pip install -r ml/requirements.txt
```

## Limitación académica

Neon tiene muy pocos pedidos entregados. El modelo activo del backend y los
modelos de `ml/modelos_excel/` se entrenaron con datos simulados generados a
partir de una lógica operativa realista (distancia, carga de cocina, tráfico por
hora, fines de semana y ruido). **No presentes estos datos como pedidos reales**;
explica que es una simulación académica y que el pipeline queda listo para
reentrenar con datos reales.

El pipeline de demanda usa la hoja `ML_Demanda` del Excel; todavía no existe un
export real de producción por franja, así que ese modelo también es académico.
Ventas solo tiene 90 días y el último está incompleto. Churn se definió en el
Excel como `dias_sin_pedido > 30`; por eso el modelo principal excluye esa
variable y la regla se reporta aparte como auditoría de fuga. Crédito tiene 240
solicitudes y solo 99 aprobadas con 21 morosos: las métricas de mora son
inestables y no deben usarse para decisiones reales.
