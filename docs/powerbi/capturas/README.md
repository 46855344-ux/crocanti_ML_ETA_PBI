# Capturas del tablero Power BI

Guarda aquí las capturas de las páginas del archivo
`powerbi/crocanti_operaciones.pbix`:

| Archivo | Página |
| --- | --- |
| `01_resumen.png` | Resumen ejecutivo |
| `02_productos.png` | Productos |
| `03_delivery.png` | Delivery y repartidores |
| `04_eta.png` | Modelo ETA |
| `05_produccion.png` | Producción ML-01 |
| `06_modelos_ml.png` | Modelos ML de Colab |
| `07_prophet.png` | Pronóstico Prophet (página 6 del PDF) |
| `07_calidad.png` | Calidad y notas (opcional) |

## Estado actual

El PDF `crocanti_operaciones.pdf` tiene 6 páginas. Se convirtieron a PNG:

```text
01_resumen.png
02_productos.png
04_eta.png
05_produccion.png
06_modelos_ml.png
07_prophet.png
```

La página **Delivery y repartidores** no está incluida en el PDF, por eso
`03_delivery.png` queda pendiente. Si se agrega esa página al informe, se puede
exportar el PDF de nuevo y convertirla.

## Cómo tomarlas

1. Abre `powerbi/crocanti_operaciones.pbix` en Power BI Desktop.
2. Maximiza la ventana.
3. Usa `Win + Shift + S` o **Archivo → Exportar → PDF** y convierte cada página.
4. Guarda los PNG con los nombres de la tabla.
5. Enlázalas desde `EVIDENCIAS.md` en la sección **Power BI**.

> No inventes capturas: deben corresponder al `.pbix` construido con los datos
> de Neon o los CSV de `powerbi/datos/`.
