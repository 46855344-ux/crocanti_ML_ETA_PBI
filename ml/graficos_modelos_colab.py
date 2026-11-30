"""
Gráficos de los modelos ML · Crocanti Chicken
=============================================

Genera las figuras de ETA, demanda, ventas, churn y crédito a partir del
Excel de simulación. Está pensado para Google Colab, pero también corre local.

Uso en Colab (sube el Excel y este archivo a /content):

    %run graficos_modelos_colab.py

O indicando la ruta del Excel:

    %run graficos_modelos_colab.py /content/Crocanti_Datos_Simulacion_ML.xlsx

Las figuras se muestran con plt.show() y además se guardan como PNG en
`graficos_ml/` (o en la carpeta definida por la variable GRAFICOS_DIR).
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.metrics import (
    accuracy_score,
    auc,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    roc_curve,
)
from sklearn.model_selection import (
    StratifiedKFold,
    cross_val_predict,
    train_test_split,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SEMILLA = 42
HOJAS = ["ML_ETA", "ML_Demanda", "ML_Ventas", "ML_Clientes", "ML_Credito"]
BASE_DIR = Path(__file__).resolve().parent
SALIDA = Path(os.environ.get("GRAFICOS_DIR", BASE_DIR / "graficos_ml"))
SALIDA.mkdir(parents=True, exist_ok=True)

plt.rcParams.update({
    "figure.dpi": 110,
    "axes.grid": True,
    "grid.alpha": 0.25,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "font.size": 10,
})

COLOR = "#f26a21"
COLOR_2 = "#2b6cb0"
COLOR_3 = "#38a169"


def buscar_excel(argumento: str | None) -> Path:
    candidatos = []
    if argumento:
        candidatos.append(Path(argumento))
    candidatos += [
        Path("/content/Crocanti_Datos_Simulacion_ML.xlsx"),
        Path("/content/drive/MyDrive/Crocanti/Crocanti_Datos_Simulacion_ML.xlsx"),
        BASE_DIR.parent.parent / "powerbi" / "datos" / "Crocanti_Datos_Simulacion_ML.xlsx",
        BASE_DIR / "Crocanti_Datos_Simulacion_ML.xlsx",
    ]
    for ruta in candidatos:
        if ruta.exists():
            return ruta
    raise FileNotFoundError(
        "No encontré el Excel. Súbelo a /content o pasa la ruta como argumento."
    )


def cargar_hojas(ruta: Path) -> dict[str, pd.DataFrame]:
    hojas = pd.read_excel(ruta, sheet_name=HOJAS)
    for nombre, df in hojas.items():
        print(f"  {nombre}: {len(df)} filas")
    return hojas


def guardar(fig, nombre: str) -> None:
    fig.tight_layout()
    fig.savefig(SALIDA / f"{nombre}.png", dpi=150, bbox_inches="tight")
    plt.show()


def etiqueta(valor: float, decimales: int = 2) -> str:
    return f"{valor:.{decimales}f}"


def matriz_confusion(y_real, y_pred, titulo: str, ax=None):
    if ax is None:
        _, ax = plt.subplots(figsize=(4.5, 4))
    matriz = confusion_matrix(y_real, y_pred, labels=[False, True])
    im = ax.imshow(matriz, cmap="Oranges")
    for (i, j), valor in np.ndenumerate(matriz):
        ax.text(j, i, str(valor), ha="center", va="center", fontsize=13,
                color="white" if valor > matriz.max() / 2 else "#2b2b2b")
    ax.set_xticks([0, 1])
    ax.set_yticks([0, 1])
    ax.set_xticklabels(["No", "Sí"])
    ax.set_yticklabels(["No", "Sí"])
    ax.set_xlabel("Predicción")
    ax.set_ylabel("Real")
    ax.set_title(titulo)
    return im


def curva_roc(y_real, probabilidad, titulo: str, ax=None):
    if ax is None:
        _, ax = plt.subplots(figsize=(4.8, 4))
    fpr, tpr, _ = roc_curve(y_real, probabilidad)
    valor_auc = auc(fpr, tpr)
    ax.plot(fpr, tpr, color=COLOR, lw=2, label=f"AUC = {valor_auc:.3f}")
    ax.plot([0, 1], [0, 1], "--", color="gray", lw=1)
    ax.set_xlabel("Falsos positivos")
    ax.set_ylabel("Verdaderos positivos")
    ax.set_title(titulo)
    ax.legend(loc="lower right")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.02)
    return valor_auc


def barras_importancia(nombres, valores, titulo, ax=None, top: int = 10):
    if ax is None:
        _, ax = plt.subplots(figsize=(6, 4.5))
    orden = np.argsort(valores)[-top:]
    ax.barh(
        [nombres[i] for i in orden],
        [valores[i] for i in orden],
        color=COLOR_2,
    )
    ax.set_title(titulo)
    ax.set_xlabel("Importancia")


# ------------------------------------------------------------
# ETA
# ------------------------------------------------------------
def grafico_eta(df: pd.DataFrame) -> dict:
    features = [
        "distancia_km", "carga_cocina", "repartidores_disponibles",
        "hora_sin", "dia_semana", "es_fin_semana", "cantidad_items",
        "total", "es_delivery",
    ]
    df = df.dropna(subset=features + ["minutos_entrega"]).copy()
    X = df[features].astype(float).to_numpy()
    y = df["minutos_entrega"].astype(float).to_numpy()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=SEMILLA
    )
    modelo = RandomForestRegressor(
        n_estimators=60, max_depth=7, min_samples_leaf=4,
        random_state=SEMILLA, n_jobs=-1
    ).fit(X_train, y_train)
    prediccion = modelo.predict(X_test)
    mae = mean_absolute_error(y_test, prediccion)
    r2 = r2_score(y_test, prediccion)

    fig, axes = plt.subplots(1, 3, figsize=(17, 4.6))
    axes[0].scatter(y_test, prediccion, s=16, alpha=0.55, color=COLOR)
    limite = [min(y_test.min(), prediccion.min()), max(y_test.max(), prediccion.max())]
    axes[0].plot(limite, limite, "--", color="black", lw=1)
    axes[0].set_xlabel("Minutos reales")
    axes[0].set_ylabel("Minutos predichos")
    axes[0].set_title(f"ETA real vs predicho\nMAE={mae:.2f} min · R²={r2:.3f}")

    residuales = y_test - prediccion
    axes[1].hist(residuales, bins=22, color=COLOR, alpha=0.8, edgecolor="white")
    axes[1].axvline(0, color="black", ls="--", lw=1)
    axes[1].set_xlabel("Error (real − predicho)")
    axes[1].set_ylabel("Cantidad")
    axes[1].set_title(f"Residuales\nMAE={mae:.2f} min")

    orden = np.argsort(modelo.feature_importances_)
    axes[2].barh(
        [features[i] for i in orden],
        modelo.feature_importances_[orden],
        color=COLOR_2,
    )
    axes[2].set_title("Importancia de variables")
    axes[2].set_xlabel("Importancia")

    guardar(fig, "01_eta")
    return {"mae": mae, "r2": r2}


# ------------------------------------------------------------
# Demanda por franja
# ------------------------------------------------------------
def preparar_demanda(df: pd.DataFrame):
    df = df.sort_values(["fecha", "franja"]).reset_index(drop=True)
    franjas = sorted(df["franja"].unique())
    dias = list(range(7))
    columnas = (
        ["esperado", "minimo", "maximo", "vendido_ayer_misma_franja",
         "promedio_7d_misma_franja", "es_fin_semana"]
        + [f"franja_{f}" for f in franjas[1:]]
        + [f"dia_{d}" for d in dias[1:]]
    )
    filas = []
    for _, fila in df.iterrows():
        vector = [
            fila["esperado"], fila["minimo"], fila["maximo"],
            fila["vendido_ayer_misma_franja"], fila["promedio_7d_misma_franja"],
            float(bool(fila["es_fin_semana"])),
        ]
        vector += [1.0 if fila["franja"] == f else 0.0 for f in franjas[1:]]
        vector += [1.0 if int(fila["dia_semana"]) == d else 0.0 for d in dias[1:]]
        filas.append(vector)
    return df, np.array(filas, float), df["vendido"].to_numpy(float), franjas, columnas


def grafico_demanda(df: pd.DataFrame) -> dict:
    df = df[df["fecha"] < df["fecha"].max()].copy()
    df, X, y, franjas, columnas = preparar_demanda(df)
    fechas = sorted(df["fecha"].unique())
    fecha_corte = fechas[-18]
    test = (df["fecha"] >= fecha_corte).to_numpy()
    train = ~test

    modelo = make_pipeline(
        StandardScaler(),
        PoissonRegressor(alpha=1.0, max_iter=1000),
    ).fit(X[train], y[train])
    prediccion = modelo.predict(X[test])
    mae = mean_absolute_error(y[test], prediccion)
    r2 = r2_score(y[test], prediccion)

    fig, axes = plt.subplots(1, 3, figsize=(17, 4.6))

    diario = (
        df[test].assign(predicho=prediccion)
        .groupby("fecha")[["vendido", "predicho"]]
        .sum()
    )
    axes[0].plot(diario.index, diario["vendido"], marker="o", color=COLOR, label="Real")
    axes[0].plot(diario.index, diario["predicho"], marker="s", color=COLOR_2, label="Modelo")
    axes[0].set_title(f"Demanda diaria en prueba\nMAE={mae:.2f} u. · R²={r2:.3f}")
    axes[0].set_ylabel("Unidades vendidas")
    axes[0].legend()
    axes[0].tick_params(axis="x", rotation=30)

    por_franja = (
        df[test].assign(predicho=prediccion)
        .groupby("franja")[["vendido", "predicho"]]
        .mean()
        .reindex(franjas)
    )
    x = np.arange(len(franjas))
    ancho = 0.38
    axes[1].bar(x - ancho / 2, por_franja["vendido"], ancho, color=COLOR, label="Real")
    axes[1].bar(x + ancho / 2, por_franja["predicho"], ancho, color=COLOR_2, label="Modelo")
    axes[1].set_xticks(x)
    axes[1].set_xticklabels(franjas, rotation=30)
    axes[1].set_ylabel("Promedio de unidades")
    axes[1].set_title("Demanda promedio por franja")
    axes[1].legend()

    coeficientes = modelo.named_steps["poissonregressor"].coef_
    orden = np.argsort(np.abs(coeficientes))[-10:]
    axes[2].barh([columnas[i] for i in orden], coeficientes[orden], color=COLOR_3)
    axes[2].set_title("Coeficientes del modelo Poisson")
    axes[2].set_xlabel("Coeficiente (escala estandarizada)")

    guardar(fig, "02_demanda")
    return {"mae": mae, "r2": r2}


# ------------------------------------------------------------
# Ventas diarias
# ------------------------------------------------------------
def preparar_ventas(df: pd.DataFrame):
    df = df.sort_values("fecha").reset_index(drop=True)
    df = df[df["fecha"] < df["fecha"].max()].copy()
    ventas_previas = []
    promedios = []
    lag7 = []
    for indice, fila in df.iterrows():
        previos = ventas_previas[max(0, len(ventas_previas) - 7):]
        promedio = float(np.mean(previos)) if previos else 0.0
        promedios.append(promedio)
        lag7.append(ventas_previas[-7] if len(ventas_previas) >= 7 else promedio)
        ventas_previas.append(float(fila["ventas"]))
    df["prom7_propio"] = promedios
    df["lag7_propio"] = lag7

    filas = []
    for _, fila in df.iterrows():
        vector = [float(fila["mes"]), float(bool(fila["es_fin_semana"]))]
        vector += [1.0 if int(fila["dia_semana"]) == d else 0.0 for d in range(1, 7)]
        vector += [
            float(fila["ventas_ayer"]), float(fila["pedidos_ayer"]),
            float(fila["ticket_ayer"]), fila["prom7_propio"], fila["lag7_propio"],
        ]
        filas.append(vector)
    columnas = (
        ["mes", "es_fin_semana"]
        + [f"dia_{d}" for d in range(1, 7)]
        + ["ventas_ayer", "pedidos_ayer", "ticket_ayer", "ventas_prom_7d", "lag_7"]
    )
    return df, np.array(filas, float), df["ventas"].to_numpy(float), columnas


def grafico_ventas(df: pd.DataFrame) -> dict:
    df, X, y, columnas = preparar_ventas(df)
    corte = len(df) - 18
    X_train, X_test = X[:corte], X[corte:]
    y_train, y_test = y[:corte], y[corte:]
    modelo = RandomForestRegressor(
        n_estimators=300, max_depth=5, min_samples_leaf=5,
        random_state=SEMILLA, n_jobs=-1
    ).fit(X_train, y_train)
    prediccion = modelo.predict(X_test)
    mae = mean_absolute_error(y_test, prediccion)
    r2 = r2_score(y_test, prediccion)
    mae_lag7 = mean_absolute_error(y_test, X_test[:, -1])

    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    axes[0].plot(df["fecha"][:corte], y_train, color="gray", lw=1, label="Entrenamiento")
    axes[0].plot(df["fecha"][corte:], y_test, marker="o", color=COLOR, label="Real")
    axes[0].plot(df["fecha"][corte:], prediccion, marker="s", color=COLOR_2, label="Modelo")
    axes[0].axvline(df["fecha"].iloc[corte], color="black", ls="--", lw=1)
    axes[0].set_title(f"Ventas diarias · prueba\nMAE=S/ {mae:.2f} · R²={r2:.3f}")
    axes[0].set_ylabel("Ventas (S/)")
    axes[0].legend()
    axes[0].tick_params(axis="x", rotation=35)

    orden = np.argsort(modelo.feature_importances_)
    axes[1].barh(
        [columnas[i] for i in orden],
        modelo.feature_importances_[orden],
        color=COLOR_2,
    )
    axes[1].set_title("Importancia de variables")
    axes[1].set_xlabel("Importancia")

    fig.suptitle(
        f"Mejora vs lag 7: S/ {mae_lag7:.2f} → S/ {mae:.2f} "
        f"({(mae_lag7 - mae) / mae_lag7 * 100:.1f} %)",
        y=1.02,
        fontsize=11,
    )
    guardar(fig, "03_ventas")
    return {"mae": mae, "r2": r2}


# ------------------------------------------------------------
# Churn
# ------------------------------------------------------------
def preparar_churn(df: pd.DataFrame):
    df = df.copy()
    df["zona"] = df["zona"].fillna("OTROS").astype(str)
    df["categoria_favorita"] = df["categoria_favorita"].fillna("SIN_DATO").astype(str)
    zonas = sorted(df["zona"].unique())
    categorias = sorted(df["categoria_favorita"].unique())
    filas = []
    for _, fila in df.iterrows():
        vector = [
            fila["antiguedad_dias"], fila["pedidos_total"],
            fila["pedidos_entregados"], fila["gasto_total"],
            fila["ticket_promedio"],
        ]
        vector += [1.0 if fila["zona"] == z else 0.0 for z in zonas[1:]]
        vector += [1.0 if fila["categoria_favorita"] == c else 0.0 for c in categorias[1:]]
        filas.append(vector)
    columnas = (
        ["antiguedad_dias", "pedidos_total", "pedidos_entregados",
         "gasto_total", "ticket_promedio"]
        + [f"zona_{z}" for z in zonas[1:]]
        + [f"categoria_{c}" for c in categorias[1:]]
    )
    return np.array(filas, float), df["riesgo_churn"].astype(bool).to_numpy(), columnas


def grafico_churn(df: pd.DataFrame) -> dict:
    X, y, columnas = preparar_churn(df)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=SEMILLA, stratify=y
    )
    modelo = RandomForestClassifier(
        n_estimators=400, max_depth=5, min_samples_leaf=3,
        class_weight="balanced_subsample", random_state=SEMILLA, n_jobs=-1
    ).fit(X_train, y_train)
    probabilidad = modelo.predict_proba(X_test)[:, 1]
    prediccion = probabilidad >= 0.5
    auc_valor = auc(*roc_curve(y_test, probabilidad)[:2])
    metrica_f1 = f1_score(y_test, prediccion)

    fig, axes = plt.subplots(1, 3, figsize=(16, 4.6))
    matriz_confusion(y_test, prediccion, "Matriz de confusión · churn", axes[0])
    curva_roc(y_test, probabilidad, "ROC · churn", axes[1])
    orden = np.argsort(modelo.feature_importances_)[-10:]
    axes[2].barh(
        [columnas[i] for i in orden],
        modelo.feature_importances_[orden],
        color=COLOR_2,
    )
    axes[2].set_title("Importancia de variables")
    axes[2].set_xlabel("Importancia")
    fig.suptitle(f"Churn · AUC={auc_valor:.3f} · F1={metrica_f1:.3f}", y=1.02)
    guardar(fig, "04_churn")
    return {"auc": auc_valor, "f1": metrica_f1}


# ------------------------------------------------------------
# Crédito · aprobación
# ------------------------------------------------------------
def preparar_credito(df: pd.DataFrame):
    df = df.copy()
    df["finalidad"] = df["finalidad"].fillna("SIN_DATO").astype(str)
    finalidades = sorted(df["finalidad"].unique())
    numericas = [
        "antiguedad_dias", "pedidos_12m", "ventas_12m", "ticket_promedio",
        "dias_sin_pedido", "monto_solicitado", "plazo_meses", "tasa_anual",
        "cuota_mensual", "ingreso_mensual_estimado", "ratio_cuota_ingreso",
        "score_historial", "score_buro",
    ]
    columnas = (
        numericas + ["garantia", "documentos_completos"]
        + [f"finalidad_{f}" for f in finalidades[1:]]
    )
    filas = []
    for _, fila in df.iterrows():
        vector = [float(fila[c]) for c in numericas]
        vector += [float(bool(fila["garantia"])), float(bool(fila["documentos_completos"]))]
        vector += [1.0 if fila["finalidad"] == f else 0.0 for f in finalidades[1:]]
        filas.append(vector)
    return np.array(filas, float), df, columnas


def grafico_credito_aprobado(df: pd.DataFrame) -> dict:
    X, df, columnas = preparar_credito(df)
    y = df["aprobado"].astype(bool).to_numpy()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=SEMILLA, stratify=y
    )
    modelo = make_pipeline(
        StandardScaler(),
        LogisticRegression(
            class_weight="balanced", max_iter=3000, random_state=SEMILLA
        ),
    ).fit(X_train, y_train)
    probabilidad = modelo.predict_proba(X_test)[:, 1]
    prediccion = probabilidad >= 0.5
    valor_auc = auc(*roc_curve(y_test, probabilidad)[:2])
    metrica_f1 = f1_score(y_test, prediccion)

    fig, axes = plt.subplots(1, 3, figsize=(16, 4.6))
    matriz_confusion(y_test, prediccion, "Matriz de confusión · aprobación", axes[0])
    curva_roc(y_test, probabilidad, "ROC · aprobación", axes[1])
    coeficientes = modelo.named_steps["logisticregression"].coef_[0]
    orden = np.argsort(np.abs(coeficientes))[-10:]
    axes[2].barh([columnas[i] for i in orden], coeficientes[orden], color=COLOR_3)
    axes[2].set_title("Coeficientes (escala estandarizada)")
    axes[2].set_xlabel("Coeficiente")
    fig.suptitle(
        f"Crédito aprobación · AUC={valor_auc:.3f} · F1={metrica_f1:.3f}", y=1.02
    )
    guardar(fig, "05_credito_aprobado")
    return {"auc": valor_auc, "f1": metrica_f1}


# ------------------------------------------------------------
# Crédito · mora
# ------------------------------------------------------------
def grafico_credito_mora(df: pd.DataFrame) -> dict:
    X, df, columnas = preparar_credito(df)
    aprobados = df[df["aprobado"].astype(bool) & df["mora_30d"].notna()].index
    mascara = df.index.isin(aprobados)
    X_mora = X[mascara]
    y_mora = df.loc[mascara, "mora_30d"].astype(bool).to_numpy()

    modelo = RandomForestClassifier(
        n_estimators=400, max_depth=3, min_samples_leaf=4,
        class_weight="balanced_subsample", random_state=SEMILLA, n_jobs=-1
    )
    probabilidad = cross_val_predict(
        modelo, X_mora, y_mora,
        cv=StratifiedKFold(5, shuffle=True, random_state=SEMILLA),
        method="predict_proba",
        n_jobs=-1,
    )[:, 1]
    prediccion = probabilidad >= 0.5
    valor_auc = auc(*roc_curve(y_mora, probabilidad)[:2])
    metrica_f1 = f1_score(y_mora, prediccion)

    modelo.fit(X_mora, y_mora)
    fig, axes = plt.subplots(1, 3, figsize=(16, 4.6))
    matriz_confusion(y_mora, prediccion, "Matriz de confusión · mora (OOF)", axes[0])
    curva_roc(y_mora, probabilidad, "ROC · mora (OOF)", axes[1])
    orden = np.argsort(modelo.feature_importances_)[-10:]
    axes[2].barh(
        [columnas[i] for i in orden],
        modelo.feature_importances_[orden],
        color=COLOR_2,
    )
    axes[2].set_title("Importancia de variables")
    axes[2].set_xlabel("Importancia")
    fig.suptitle(
        f"Crédito mora · {len(y_mora)} aprobados · AUC={valor_auc:.3f} · F1={metrica_f1:.3f}",
        y=1.02,
    )
    guardar(fig, "06_credito_mora")
    return {"auc": valor_auc, "f1": metrica_f1}


# ------------------------------------------------------------
# Resumen
# ------------------------------------------------------------
def grafico_resumen(resultados: dict) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(13, 4.5))

    regresion = {
        "ETA": resultados["eta"]["r2"],
        "Demanda": resultados["demanda"]["r2"],
        "Ventas": resultados["ventas"]["r2"],
    }
    axes[0].bar(regresion.keys(), regresion.values(), color=[COLOR, COLOR_2, COLOR_3])
    axes[0].set_ylim(0, 0.8)
    axes[0].set_title("R² de los modelos de regresión")
    axes[0].set_ylabel("R²")
    for indice, valor in enumerate(regresion.values()):
        axes[0].text(indice, valor + 0.02, f"{valor:.3f}", ha="center")

    clasificacion = {
        "Churn": resultados["churn"]["auc"],
        "Aprobación": resultados["credito_aprobado"]["auc"],
        "Mora": resultados["credito_mora"]["auc"],
    }
    axes[1].bar(
        clasificacion.keys(), clasificacion.values(),
        color=[COLOR, COLOR_2, COLOR_3]
    )
    axes[1].set_ylim(0, 1.05)
    axes[1].axhline(0.5, color="gray", ls="--", lw=1, label="Azar (0.5)")
    axes[1].set_title("AUC de los modelos de clasificación")
    axes[1].set_ylabel("AUC")
    axes[1].legend()
    for indice, valor in enumerate(clasificacion.values()):
        axes[1].text(indice, valor + 0.02, f"{valor:.3f}", ha="center")

    fig.suptitle("Resumen de los modelos entrenados con el Excel", y=1.03)
    guardar(fig, "00_resumen")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    argumento = sys.argv[1] if len(sys.argv) > 1 else None
    ruta = buscar_excel(argumento)
    print(f"Excel: {ruta}")
    hojas = cargar_hojas(ruta)

    resultados = {}
    print("Generando ETA...")
    resultados["eta"] = grafico_eta(hojas["ML_ETA"])
    print("Generando demanda...")
    resultados["demanda"] = grafico_demanda(hojas["ML_Demanda"])
    print("Generando ventas...")
    resultados["ventas"] = grafico_ventas(hojas["ML_Ventas"])
    print("Generando churn...")
    resultados["churn"] = grafico_churn(hojas["ML_Clientes"])
    print("Generando crédito · aprobación...")
    resultados["credito_aprobado"] = grafico_credito_aprobado(hojas["ML_Credito"])
    print("Generando crédito · mora...")
    resultados["credito_mora"] = grafico_credito_mora(hojas["ML_Credito"])
    print("Generando resumen...")
    grafico_resumen(resultados)

    print(f"\nFiguras guardadas en: {SALIDA}")
    for archivo in sorted(SALIDA.glob("*.png")):
        print(f"  {archivo.name}")


if __name__ == "__main__":
    main()
