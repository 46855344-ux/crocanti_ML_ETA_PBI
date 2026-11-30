# Modelos entrenados desde el Excel

Generado por `python ml/entrenar_modelos_excel.py` (ejecutar desde
`crocanti-backend`). No editar los JSON a mano: se sobrescriben al reentrenar.

Fuente: `powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx`. El SHA-256 del libro,
la semilla y las versiones de las librerías quedan en `metricas_modelos.json`.

| Archivo | Contenido |
|---|---|
| `modelo_eta_excel.json` | Bosque ETA (compatible con `ml/eta_model.js`) |
| `modelo_demanda.json` | Poisson con escalador, coeficientes y categorías |
| `modelo_ventas.json` | Bosque de ventas diarias con lags |
| `modelo_churn.json` | Bosque de churn con P(clase positiva) por hoja |
| `modelo_credito_aprobado.json` | Scorecard logístico de aprobación |
| `modelo_credito_mora.json` | Bosque de mora (solo aprobados) |
| `metricas_eta.json`, `metricas_demanda.json`, `metricas_ventas.json` | Métricas de regresión |
| `metricas_churn.json`, `metricas_credito.json` | Métricas de clasificación |
| `metricas_modelos.json` | Resumen de los 5 casos de uso y reproducibilidad |

Resultados actuales (semilla 42):

| Modelo | MAE / AUC | RMSE / Accuracy | R² / F1 | Baseline |
|---|---:|---:|---:|---:|
| ETA | 4.70 min | 5.89 min | 0.430 | 7.10 min |
| Demanda | 2.71 u. | 3.44 u. | 0.375 | 3.03 u. |
| Ventas | S/ 149.17 | S/ 217.93 | 0.613 | S/ 248.30 |
| Churn | AUC 0.859 | 0.917 | 0.667 | mayoría 0.869 |
| Crédito · aprobado | AUC 0.954 | 0.854 | 0.829 | mayoría 0.588 |
| Crédito · mora | AUC 0.637 | 0.697 | 0.211 | mayoría 0.788 |

## Contrato de inferencia

- **ETA:** recorrer `arboles[].nodos` con el orden de `features`, promediar las
  hojas y limitar al `rango`. Es el mismo contrato de `ml/eta_model.js`.
- **Demanda:** construir el vector con `features_numericas` + one-hot de
  `franja` y `dia_semana` (la primera categoría es la referencia, por eso se
  omiten `11-13` y `dia 0`). Luego:
  `z = intercepto + Σ coef_i * (x_i - media_i) / escala_i` y
  `prediccion = exp(z)`, recortada a `rango`.
- **Ventas:** mismo recorrido de bosque que ETA. `ventas_mismo_dia_semana_pasada`
  se calcula con la venta del mismo día de la semana anterior (lag 7).
- **Churn y mora:** recorrer `arboles[].nodos`; cada hoja guarda
  P(clase positiva). Promediar los árboles y comparar con `umbral` (0.5).
- **Crédito aprobado:** construir el vector con `features` (numéricas, booleanas
  y one-hot de `finalidad` omitiendo la primera), estandarizar con `media` y
  `escala`, aplicar `1 / (1 + exp(-(intercepto + Σ coef_i * x_i)))`.

> Estos artefactos son evidencia académica con datos simulados. El backend sigue
> usando `ml/modelo_eta.json` (`eta_rf_v1`) hasta que se conecten los endpoints
> del paso 3. Ver `ml/README.md` para el detalle metodológico.
