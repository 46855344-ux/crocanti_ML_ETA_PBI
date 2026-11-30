"""
Entrenamiento reproducible de los 5 modelos desde el Excel de simulación
========================================================================

Lee las hojas ``ML_ETA``, ``ML_Demanda``, ``ML_Ventas``, ``ML_Clientes`` y
``ML_Credito`` de ``powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx``, entrena
los modelos y deja las métricas y los modelos exportados en
``ml/modelos_excel/``.

El objetivo de este script es académico: todos los datos del Excel son
simulados. El pipeline queda listo para reemplazar el Excel por un export de
pedidos reales cuando Neon tenga suficientes entregas.

Uso (desde ``crocanti-backend``):

    python ml/entrenar_modelos_excel.py

Salidas:

    ml/modelos_excel/modelo_eta_excel.json
    ml/modelos_excel/modelo_demanda.json
    ml/modelos_excel/modelo_ventas.json
    ml/modelos_excel/modelo_churn.json
    ml/modelos_excel/modelo_credito_aprobado.json
    ml/modelos_excel/modelo_credito_mora.json
    ml/modelos_excel/metricas_*.json
    ml/modelos_excel/metricas_modelos.json

Reproducibilidad:

    - Semilla fija (42 por defecto) para splits y modelos.
    - Split ETA: holdout aleatorio 80/20.
    - Split demanda: temporal, últimas 20 % de fechas como prueba.
    - El SHA-256 del Excel y las versiones de las librerías quedan
      registrados en los JSON de métricas.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import platform
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import openpyxl
import sklearn
from sklearn.ensemble import (
    HistGradientBoostingClassifier,
    HistGradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.linear_model import LogisticRegression, PoissonRegressor, Ridge
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import (
    KFold,
    StratifiedKFold,
    TimeSeriesSplit,
    cross_val_predict,
    cross_val_score,
    train_test_split,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent
REPO_DIR = BASE_DIR.parents[1]
EXCEL_POR_DEFECTO = REPO_DIR / "powerbi" / "datos" / "Crocanti_Datos_Simulacion_ML.xlsx"
SALIDA_POR_DEFECTO = BASE_DIR / "modelos_excel"
SEMILLA = 42

ETA_FEATURES = [
    "distancia_km",
    "carga_cocina",
    "repartidores_disponibles",
    "hora_sin",
    "dia_semana",
    "es_fin_semana",
    "cantidad_items",
    "total",
    "es_delivery",
]

DEMANDA_NUMERICAS = [
    "esperado",
    "minimo",
    "maximo",
    "vendido_ayer_misma_franja",
    "promedio_7d_misma_franja",
    "es_fin_semana",
]

CREDITO_NUMERICAS = [
    "antiguedad_dias",
    "pedidos_12m",
    "ventas_12m",
    "ticket_promedio",
    "dias_sin_pedido",
    "monto_solicitado",
    "plazo_meses",
    "tasa_anual",
    "cuota_mensual",
    "ingreso_mensual_estimado",
    "ratio_cuota_ingreso",
    "score_historial",
    "score_buro",
]

ETA_RANGO = (8, 90)
VERSION_ETA = "eta_rf_excel_v1"
VERSION_DEMANDA = "demanda_poisson_excel_v1"
VERSION_VENTAS = "ventas_rf_excel_v1"
VERSION_CHURN = "churn_rf_excel_v1"
VERSION_CREDITO_APROBADO = "credito_logit_aprobado_excel_v1"
VERSION_CREDITO_MORA = "credito_rf_mora_excel_v1"
VERSION_METRICAS = "modelos_excel_v2"
DATASET = "excel_simulacion_ml_v1"


def redondear(valor: float, decimales: int = 4) -> float:
    return round(float(valor), decimales)


def sha256_archivo(ruta: Path) -> str:
    digest = hashlib.sha256()
    with ruta.open("rb") as f:
        for bloque in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(bloque)
    return digest.hexdigest()


def leer_hoja(libro, nombre: str) -> list[dict]:
    if nombre not in libro.sheetnames:
        raise SystemExit(f"El Excel no contiene la hoja obligatoria '{nombre}'.")
    hoja = libro[nombre]
    encabezados = [celda.value for celda in next(hoja.iter_rows(min_row=1, max_row=1))]
    if not encabezados or any(valor is None for valor in encabezados):
        raise SystemExit(f"La hoja '{nombre}' no tiene encabezados válidos.")
    filas: list[dict] = []
    for valores in hoja.iter_rows(min_row=2, values_only=True):
        if all(valor is None for valor in valores):
            continue
        filas.append(dict(zip(encabezados, valores)))
    return filas


def metricas_regresion(real: np.ndarray, predicho: np.ndarray) -> dict:
    return {
        "mae": redondear(mean_absolute_error(real, predicho)),
        "rmse": redondear(math.sqrt(mean_squared_error(real, predicho))),
        "r2": redondear(r2_score(real, predicho)),
    }


def mape(real: np.ndarray, predicho: np.ndarray) -> float:
    mascara = real != 0
    if not mascara.any():
        return 0.0
    error = np.abs((real[mascara] - predicho[mascara]) / real[mascara])
    return redondear(float(error.mean() * 100.0))


def metricas_clasificacion(
    real: np.ndarray,
    probabilidad: np.ndarray,
    prediccion: np.ndarray,
    umbral: float = 0.5,
) -> dict:
    tn, fp, fn, tp = confusion_matrix(real, prediccion, labels=[False, True]).ravel()
    return {
        "auc": redondear(roc_auc_score(real, probabilidad)),
        "accuracy": redondear(accuracy_score(real, prediccion)),
        "precision": redondear(precision_score(real, prediccion, zero_division=0)),
        "recall": redondear(recall_score(real, prediccion, zero_division=0)),
        "f1": redondear(f1_score(real, prediccion, zero_division=0)),
        "umbral": umbral,
        "matriz_confusion": {
            "verdaderos_negativos": int(tn),
            "falsos_positivos": int(fp),
            "falsos_negativos": int(fn),
            "verdaderos_positivos": int(tp),
        },
    }


def validacion_cruzada_mae(modelo, X: np.ndarray, y: np.ndarray, cv) -> dict:
    puntajes = cross_val_score(
        modelo,
        X,
        y,
        cv=cv,
        scoring="neg_mean_absolute_error",
        n_jobs=-1,
    )
    return {
        "mae_media": redondear(-puntajes.mean()),
        "mae_desviacion": redondear(puntajes.std()),
        "folds": int(len(puntajes)),
    }


def validacion_cruzada_auc(modelo, X: np.ndarray, y: np.ndarray, cv) -> dict:
    puntajes = cross_val_score(
        modelo,
        X,
        y,
        cv=cv,
        scoring="roc_auc",
        n_jobs=-1,
    )
    return {
        "auc_media": redondear(puntajes.mean()),
        "auc_desviacion": redondear(puntajes.std()),
        "folds": int(len(puntajes)),
    }


def exportar_arbol(arbol) -> list[dict]:
    """Exporta un árbol de regresión al formato que consume Node.js."""
    nodos: list[dict] = []
    for i in range(arbol.node_count):
        izquierda = int(arbol.children_left[i])
        derecha = int(arbol.children_right[i])
        if izquierda == -1 and derecha == -1:
            nodos.append({"v": round(float(arbol.value[i][0][0]), 4)})
        else:
            nodos.append({
                "f": int(arbol.feature[i]),
                "t": round(float(arbol.threshold[i]), 6),
                "l": izquierda,
                "r": derecha,
            })
    return nodos


def exportar_arbol_clasificacion(arbol) -> list[dict]:
    """Exporta un árbol binario con P(clase positiva) en cada hoja."""
    nodos: list[dict] = []
    for i in range(arbol.node_count):
        izquierda = int(arbol.children_left[i])
        derecha = int(arbol.children_right[i])
        if izquierda == -1 and derecha == -1:
            nodos.append({"v": round(float(arbol.value[i][0][1]), 6)})
        else:
            nodos.append({
                "f": int(arbol.feature[i]),
                "t": round(float(arbol.threshold[i]), 6),
                "l": izquierda,
                "r": derecha,
            })
    return nodos


def heuristica_eta(fila: dict) -> float:
    """Fórmula heurística anterior del backend, usada como línea base."""
    if fila["es_delivery"]:
        eta = (
            10
            + (fila["distancia_km"] / 22.0) * 60.0
            + fila["carga_cocina"] * 2.0
            - fila["repartidores_disponibles"] * 1.5
        )
    else:
        eta = 10 + fila["carga_cocina"] * 2.0
    return float(max(10, min(90, round(eta))))


def describir_entorno(ruta_excel: Path, semilla: int) -> dict:
    return {
        "comando": "python ml/entrenar_modelos_excel.py",
        "semilla_global": semilla,
        "excel": {
            "ruta": ruta_excel.relative_to(REPO_DIR).as_posix()
            if ruta_excel.is_relative_to(REPO_DIR)
            else str(ruta_excel),
            "sha256": sha256_archivo(ruta_excel),
            "tamano_bytes": ruta_excel.stat().st_size,
        },
        "entorno": {
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scikit_learn": sklearn.__version__,
            "openpyxl": openpyxl.__version__,
            "plataforma": platform.platform(),
        },
        "nota": (
            "Datos simulados con fines académicos. Las métricas son "
            "reproducibles mientras no cambie el Excel ni las versiones."
        ),
    }


def entrenar_eta(filas: list[dict], semilla: int) -> tuple[dict, dict]:
    datos: list[dict] = []
    descartadas = 0
    for bruto in filas:
        try:
            fila = {nombre: float(bruto[nombre]) for nombre in ETA_FEATURES}
            fila["es_fin_semana"] = int(bool(bruto["es_fin_semana"]))
            fila["es_delivery"] = int(bool(bruto["es_delivery"]))
            objetivo = float(bruto["minutos_entrega"])
        except (KeyError, TypeError, ValueError):
            descartadas += 1
            continue
        if objetivo <= 0:
            descartadas += 1
            continue
        fila["minutos_entrega"] = objetivo
        fila["fecha"] = bruto.get("fecha")
        datos.append(fila)

    if len(datos) < 100:
        raise SystemExit(
            f"ML_ETA tiene {len(datos)} filas válidas; se necesitan al menos 100."
        )

    X = np.array([[fila[nombre] for nombre in ETA_FEATURES] for fila in datos], dtype=float)
    y = np.array([fila["minutos_entrega"] for fila in datos], dtype=float)
    indices = np.arange(len(y))

    X_train, X_test, y_train, y_test, idx_train, idx_test = train_test_split(
        X,
        y,
        indices,
        test_size=0.20,
        random_state=semilla,
        shuffle=True,
    )

    hiperparametros = {
        "n_estimators": 60,
        "max_depth": 7,
        "min_samples_leaf": 4,
        "max_features": 1.0,
        "random_state": semilla,
    }
    modelo = RandomForestRegressor(
        **hiperparametros,
        n_jobs=-1,
        oob_score=True,
        bootstrap=True,
    )
    modelo.fit(X_train, y_train)
    prediccion = modelo.predict(X_test)

    metricas_modelo = metricas_regresion(y_test, prediccion)
    prediccion_redondeada = np.clip(np.rint(prediccion), ETA_RANGO[0], ETA_RANGO[1])
    mae_redondeado = redondear(mean_absolute_error(y_test, prediccion_redondeada))

    heuristico = np.array([heuristica_eta(datos[i]) for i in idx_test], dtype=float)
    metricas_heuristica = metricas_regresion(y_test, heuristico)
    mejora = (
        (metricas_heuristica["mae"] - metricas_modelo["mae"])
        / metricas_heuristica["mae"]
        * 100.0
    )

    # Intervalo actual del backend: media de árboles ± 1.645 desviaciones.
    predicciones_arboles = np.vstack([
        estimador.predict(X_test) for estimador in modelo.estimators_
    ])
    media_arboles = predicciones_arboles.mean(axis=0)
    desviacion_arboles = predicciones_arboles.std(axis=0)
    margen_actual = 1.645 * desviacion_arboles
    cobertura_actual = float(
        np.mean(np.abs(y_test - media_arboles) <= margen_actual)
    )
    ancho_actual = float(np.mean(2.0 * margen_actual))

    # Intervalo calibrado: suma el ruido residual estimado con OOB.
    sigma_residual = float(np.nanstd(y_train - modelo.oob_prediction_))
    margen_calibrado = 1.645 * np.sqrt(desviacion_arboles ** 2 + sigma_residual ** 2)
    cobertura_calibrada = float(
        np.mean(np.abs(y_test - media_arboles) <= margen_calibrado)
    )
    ancho_calibrado = float(np.mean(2.0 * margen_calibrado))

    # Comparación de algoritmos con validación cruzada SOLO sobre entrenamiento.
    cv = KFold(n_splits=5, shuffle=True, random_state=semilla)
    comparacion = {
        "RandomForest_elegido": validacion_cruzada_mae(
            RandomForestRegressor(**hiperparametros, n_jobs=-1), X_train, y_train, cv
        ),
        "Ridge": validacion_cruzada_mae(
            make_pipeline(StandardScaler(), Ridge(alpha=1.0)), X_train, y_train, cv
        ),
        "HistGradientBoosting": validacion_cruzada_mae(
            HistGradientBoostingRegressor(
                max_iter=200,
                max_depth=4,
                learning_rate=0.08,
                random_state=semilla,
            ),
            X_train,
            y_train,
            cv,
        ),
    }

    # Validación temporal: primeras fechas para entrenar, últimas para probar.
    fechas = np.array([fila["fecha"] for fila in datos], dtype=object)
    fechas_unicas = sorted({fecha for fecha in fechas if fecha is not None})
    validacion_temporal = None
    if len(fechas_unicas) >= 10:
        corte = fechas_unicas[int(len(fechas_unicas) * 0.80)]
        mascara_train = np.array([
            fecha is not None and fecha < corte for fecha in fechas
        ])
        mascara_test = np.array([
            fecha is not None and fecha >= corte for fecha in fechas
        ])
        if mascara_train.sum() >= 100 and mascara_test.sum() >= 20:
            modelo_temporal = RandomForestRegressor(
                **hiperparametros, n_jobs=-1
            )
            modelo_temporal.fit(X[mascara_train], y[mascara_train])
            prediccion_temporal = modelo_temporal.predict(X[mascara_test])
            metricas_temporales = metricas_regresion(
                y[mascara_test], prediccion_temporal
            )
            validacion_temporal = {
                "metodo": "ultimas_20_por_ciento_fechas",
                "fecha_corte": str(corte)[:10],
                "n_entrenamiento": int(mascara_train.sum()),
                "n_prueba": int(mascara_test.sum()),
                **metricas_temporales,
            }

    importancias = {
        nombre: redondear(valor)
        for nombre, valor in zip(ETA_FEATURES, modelo.feature_importances_)
    }

    metricas = {
        "n_entrenamiento": int(len(X_train)),
        "n_prueba": int(len(X_test)),
        **{f"mae_modelo": metricas_modelo["mae"],
           "rmse_modelo": metricas_modelo["rmse"],
           "r2_modelo": metricas_modelo["r2"]},
        "mae_modelo_redondeado": mae_redondeado,
        "mae_heuristico": metricas_heuristica["mae"],
        "rmse_heuristico": metricas_heuristica["rmse"],
        "r2_heuristico": metricas_heuristica["r2"],
        "mejora_mae_porcentaje": redondear(mejora),
        "cobertura_intervalo_actual": redondear(cobertura_actual),
        "ancho_medio_intervalo_actual": redondear(ancho_actual),
        "cobertura_intervalo_calibrado": redondear(cobertura_calibrada),
        "ancho_medio_intervalo_calibrado": redondear(ancho_calibrado),
        "sigma_residual_oob": redondear(sigma_residual),
    }

    seccion_metricas = {
        "version": VERSION_ETA,
        "algoritmo": "RandomForestRegressor",
        "dataset": DATASET,
        "hoja": "ML_ETA",
        "features": ETA_FEATURES,
        "target": "minutos_entrega",
        "hiperparametros": hiperparametros,
        "split": {
            "tipo": "holdout_aleatorio_80_20",
            "semilla": semilla,
            "n_entrenamiento": int(len(X_train)),
            "n_prueba": int(len(X_test)),
        },
        "datos": {
            "filas_leidas": len(filas),
            "filas_usadas": len(datos),
            "filas_descartadas": descartadas,
            "fecha_min": str(min(fechas_unicas))[:10] if fechas_unicas else None,
            "fecha_max": str(max(fechas_unicas))[:10] if fechas_unicas else None,
            "target_media": redondear(float(y.mean())),
            "target_desviacion": redondear(float(y.std())),
            "target_min": redondear(float(y.min())),
            "target_max": redondear(float(y.max())),
        },
        "metricas": metricas,
        "comparacion_modelos": comparacion,
        "validacion_temporal": validacion_temporal,
        "importancia_features": importancias,
        "nota": (
            "El R2 es moderado porque minutos_entrega contiene ruido operativo "
            "irreducible. El modelo supera claramente a la heurística, pero el "
            "intervalo actual del backend (solo dispersión de árboles) queda "
            "subcalibrado; el intervalo calibrado usa sigma residual OOB."
        ),
    }

    payload_modelo = {
        "version": VERSION_ETA,
        "algoritmo": "RandomForestRegressor",
        "dataset": DATASET,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "features": ETA_FEATURES,
        "target": "minutos_entrega",
        "rango": list(ETA_RANGO),
        "n_estimators": int(modelo.n_estimators),
        "max_depth": int(modelo.max_depth),
        "sigma_residual_oob": redondear(sigma_residual),
        "metricas": metricas,
        "importancia_features": importancias,
        "arboles": [
            {"nodos": exportar_arbol(estimador.tree_)}
            for estimador in modelo.estimators_
        ],
    }

    return seccion_metricas, payload_modelo


def construir_matriz_demanda(filas: list[dict]) -> tuple[np.ndarray, np.ndarray, list[str], list[str]]:
    franjas = sorted({str(fila["franja"]) for fila in filas})
    dias = list(range(7))
    nombres = (
        DEMANDA_NUMERICAS
        + [f"franja_{franja}" for franja in franjas[1:]]
        + [f"dia_{dia}" for dia in dias[1:]]
    )
    matriz = []
    for fila in filas:
        vector = [float(fila[nombre]) for nombre in DEMANDA_NUMERICAS]
        vector[-1] = float(bool(fila["es_fin_semana"]))
        vector += [1.0 if str(fila["franja"]) == franja else 0.0 for franja in franjas[1:]]
        vector += [1.0 if int(fila["dia_semana"]) == dia else 0.0 for dia in dias[1:]]
        matriz.append(vector)
    return np.array(matriz, dtype=float), np.array(
        [float(fila["vendido"]) for fila in filas], dtype=float
    ), nombres, franjas


def entrenar_demanda(filas: list[dict], semilla: int) -> tuple[dict, dict]:
    datos = []
    descartadas = 0
    for bruto in filas:
        try:
            objetivo = float(bruto["vendido"])
            vector = {nombre: float(bruto[nombre]) for nombre in DEMANDA_NUMERICAS}
            vector["es_fin_semana"] = int(bool(bruto["es_fin_semana"]))
            franja = str(bruto["franja"])
            dia = int(bruto["dia_semana"])
            fecha = bruto["fecha"]
            if objetivo < 0 or fecha is None:
                raise ValueError("objetivo o fecha inválidos")
        except (KeyError, TypeError, ValueError):
            descartadas += 1
            continue
        vector.update({
            "vendido": objetivo,
            "franja": franja,
            "dia_semana": dia,
            "fecha": fecha,
        })
        datos.append(vector)

    if len(datos) < 100:
        raise SystemExit(
            f"ML_Demanda tiene {len(datos)} filas válidas; se necesitan al menos 100."
        )

    datos.sort(key=lambda fila: (fila["fecha"], fila["franja"]))
    ultima_fecha = max(fila["fecha"] for fila in datos)
    # El Excel se genera a las 20:00 del último día: sus franjas están incompletas.
    datos = [fila for fila in datos if fila["fecha"] < ultima_fecha]
    X, y, nombres_features, franjas = construir_matriz_demanda(datos)
    fechas_ordenadas = [fila["fecha"] for fila in datos]

    fechas_unicas = sorted(set(fechas_ordenadas))
    dias_prueba = max(1, int(round(len(fechas_unicas) * 0.20)))
    fecha_corte = fechas_unicas[-dias_prueba]
    mascara_test = np.array([fecha >= fecha_corte for fecha in fechas_ordenadas])
    mascara_train = ~mascara_test
    if mascara_train.sum() < 50 or mascara_test.sum() < 10:
        raise SystemExit("No hay suficientes filas para el split temporal de demanda.")

    X_train, y_train = X[mascara_train], y[mascara_train]
    X_test, y_test = X[mascara_test], y[mascara_test]

    # Selección de alpha con validación temporal SOLO sobre entrenamiento.
    tscv = TimeSeriesSplit(n_splits=5)
    comparacion_alphas = {}
    for alpha in (0.01, 0.1, 1.0, 3.0):
        modelo_alpha = make_pipeline(
            StandardScaler(),
            PoissonRegressor(alpha=alpha, max_iter=1000),
        )
        metricas_alpha = validacion_cruzada_mae(modelo_alpha, X_train, y_train, tscv)
        comparacion_alphas[str(alpha)] = metricas_alpha
    mejor_alpha = float(min(
        comparacion_alphas,
        key=lambda valor: comparacion_alphas[valor]["mae_media"],
    ))

    modelo = make_pipeline(
        StandardScaler(),
        PoissonRegressor(alpha=mejor_alpha, max_iter=1000),
    )
    modelo.fit(X_train, y_train)
    prediccion = modelo.predict(X_test)
    metricas_modelo = metricas_regresion(y_test, prediccion)
    prediccion_redondeada = np.rint(np.clip(prediccion, 0, None))
    mae_redondeado = redondear(mean_absolute_error(y_test, prediccion_redondeada))

    # Líneas base: heurística actual y lags simples.
    base_esperado = X_test[:, nombres_features.index("esperado")]
    base_promedio_7d = X_test[:, nombres_features.index("promedio_7d_misma_franja")]
    base_ayer = X_test[:, nombres_features.index("vendido_ayer_misma_franja")]
    metricas_esperado = metricas_regresion(y_test, base_esperado)
    metricas_promedio_7d = metricas_regresion(y_test, base_promedio_7d)
    metricas_ayer = metricas_regresion(y_test, base_ayer)
    mejora = (
        (metricas_esperado["mae"] - metricas_modelo["mae"])
        / metricas_esperado["mae"]
        * 100.0
    )

    # Comparación con Ridge sobre el mismo split de entrenamiento.
    comparacion_modelos = {
        "Poisson_elegido": validacion_cruzada_mae(
            make_pipeline(
                StandardScaler(),
                PoissonRegressor(alpha=mejor_alpha, max_iter=1000),
            ),
            X_train,
            y_train,
            TimeSeriesSplit(n_splits=5),
        ),
        "Ridge": validacion_cruzada_mae(
            make_pipeline(StandardScaler(), Ridge(alpha=1.0)),
            X_train,
            y_train,
            TimeSeriesSplit(n_splits=5),
        ),
    }

    escalador = modelo.named_steps["standardscaler"]
    poisson = modelo.named_steps["poissonregressor"]
    coeficientes = {
        nombre: redondear(coeficiente)
        for nombre, coeficiente in zip(nombres_features, poisson.coef_)
    }

    metricas = {
        "n_entrenamiento": int(len(X_train)),
        "n_prueba": int(len(X_test)),
        **{f"mae_modelo": metricas_modelo["mae"],
           "rmse_modelo": metricas_modelo["rmse"],
           "r2_modelo": metricas_modelo["r2"]},
        "mae_modelo_redondeado": mae_redondeado,
        "mae_baseline_esperado": metricas_esperado["mae"],
        "rmse_baseline_esperado": metricas_esperado["rmse"],
        "r2_baseline_esperado": metricas_esperado["r2"],
        "mae_baseline_promedio_7d": metricas_promedio_7d["mae"],
        "mae_baseline_ayer": metricas_ayer["mae"],
        "mejora_mae_porcentaje": redondear(mejora),
    }

    seccion_metricas = {
        "version": VERSION_DEMANDA,
        "algoritmo": "PoissonRegressor",
        "dataset": DATASET,
        "hoja": "ML_Demanda",
        "features": nombres_features,
        "features_numericas": DEMANDA_NUMERICAS,
        "categoricas": {
            "franja": franjas,
            "dia_semana": list(range(7)),
        },
        "target": "vendido",
        "hiperparametros": {
            "alpha": mejor_alpha,
            "max_iter": 1000,
            "encoding": "one-hot con primera categoría como referencia",
        },
        "split": {
            "tipo": "temporal_ultimas_20_por_ciento_fechas",
            "fecha_corte": str(fecha_corte)[:10],
            "n_entrenamiento": int(mascara_train.sum()),
            "n_prueba": int(mascara_test.sum()),
            "dias_entrenamiento": len(fechas_unicas) - dias_prueba,
            "dias_prueba": dias_prueba,
        },
        "datos": {
            "filas_leidas": len(filas),
            "filas_usadas": len(datos),
            "filas_descartadas": descartadas,
            "fecha_min": str(fechas_unicas[0])[:10],
            "fecha_max": str(fechas_unicas[-1])[:10],
            "ultima_fecha_excluida": str(ultima_fecha)[:10],
            "motivo_exclusion": "Último día incompleto: el Excel se generó a las 20:00.",
            "target_media": redondear(float(y.mean())),
            "target_desviacion": redondear(float(y.std())),
            "target_min": redondear(float(y.min())),
            "target_max": redondear(float(y.max())),
        },
        "metricas": metricas,
        "comparacion_alphas": comparacion_alphas,
        "comparacion_modelos": comparacion_modelos,
        "coeficientes": coeficientes,
        "nota": (
            "El split es temporal para no evaluar con días ya vistos y se "
            "excluye el último día parcial. La heurística 'esperado' es una "
            "línea base fuerte; el modelo la mejora moderadamente. Predicciones "
            "negativas se recortan a 0."
        ),
    }

    payload_modelo = {
        "version": VERSION_DEMANDA,
        "algoritmo": "PoissonRegressor",
        "dataset": DATASET,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "features": nombres_features,
        "features_numericas": DEMANDA_NUMERICAS,
        "categoricas": {
            "franja": franjas,
            "dia_semana": list(range(7)),
        },
        "target": "vendido",
        "rango": [0, int(y.max())],
        "media": [redondear(valor, 6) for valor in escalador.mean_],
        "escala": [redondear(valor, 6) for valor in escalador.scale_],
        "coeficientes": [redondear(valor, 6) for valor in poisson.coef_],
        "intercepto": redondear(poisson.intercept_, 6),
        "metricas": metricas,
    }

    return seccion_metricas, payload_modelo


def entrenar_ventas(filas: list[dict], semilla: int) -> tuple[dict, dict]:
    datos: list[dict] = []
    descartadas = 0
    for bruto in filas:
        try:
            fila = {
                "fecha": bruto["fecha"],
                "dia_semana": int(bruto["dia_semana"]),
                "mes": int(bruto["mes"]),
                "es_fin_semana": int(bool(bruto["es_fin_semana"])),
                "ventas": float(bruto["ventas"]),
                "ventas_ayer": float(bruto["ventas_ayer"]),
                "pedidos_ayer": float(bruto["pedidos_ayer"]),
                "ticket_ayer": float(bruto["ticket_ayer"]),
                "ventas_prom_7d": float(bruto["ventas_prom_7d"]),
            }
        except (KeyError, TypeError, ValueError):
            descartadas += 1
            continue
        if fila["ventas"] <= 0 or fila["fecha"] is None:
            descartadas += 1
            continue
        datos.append(fila)

    if len(datos) < 30:
        raise SystemExit(
            f"ML_Ventas tiene {len(datos)} días válidos; se necesitan al menos 30."
        )

    datos.sort(key=lambda fila: fila["fecha"])
    ultima_fecha = max(fila["fecha"] for fila in datos)
    # El Excel se genera a las 20:00 del último día: ese día está incompleto.
    datos = [fila for fila in datos if fila["fecha"] < ultima_fecha]
    if len(datos) < 30:
        raise SystemExit("No hay suficientes días completos en ML_Ventas.")

    for indice, fila in enumerate(datos):
        # Se recalculan los lags con días previos para no depender del valor
        # que trae el Excel en la primera fila (donde aún no hay historia).
        previos = datos[max(0, indice - 7):indice]
        fila["ventas_prom_7d"] = (
            sum(previo["ventas"] for previo in previos) / len(previos)
            if previos else 0.0
        )
        fila["ventas_mismo_dia_semana_pasada"] = (
            datos[indice - 7]["ventas"] if indice >= 7 else fila["ventas_prom_7d"]
        )

    nombres_features = (
        ["mes", "es_fin_semana"]
        + [f"dia_{dia}" for dia in range(1, 7)]
        + [
            "ventas_ayer",
            "pedidos_ayer",
            "ticket_ayer",
            "ventas_prom_7d",
            "ventas_mismo_dia_semana_pasada",
        ]
    )

    matriz = []
    for fila in datos:
        vector = [float(fila["mes"]), float(fila["es_fin_semana"])]
        vector += [1.0 if fila["dia_semana"] == dia else 0.0 for dia in range(1, 7)]
        vector += [
            fila["ventas_ayer"],
            fila["pedidos_ayer"],
            fila["ticket_ayer"],
            fila["ventas_prom_7d"],
            fila["ventas_mismo_dia_semana_pasada"],
        ]
        matriz.append(vector)

    X = np.array(matriz, dtype=float)
    y = np.array([fila["ventas"] for fila in datos], dtype=float)
    fechas = [fila["fecha"] for fila in datos]
    fechas_unicas = sorted(set(fechas))
    dias_prueba = max(1, int(round(len(fechas_unicas) * 0.20)))
    fecha_corte = fechas_unicas[-dias_prueba]
    mascara_test = np.array([fecha >= fecha_corte for fecha in fechas])
    mascara_train = ~mascara_test

    X_train, y_train = X[mascara_train], y[mascara_train]
    X_test, y_test = X[mascara_test], y[mascara_test]

    hiperparametros = {
        "n_estimators": 300,
        "max_depth": 5,
        "min_samples_leaf": 5,
        "random_state": semilla,
    }
    modelo = RandomForestRegressor(**hiperparametros, n_jobs=-1)
    modelo.fit(X_train, y_train)
    prediccion = modelo.predict(X_test)
    metricas_modelo = metricas_regresion(y_test, prediccion)
    mae_modelo = metricas_modelo["mae"]
    mape_modelo = mape(y_test, prediccion)

    baselines = {}
    for nombre, valores in {
        "ventas_ayer": X_test[:, nombres_features.index("ventas_ayer")],
        "ventas_prom_7d": X_test[:, nombres_features.index("ventas_prom_7d")],
        "mismo_dia_semana_pasada": X_test[
            :, nombres_features.index("ventas_mismo_dia_semana_pasada")
        ],
    }.items():
        metricas_base = metricas_regresion(y_test, valores)
        metricas_base["mape"] = mape(y_test, valores)
        baselines[nombre] = metricas_base

    mejor_baseline_nombre = min(baselines, key=lambda nombre: baselines[nombre]["mae"])
    mejor_baseline = baselines[mejor_baseline_nombre]
    mejora = (mejor_baseline["mae"] - mae_modelo) / mejor_baseline["mae"] * 100.0

    cv = TimeSeriesSplit(n_splits=3)
    validacion = validacion_cruzada_mae(
        RandomForestRegressor(**hiperparametros, n_jobs=-1),
        X_train,
        y_train,
        cv,
    )

    importancias = {
        nombre: redondear(valor)
        for nombre, valor in zip(nombres_features, modelo.feature_importances_)
    }

    metricas = {
        "n_entrenamiento": int(len(X_train)),
        "n_prueba": int(len(X_test)),
        "mae_modelo": metricas_modelo["mae"],
        "rmse_modelo": metricas_modelo["rmse"],
        "r2_modelo": metricas_modelo["r2"],
        "mape_modelo": mape_modelo,
        "mejor_baseline": mejor_baseline_nombre,
        "mae_mejor_baseline": mejor_baseline["mae"],
        "rmse_mejor_baseline": mejor_baseline["rmse"],
        "r2_mejor_baseline": mejor_baseline["r2"],
        "mape_mejor_baseline": mejor_baseline["mape"],
        "mejora_mae_porcentaje": redondear(mejora),
    }

    seccion = {
        "version": VERSION_VENTAS,
        "algoritmo": "RandomForestRegressor",
        "dataset": DATASET,
        "hoja": "ML_Ventas",
        "features": nombres_features,
        "target": "ventas",
        "momento_prediccion": (
            "Inicio del día D: solo usa calendario y ventas/pedidos hasta D-1."
        ),
        "hiperparametros": hiperparametros,
        "split": {
            "tipo": "temporal_ultimos_20_por_ciento_dias",
            "fecha_corte": str(fecha_corte)[:10],
            "n_entrenamiento": int(mascara_train.sum()),
            "n_prueba": int(mascara_test.sum()),
            "dias_entrenamiento": len(fechas_unicas) - dias_prueba,
            "dias_prueba": dias_prueba,
        },
        "datos": {
            "filas_leidas": len(filas),
            "filas_usadas": len(datos),
            "filas_descartadas": descartadas,
            "fecha_min": str(fechas_unicas[0])[:10],
            "fecha_max": str(fechas_unicas[-1])[:10],
            "ultima_fecha_excluida": str(ultima_fecha)[:10],
            "motivo_exclusion": "Último día incompleto: el Excel se generó a las 20:00.",
            "target_media": redondear(float(y.mean())),
            "target_desviacion": redondear(float(y.std())),
            "target_min": redondear(float(y.min())),
            "target_max": redondear(float(y.max())),
        },
        "metricas": metricas,
        "baselines": baselines,
        "validacion_cruzada": validacion,
        "importancia_features": importancias,
        "nota": (
            "Modelo de pronóstico, no de explicación: excluye pedidos, ticket y "
            "merma del mismo día porque no se conocen al inicio de la jornada. "
            "Los lags se recalculan solo con días previos. La mejora se mide "
            "contra el mejor baseline (lag 7)."
        ),
    }

    payload_modelo = {
        "version": VERSION_VENTAS,
        "algoritmo": "RandomForestRegressor",
        "dataset": DATASET,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "features": nombres_features,
        "target": "ventas",
        "rango": [0, redondear(float(y.max()) * 1.5, 2)],
        "n_estimators": int(modelo.n_estimators),
        "max_depth": int(modelo.max_depth),
        "metricas": metricas,
        "importancia_features": importancias,
        "arboles": [
            {"nodos": exportar_arbol(estimador.tree_)}
            for estimador in modelo.estimators_
        ],
    }

    return seccion, payload_modelo


def entrenar_churn(filas: list[dict], semilla: int) -> tuple[dict, dict]:
    datos: list[dict] = []
    descartadas = 0
    for bruto in filas:
        try:
            fila = {
                "antiguedad_dias": float(bruto["antiguedad_dias"]),
                "pedidos_total": float(bruto["pedidos_total"]),
                "pedidos_entregados": float(bruto["pedidos_entregados"]),
                "gasto_total": float(bruto["gasto_total"]),
                "ticket_promedio": float(bruto["ticket_promedio"]),
                "dias_sin_pedido": float(bruto["dias_sin_pedido"]),
                "zona": str(bruto["zona"] or "OTROS"),
                "categoria_favorita": str(bruto["categoria_favorita"] or "SIN_DATO"),
                "riesgo_churn": bool(bruto["riesgo_churn"]),
            }
        except (KeyError, TypeError, ValueError):
            descartadas += 1
            continue
        datos.append(fila)

    if len(datos) < 100:
        raise SystemExit(
            f"ML_Clientes tiene {len(datos)} filas válidas; se necesitan al menos 100."
        )

    zonas = sorted({fila["zona"] for fila in datos})
    categorias = sorted({fila["categoria_favorita"] for fila in datos})
    nombres_features = (
        [
            "antiguedad_dias",
            "pedidos_total",
            "pedidos_entregados",
            "gasto_total",
            "ticket_promedio",
        ]
        + [f"zona_{zona}" for zona in zonas[1:]]
        + [f"categoria_{categoria}" for categoria in categorias[1:]]
    )

    matriz = []
    for fila in datos:
        vector = [
            fila["antiguedad_dias"],
            fila["pedidos_total"],
            fila["pedidos_entregados"],
            fila["gasto_total"],
            fila["ticket_promedio"],
        ]
        vector += [1.0 if fila["zona"] == zona else 0.0 for zona in zonas[1:]]
        vector += [
            1.0 if fila["categoria_favorita"] == categoria else 0.0
            for categoria in categorias[1:]
        ]
        matriz.append(vector)

    X = np.array(matriz, dtype=float)
    y = np.array([fila["riesgo_churn"] for fila in datos], dtype=bool)
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=semilla,
        stratify=y,
    )

    hiperparametros = {
        "n_estimators": 400,
        "max_depth": 5,
        "min_samples_leaf": 3,
        "class_weight": "balanced_subsample",
        "random_state": semilla,
    }
    modelo = RandomForestClassifier(**hiperparametros, n_jobs=-1)
    modelo.fit(X_train, y_train)
    probabilidad = modelo.predict_proba(X_test)[:, 1]
    prediccion = (probabilidad >= 0.5).astype(int)
    metricas_modelo = metricas_clasificacion(y_test, probabilidad, prediccion)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=semilla)
    validacion = validacion_cruzada_auc(
        RandomForestClassifier(**hiperparametros, n_jobs=-1),
        X_train,
        y_train,
        cv,
    )

    regla_recencia = np.array([fila["dias_sin_pedido"] > 30 for fila in datos])
    auditoria_fuga = {
        "variable_excluida": "dias_sin_pedido",
        "motivo": (
            "En este Excel riesgo_churn está definido exactamente como "
            "dias_sin_pedido > 30; incluirla daría una regla tautológica."
        ),
        "accuracy_regla": redondear(accuracy_score(y, regla_recencia)),
        "auc_regla": redondear(roc_auc_score(y, regla_recencia.astype(int))),
        "coincidencia_regla_target": redondear(float(np.mean(regla_recencia == y))),
    }

    importancias = {
        nombre: redondear(valor)
        for nombre, valor in zip(nombres_features, modelo.feature_importances_)
    }

    metricas = {
        "n_entrenamiento": int(len(X_train)),
        "n_prueba": int(len(X_test)),
        "positivos_entrenamiento": int(y_train.sum()),
        "positivos_prueba": int(y_test.sum()),
        "prevalencia": redondear(float(y.mean())),
        "accuracy_mayoria": redondear(float(max(y.mean(), 1 - y.mean()))),
        **metricas_modelo,
    }

    seccion = {
        "version": VERSION_CHURN,
        "algoritmo": "RandomForestClassifier",
        "dataset": DATASET,
        "hoja": "ML_Clientes",
        "features": nombres_features,
        "categoricas": {
            "zona": zonas,
            "categoria_favorita": categorias,
        },
        "target": "riesgo_churn",
        "clase_positiva": "cliente con más de 30 días sin pedido",
        "hiperparametros": hiperparametros,
        "split": {
            "tipo": "holdout_estratificado_80_20",
            "semilla": semilla,
            "n_entrenamiento": int(len(X_train)),
            "n_prueba": int(len(X_test)),
        },
        "datos": {
            "filas_leidas": len(filas),
            "filas_usadas": len(datos),
            "filas_descartadas": descartadas,
            "positivos": int(y.sum()),
            "negativos": int((~y).sum()),
        },
        "metricas": metricas,
        "validacion_cruzada": validacion,
        "auditoria_fuga": auditoria_fuga,
        "importancia_features": importancias,
        "nota": (
            "Modelo sin la variable de recencia para evitar la regla tautológica. "
            "La clase positiva es minoritaria (13 %); el umbral 0.5 prioriza "
            "precisión. Ajustar el umbral según el presupuesto de retención."
        ),
    }

    payload_modelo = {
        "tipo": "random_forest_clasificador",
        "version": VERSION_CHURN,
        "algoritmo": "RandomForestClassifier",
        "dataset": DATASET,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "features": nombres_features,
        "categoricas": {
            "zona": zonas,
            "categoria_favorita": categorias,
        },
        "target": "riesgo_churn",
        "umbral": 0.5,
        "metricas": metricas,
        "importancia_features": importancias,
        "arboles": [
            {"nodos": exportar_arbol_clasificacion(estimador.tree_)}
            for estimador in modelo.estimators_
        ],
    }

    return seccion, payload_modelo


def construir_matriz_credito(datos: list[dict], finalidades: list[str]) -> list[list[float]]:
    matriz = []
    for fila in datos:
        vector = [fila[nombre] for nombre in CREDITO_NUMERICAS]
        vector += [float(fila["garantia"]), float(fila["documentos_completos"])]
        vector += [
            1.0 if fila["finalidad"] == finalidad else 0.0
            for finalidad in finalidades[1:]
        ]
        matriz.append(vector)
    return matriz


def nombres_features_credito(finalidades: list[str]) -> list[str]:
    return (
        CREDITO_NUMERICAS
        + ["garantia", "documentos_completos"]
        + [f"finalidad_{finalidad}" for finalidad in finalidades[1:]]
    )


def limpiar_credito(filas: list[dict]) -> tuple[list[dict], int]:
    datos: list[dict] = []
    descartadas = 0
    for bruto in filas:
        try:
            fila = {nombre: float(bruto[nombre]) for nombre in CREDITO_NUMERICAS}
            fila["garantia"] = int(bool(bruto["garantia"]))
            fila["documentos_completos"] = int(bool(bruto["documentos_completos"]))
            fila["finalidad"] = str(bruto["finalidad"] or "SIN_DATO")
            fila["aprobado"] = bool(bruto["aprobado"])
            fila["mora_30d"] = (
                None if bruto["mora_30d"] is None else bool(bruto["mora_30d"])
            )
        except (KeyError, TypeError, ValueError):
            descartadas += 1
            continue
        datos.append(fila)
    return datos, descartadas


def entrenar_credito_aprobado(filas: list[dict], semilla: int) -> tuple[dict, dict]:
    datos, descartadas = limpiar_credito(filas)
    if len(datos) < 100:
        raise SystemExit(
            f"ML_Credito tiene {len(datos)} filas válidas; se necesitan al menos 100."
        )

    finalidades = sorted({fila["finalidad"] for fila in datos})
    nombres_features = nombres_features_credito(finalidades)
    X = np.array(construir_matriz_credito(datos, finalidades), dtype=float)
    y = np.array([fila["aprobado"] for fila in datos], dtype=bool)

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=semilla,
        stratify=y,
    )

    hiperparametros = {
        "class_weight": "balanced",
        "max_iter": 3000,
        "random_state": semilla,
    }
    modelo = make_pipeline(
        StandardScaler(),
        LogisticRegression(**hiperparametros),
    )
    modelo.fit(X_train, y_train)
    probabilidad = modelo.predict_proba(X_test)[:, 1]
    prediccion = (probabilidad >= 0.5).astype(int)
    metricas_modelo = metricas_clasificacion(y_test, probabilidad, prediccion)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=semilla)
    comparacion = {
        "LogisticRegression_elegida": validacion_cruzada_auc(
            make_pipeline(
                StandardScaler(),
                LogisticRegression(**hiperparametros),
            ),
            X_train,
            y_train,
            cv,
        ),
        "RandomForest": validacion_cruzada_auc(
            RandomForestClassifier(
                n_estimators=400,
                max_depth=5,
                min_samples_leaf=3,
                class_weight="balanced_subsample",
                random_state=semilla,
                n_jobs=-1,
            ),
            X_train,
            y_train,
            cv,
        ),
        "HistGradientBoosting": validacion_cruzada_auc(
            HistGradientBoostingClassifier(
                max_iter=300,
                max_depth=3,
                learning_rate=0.05,
                class_weight="balanced",
                random_state=semilla,
            ),
            X_train,
            y_train,
            cv,
        ),
    }

    escalador = modelo.named_steps["standardscaler"]
    logit = modelo.named_steps["logisticregression"]
    coeficientes = {
        nombre: redondear(coeficiente)
        for nombre, coeficiente in zip(nombres_features, logit.coef_[0])
    }

    metricas = {
        "n_entrenamiento": int(len(X_train)),
        "n_prueba": int(len(X_test)),
        "positivos_entrenamiento": int(y_train.sum()),
        "positivos_prueba": int(y_test.sum()),
        "prevalencia": redondear(float(y.mean())),
        "accuracy_mayoria": redondear(float(max(y.mean(), 1 - y.mean()))),
        **metricas_modelo,
    }

    seccion = {
        "version": VERSION_CREDITO_APROBADO,
        "algoritmo": "LogisticRegression",
        "dataset": DATASET,
        "hoja": "ML_Credito",
        "features": nombres_features,
        "categoricas": {"finalidad": finalidades},
        "target": "aprobado",
        "clase_positiva": "solicitud aprobada",
        "hiperparametros": hiperparametros,
        "split": {
            "tipo": "holdout_estratificado_80_20",
            "semilla": semilla,
            "n_entrenamiento": int(len(X_train)),
            "n_prueba": int(len(X_test)),
        },
        "datos": {
            "filas_leidas": len(filas),
            "filas_usadas": len(datos),
            "filas_descartadas": descartadas,
            "aprobados": int(y.sum()),
            "no_aprobados": int((~y).sum()),
        },
        "metricas": metricas,
        "comparacion_modelos": comparacion,
        "coeficientes": coeficientes,
        "auditoria_fuga": {
            "variables_excluidas": ["estado", "mora_30d"],
            "motivo": (
                "estado define directamente aprobado; mora_30d solo existe "
                "después de aprobar la solicitud."
            ),
        },
        "nota": (
            "Modelo tipo scorecard. El AUC es alto porque el Excel construye "
            "aprobado a partir de score_historial y ratio_cuota_ingreso con ruido. "
            "No usar como decisión crediticia real."
        ),
    }

    payload_modelo = {
        "tipo": "logistico",
        "version": VERSION_CREDITO_APROBADO,
        "algoritmo": "LogisticRegression",
        "dataset": DATASET,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "features": nombres_features,
        "categoricas": {"finalidad": finalidades},
        "target": "aprobado",
        "media": [redondear(valor, 6) for valor in escalador.mean_],
        "escala": [redondear(valor, 6) for valor in escalador.scale_],
        "coeficientes": [redondear(valor, 6) for valor in logit.coef_[0]],
        "intercepto": redondear(logit.intercept_[0], 6),
        "umbral": 0.5,
        "metricas": metricas,
    }

    return seccion, payload_modelo


def entrenar_credito_mora(filas: list[dict], semilla: int) -> tuple[dict, dict]:
    datos, descartadas = limpiar_credito(filas)
    aprobados = [
        fila for fila in datos
        if fila["aprobado"] and fila["mora_30d"] is not None
    ]
    if len(aprobados) < 50:
        raise SystemExit(
            f"ML_Credito tiene {len(aprobados)} solicitudes aprobadas; "
            "se necesitan al menos 50 para modelar mora."
        )

    finalidades = sorted({fila["finalidad"] for fila in aprobados})
    nombres_features = nombres_features_credito(finalidades)
    X = np.array(construir_matriz_credito(aprobados, finalidades), dtype=float)
    y = np.array([fila["mora_30d"] for fila in aprobados], dtype=bool)

    hiperparametros = {
        "n_estimators": 400,
        "max_depth": 3,
        "min_samples_leaf": 4,
        "class_weight": "balanced_subsample",
        "random_state": semilla,
    }
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=semilla)
    modelo_evaluacion = RandomForestClassifier(**hiperparametros, n_jobs=-1)
    probabilidad_oof = cross_val_predict(
        modelo_evaluacion,
        X,
        y,
        cv=cv,
        method="predict_proba",
        n_jobs=-1,
    )[:, 1]
    prediccion_oof = (probabilidad_oof >= 0.5).astype(int)
    metricas_oof = metricas_clasificacion(y, probabilidad_oof, prediccion_oof)

    validacion = validacion_cruzada_auc(
        RandomForestClassifier(**hiperparametros, n_jobs=-1),
        X,
        y,
        cv,
    )
    comparacion = {
        "RandomForest_elegido": validacion,
        "LogisticRegression": validacion_cruzada_auc(
            make_pipeline(
                StandardScaler(),
                LogisticRegression(
                    class_weight="balanced",
                    max_iter=3000,
                    random_state=semilla,
                ),
            ),
            X,
            y,
            cv,
        ),
    }

    # Referencia con holdout pequeño; la métrica principal es OOF.
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=semilla,
        stratify=y,
    )
    modelo_holdout = RandomForestClassifier(**hiperparametros, n_jobs=-1)
    modelo_holdout.fit(X_train, y_train)
    probabilidad_test = modelo_holdout.predict_proba(X_test)[:, 1]
    prediccion_test = (probabilidad_test >= 0.5).astype(int)
    holdout = {
        "n_prueba": int(len(X_test)),
        "positivos_prueba": int(y_test.sum()),
        **metricas_clasificacion(y_test, probabilidad_test, prediccion_test),
    }

    # El artefacto final se entrena con todas las solicitudes aprobadas.
    modelo_final = RandomForestClassifier(**hiperparametros, n_jobs=-1)
    modelo_final.fit(X, y)

    importancias = {
        nombre: redondear(valor)
        for nombre, valor in zip(nombres_features, modelo_final.feature_importances_)
    }

    metricas = {
        "n_total": int(len(y)),
        "positivos": int(y.sum()),
        "negativos": int((~y).sum()),
        "prevalencia": redondear(float(y.mean())),
        "accuracy_mayoria": redondear(float(max(y.mean(), 1 - y.mean()))),
        **metricas_oof,
    }

    seccion = {
        "version": VERSION_CREDITO_MORA,
        "algoritmo": "RandomForestClassifier",
        "dataset": DATASET,
        "hoja": "ML_Credito",
        "features": nombres_features,
        "categoricas": {"finalidad": finalidades},
        "target": "mora_30d",
        "clase_positiva": "mora mayor a 30 días",
        "hiperparametros": hiperparametros,
        "split": {
            "tipo": "validacion_cruzada_estratificada_5fold",
            "semilla": semilla,
            "n_total": int(len(y)),
        },
        "datos": {
            "filas_leidas": len(filas),
            "solicitudes_aprobadas": len(aprobados),
            "filas_descartadas": descartadas,
            "mora_positiva": int(y.sum()),
            "mora_negativa": int((~y).sum()),
        },
        "metricas": metricas,
        "validacion_cruzada": validacion,
        "comparacion_modelos": comparacion,
        "holdout_referencia": holdout,
        "importancia_features": importancias,
        "auditoria_fuga": {
            "variables_excluidas": ["aprobado", "estado", "mora_30d"],
            "motivo": (
                "Se modela solo sobre solicitudes ya aprobadas; aprobado/estado "
                "son criterios de selección y mora_30d es el target."
            ),
        },
        "nota": (
            "Solo 99 aprobados y 21 morosos: métricas inestables. AUC OOF cercano "
            "a 0.64. El umbral 0.5 con class_weight='balanced' prioriza recall, "
            "por eso la accuracy queda por debajo de la clase mayoritaria. Usar "
            "solo como tamiz académico, nunca como decisión real."
        ),
    }

    payload_modelo = {
        "tipo": "random_forest_clasificador",
        "version": VERSION_CREDITO_MORA,
        "algoritmo": "RandomForestClassifier",
        "dataset": DATASET,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "features": nombres_features,
        "categoricas": {"finalidad": finalidades},
        "target": "mora_30d",
        "umbral": 0.5,
        "metricas": metricas,
        "importancia_features": importancias,
        "arboles": [
            {"nodos": exportar_arbol_clasificacion(estimador.tree_)}
            for estimador in modelo_final.estimators_
        ],
    }

    return seccion, payload_modelo


def escribir_json(ruta: Path, contenido: dict, compacto: bool = False) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with ruta.open("w", encoding="utf-8") as f:
        if compacto:
            json.dump(contenido, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(contenido, f, ensure_ascii=False, indent=2)
            f.write("\n")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(
        description=(
            "Entrena ETA, demanda, ventas, churn y crédito desde el Excel "
            "de simulación de Crocanti"
        )
    )
    parser.add_argument(
        "--excel",
        type=Path,
        default=EXCEL_POR_DEFECTO,
        help=f"Ruta del Excel (por defecto: {EXCEL_POR_DEFECTO})",
    )
    parser.add_argument(
        "--salida",
        type=Path,
        default=SALIDA_POR_DEFECTO,
        help=f"Carpeta de salida (por defecto: {SALIDA_POR_DEFECTO})",
    )
    parser.add_argument(
        "--semilla",
        type=int,
        default=SEMILLA,
        help=f"Semilla para splits y modelos (por defecto: {SEMILLA})",
    )
    args = parser.parse_args()

    ruta_excel = args.excel.resolve()
    if not ruta_excel.exists():
        raise SystemExit(f"No existe el Excel: {ruta_excel}")

    entorno = describir_entorno(ruta_excel, args.semilla)
    libro = openpyxl.load_workbook(ruta_excel, data_only=True, read_only=True)

    print(f"Excel: {ruta_excel}")
    print(f"Semilla: {args.semilla}")

    filas_eta = leer_hoja(libro, "ML_ETA")
    print(f"ML_ETA: {len(filas_eta)} filas")
    seccion_eta, modelo_eta = entrenar_eta(filas_eta, args.semilla)
    seccion_eta["entrenado_en"] = modelo_eta["entrenado_en"]
    seccion_eta["reproducibilidad"] = entorno

    filas_demanda = leer_hoja(libro, "ML_Demanda")
    print(f"ML_Demanda: {len(filas_demanda)} filas")
    seccion_demanda, modelo_demanda = entrenar_demanda(filas_demanda, args.semilla)
    seccion_demanda["entrenado_en"] = modelo_demanda["entrenado_en"]
    seccion_demanda["reproducibilidad"] = entorno

    filas_ventas = leer_hoja(libro, "ML_Ventas")
    print(f"ML_Ventas: {len(filas_ventas)} filas")
    seccion_ventas, modelo_ventas = entrenar_ventas(filas_ventas, args.semilla)
    seccion_ventas["entrenado_en"] = modelo_ventas["entrenado_en"]
    seccion_ventas["reproducibilidad"] = entorno

    filas_churn = leer_hoja(libro, "ML_Clientes")
    print(f"ML_Clientes: {len(filas_churn)} filas")
    seccion_churn, modelo_churn = entrenar_churn(filas_churn, args.semilla)
    seccion_churn["entrenado_en"] = modelo_churn["entrenado_en"]
    seccion_churn["reproducibilidad"] = entorno

    filas_credito = leer_hoja(libro, "ML_Credito")
    print(f"ML_Credito: {len(filas_credito)} filas")
    seccion_credito_aprobado, modelo_credito_aprobado = entrenar_credito_aprobado(
        filas_credito, args.semilla
    )
    seccion_credito_aprobado["entrenado_en"] = modelo_credito_aprobado["entrenado_en"]
    seccion_credito_aprobado["reproducibilidad"] = entorno
    seccion_credito_mora, modelo_credito_mora = entrenar_credito_mora(
        filas_credito, args.semilla
    )
    seccion_credito_mora["entrenado_en"] = modelo_credito_mora["entrenado_en"]
    seccion_credito_mora["reproducibilidad"] = entorno
    seccion_credito = {
        "version": "credito_excel_v1",
        "dataset": DATASET,
        "entrenado_en": modelo_credito_aprobado["entrenado_en"],
        "reproducibilidad": entorno,
        "aprobado": seccion_credito_aprobado,
        "mora": seccion_credito_mora,
    }

    modelo_eta["reproducibilidad"] = {
        "semilla": args.semilla,
        "excel_sha256": entorno["excel"]["sha256"],
        "filas_entrenamiento": seccion_eta["metricas"]["n_entrenamiento"],
    }
    modelo_demanda["reproducibilidad"] = {
        "semilla": args.semilla,
        "excel_sha256": entorno["excel"]["sha256"],
        "filas_entrenamiento": seccion_demanda["metricas"]["n_entrenamiento"],
        "fecha_corte": seccion_demanda["split"]["fecha_corte"],
    }
    modelo_ventas["reproducibilidad"] = {
        "semilla": args.semilla,
        "excel_sha256": entorno["excel"]["sha256"],
        "filas_entrenamiento": seccion_ventas["metricas"]["n_entrenamiento"],
        "fecha_corte": seccion_ventas["split"]["fecha_corte"],
    }
    modelo_churn["reproducibilidad"] = {
        "semilla": args.semilla,
        "excel_sha256": entorno["excel"]["sha256"],
        "filas_entrenamiento": seccion_churn["metricas"]["n_entrenamiento"],
    }
    modelo_credito_aprobado["reproducibilidad"] = {
        "semilla": args.semilla,
        "excel_sha256": entorno["excel"]["sha256"],
        "filas_entrenamiento": seccion_credito_aprobado["metricas"]["n_entrenamiento"],
    }
    modelo_credito_mora["reproducibilidad"] = {
        "semilla": args.semilla,
        "excel_sha256": entorno["excel"]["sha256"],
        "filas_entrenamiento": seccion_credito_mora["metricas"]["n_total"],
    }

    salida = args.salida.resolve()
    escribir_json(salida / "modelo_eta_excel.json", modelo_eta, compacto=True)
    escribir_json(salida / "modelo_demanda.json", modelo_demanda, compacto=True)
    escribir_json(salida / "modelo_ventas.json", modelo_ventas, compacto=True)
    escribir_json(salida / "modelo_churn.json", modelo_churn, compacto=True)
    escribir_json(
        salida / "modelo_credito_aprobado.json", modelo_credito_aprobado, compacto=True
    )
    escribir_json(
        salida / "modelo_credito_mora.json", modelo_credito_mora, compacto=True
    )
    escribir_json(salida / "metricas_eta.json", seccion_eta)
    escribir_json(salida / "metricas_demanda.json", seccion_demanda)
    escribir_json(salida / "metricas_ventas.json", seccion_ventas)
    escribir_json(salida / "metricas_churn.json", seccion_churn)
    escribir_json(salida / "metricas_credito.json", seccion_credito)
    escribir_json(salida / "metricas_modelos.json", {
        "version": VERSION_METRICAS,
        "generado_en": datetime.now(timezone.utc).isoformat(),
        "dataset": DATASET,
        "reproducibilidad": entorno,
        "resumen": {
            "eta": {
                "modelo": VERSION_ETA,
                "algoritmo": seccion_eta["algoritmo"],
                "mae": seccion_eta["metricas"]["mae_modelo"],
                "rmse": seccion_eta["metricas"]["rmse_modelo"],
                "r2": seccion_eta["metricas"]["r2_modelo"],
                "baseline": "heuristico",
                "baseline_mae": seccion_eta["metricas"]["mae_heuristico"],
                "mejora_mae_porcentaje": seccion_eta["metricas"]["mejora_mae_porcentaje"],
            },
            "demanda": {
                "modelo": VERSION_DEMANDA,
                "algoritmo": seccion_demanda["algoritmo"],
                "mae": seccion_demanda["metricas"]["mae_modelo"],
                "rmse": seccion_demanda["metricas"]["rmse_modelo"],
                "r2": seccion_demanda["metricas"]["r2_modelo"],
                "baseline": "esperado",
                "baseline_mae": seccion_demanda["metricas"]["mae_baseline_esperado"],
                "mejora_mae_porcentaje": seccion_demanda["metricas"]["mejora_mae_porcentaje"],
            },
            "ventas": {
                "modelo": VERSION_VENTAS,
                "algoritmo": seccion_ventas["algoritmo"],
                "mae": seccion_ventas["metricas"]["mae_modelo"],
                "rmse": seccion_ventas["metricas"]["rmse_modelo"],
                "r2": seccion_ventas["metricas"]["r2_modelo"],
                "baseline": seccion_ventas["metricas"]["mejor_baseline"],
                "baseline_mae": seccion_ventas["metricas"]["mae_mejor_baseline"],
                "mejora_mae_porcentaje": seccion_ventas["metricas"]["mejora_mae_porcentaje"],
            },
            "churn": {
                "modelo": VERSION_CHURN,
                "algoritmo": seccion_churn["algoritmo"],
                "metrica_principal": "auc",
                "auc": seccion_churn["metricas"]["auc"],
                "accuracy": seccion_churn["metricas"]["accuracy"],
                "f1": seccion_churn["metricas"]["f1"],
                "baseline_accuracy_mayoria": seccion_churn["metricas"]["accuracy_mayoria"],
            },
            "credito_aprobado": {
                "modelo": VERSION_CREDITO_APROBADO,
                "algoritmo": seccion_credito_aprobado["algoritmo"],
                "metrica_principal": "auc",
                "auc": seccion_credito_aprobado["metricas"]["auc"],
                "accuracy": seccion_credito_aprobado["metricas"]["accuracy"],
                "f1": seccion_credito_aprobado["metricas"]["f1"],
            },
            "credito_mora": {
                "modelo": VERSION_CREDITO_MORA,
                "algoritmo": seccion_credito_mora["algoritmo"],
                "metrica_principal": "auc_oof",
                "auc": seccion_credito_mora["metricas"]["auc"],
                "accuracy": seccion_credito_mora["metricas"]["accuracy"],
                "f1": seccion_credito_mora["metricas"]["f1"],
            },
        },
        "eta": seccion_eta,
        "demanda": seccion_demanda,
        "ventas": seccion_ventas,
        "churn": seccion_churn,
        "credito": seccion_credito,
    })

    m_eta = seccion_eta["metricas"]
    m_dem = seccion_demanda["metricas"]
    print("\nModelo ETA")
    print(f"  Train/test:       {m_eta['n_entrenamiento']}/{m_eta['n_prueba']}")
    print(f"  MAE modelo:       {m_eta['mae_modelo']:.3f} min")
    print(f"  RMSE modelo:      {m_eta['rmse_modelo']:.3f} min")
    print(f"  R2 modelo:        {m_eta['r2_modelo']:.3f}")
    print(f"  MAE heurístico:   {m_eta['mae_heuristico']:.3f} min")
    print(f"  Mejora MAE:       {m_eta['mejora_mae_porcentaje']:.1f}%")
    print(f"  Cobertura IC 90:  {m_eta['cobertura_intervalo_actual']:.1%} actual / "
          f"{m_eta['cobertura_intervalo_calibrado']:.1%} calibrado")

    print("\nModelo de demanda")
    print(f"  Train/test:       {m_dem['n_entrenamiento']}/{m_dem['n_prueba']}")
    print(f"  MAE modelo:       {m_dem['mae_modelo']:.3f} unidades")
    print(f"  RMSE modelo:      {m_dem['rmse_modelo']:.3f} unidades")
    print(f"  R2 modelo:        {m_dem['r2_modelo']:.3f}")
    print(f"  MAE 'esperado':   {m_dem['mae_baseline_esperado']:.3f} unidades")
    print(f"  Mejora MAE:       {m_dem['mejora_mae_porcentaje']:.1f}%")
    print(f"  Alpha elegido:    {seccion_demanda['hiperparametros']['alpha']}")

    m_ven = seccion_ventas["metricas"]
    print("\nModelo de ventas diarias")
    print(f"  Train/test:       {m_ven['n_entrenamiento']}/{m_ven['n_prueba']} días")
    print(f"  MAE modelo:       S/ {m_ven['mae_modelo']:.2f}")
    print(f"  RMSE modelo:      S/ {m_ven['rmse_modelo']:.2f}")
    print(f"  R2 modelo:        {m_ven['r2_modelo']:.3f}")
    print(f"  Mejor baseline:   {m_ven['mejor_baseline']} (S/ {m_ven['mae_mejor_baseline']:.2f})")
    print(f"  Mejora MAE:       {m_ven['mejora_mae_porcentaje']:.1f}%")

    m_chu = seccion_churn["metricas"]
    print("\nModelo de churn")
    print(f"  Train/test:       {m_chu['n_entrenamiento']}/{m_chu['n_prueba']}")
    print(f"  AUC:              {m_chu['auc']:.3f}")
    print(f"  Accuracy:         {m_chu['accuracy']:.3f} (mayoría: {m_chu['accuracy_mayoria']:.3f})")
    print(f"  Precision/Recall: {m_chu['precision']:.3f} / {m_chu['recall']:.3f}")
    print(f"  F1:               {m_chu['f1']:.3f}")
    print("  Auditoría:        dias_sin_pedido excluida (regla tautológica)")

    m_apr = seccion_credito_aprobado["metricas"]
    print("\nModelo de crédito · aprobación")
    print(f"  Train/test:       {m_apr['n_entrenamiento']}/{m_apr['n_prueba']}")
    print(f"  AUC:              {m_apr['auc']:.3f}")
    print(f"  Accuracy:         {m_apr['accuracy']:.3f}")
    print(f"  Precision/Recall: {m_apr['precision']:.3f} / {m_apr['recall']:.3f}")
    print(f"  F1:               {m_apr['f1']:.3f}")

    m_mor = seccion_credito_mora["metricas"]
    print("\nModelo de crédito · mora")
    print(f"  Aprobados:        {m_mor['n_total']} ({m_mor['positivos']} morosos)")
    print(f"  AUC OOF:          {m_mor['auc']:.3f}")
    print(f"  Accuracy:         {m_mor['accuracy']:.3f}")
    print(f"  Precision/Recall: {m_mor['precision']:.3f} / {m_mor['recall']:.3f}")
    print(f"  F1:               {m_mor['f1']:.3f}")
    print("  Nota:             muestra pequeña; usar solo como tamiz académico")

    libro.close()

    print(f"\nArtefactos en: {salida}")
    print(f"  SHA-256 del Excel: {entorno['excel']['sha256'][:16]}…")


if __name__ == "__main__":
    main()
