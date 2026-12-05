# Cómo construir el tablero de Power BI · paso a paso

Esta guía sirve para pasar de los CSV/vistas a un archivo `.pbix` y dejar las
capturas de las páginas. Power BI Desktop es gratuito; no necesitas licencia de
Power BI Service para construir el tablero ni para tomar las capturas.

> **Estado actual:** el proyecto ya tiene las vistas SQL, los CSV, las medidas
> DAX, el tema visual y el puente `ml_*` con los modelos de Colab. Lo que falta
> es abrir Power BI Desktop, construir las páginas y guardar el `.pbix` y las
> capturas. Eso no se puede generar desde código porque el `.pbix` es un formato
> binario de la aplicación de escritorio.

---

## 0. Requisitos

1. **Power BI Desktop** instalado (Microsoft Store o `powerbi.microsoft.com/desktop`).
2. Acceso a Neon (o los CSV de `powerbi/datos/`).
3. Haber aplicado las migraciones, incluidas `014_ml_powerbi.sql` y `015_datos_simulados.sql`.
4. Haber ejecutado la exportación de modelos:

```powershell
cd crocanti-backend
npm.cmd run exportar-ml
npm.cmd run exportar-powerbi
```

El primer comando llena `ml_modelos`, `ml_metricas` y `ml_importancias`.
El segundo regenera los CSV, incluidos `ml_modelos.csv`, `ml_metricas.csv`,
`ml_importancias.csv` y `ml_resumen.csv`.

> **Histórico de 3 años (opcional).** Si quieres tendencias y comparación
> interanual, aplica `sql/015_datos_simulados.sql` y carga la simulación:
>
> ```powershell
> npm.cmd run cargar-historico -- --cargar
> npm.cmd run verificar-historico
> ```
>
> Son 37.422 pedidos marcados con `origen_datos = 'SIMULADO'`. En Power BI,
> usa `vw_bi_ventas_diarias_origen` y filtra `origen_datos`; en la API, los
> pedidos simulados solo se devuelven con `?origen=SIMULADO` o `?origen=TODOS`.

---

## 1. Crear el archivo y cargar los datos

### Opción A · Conectar a Neon (recomendada)

1. Abre Power BI Desktop → **Inicio → Obtener datos → PostgreSQL**.
2. Completa:
   - **Servidor:** host de Neon, sin `postgresql://` ni el puerto.
   - **Base de datos:** `neondb` (o el nombre real).
   - **Modo:** `Import` para el tablero de demostración.
3. Ingresa el usuario y la contraseña de Neon.
4. Selecciona estas vistas:

```text
vw_bi_pedidos
vw_bi_detalle
vw_bi_productos
vw_bi_repartidores
vw_bi_ventas_diarias
vw_bi_ventas_diarias_origen
vw_bi_simulaciones
vw_bi_eta
vw_bi_produccion
vw_bi_ml_modelos
vw_bi_ml_metricas
vw_bi_ml_importancias
vw_bi_ml_resumen
```

5. Pulsa **Cargar**.

### Opción B · Importar los CSV

1. **Obtener datos → Texto/CSV**.
2. Importa los archivos de `powerbi/datos/`:

```text
pedidos.csv
detalle_pedidos.csv
productos.csv
repartidores.csv
ventas_diarias.csv
ventas_diarias_origen.csv
simulaciones.csv
eta_modelo.csv
produccion.csv
ml_modelos.csv
ml_metricas.csv
ml_importancias.csv
ml_resumen.csv
```

3. Renombra cada consulta con el nombre de su vista:
   `vw_bi_pedidos`, `vw_bi_detalle`, etc.
4. Ajusta tipos:
   - fechas → `Date` / `DateTime`;
   - totales, MAE, AUC, R² → `Decimal`;
   - IDs y cantidades → `Whole Number`.

### Opción C · Atajo con el script de carga

Los pasos 2 a 4 de la opción B se pueden evitar: `carga_csv.pq` ya crea las
once tablas con su nombre `vw_bi_*` y los tipos aplicados.

1. **Obtener datos → Consulta en blanco → Editor avanzado**: pega
   `powerbi/carga_csv.pq` completo y renombra la consulta a `_CrocantiBase`.
2. Clic derecho → desmarcar **Habilitar carga** (devuelve un registro).
3. Crea once consultas en blanco y pega la línea correspondiente de
   `powerbi/carga_csv_consultas.txt` (una línea por tabla).
4. **Cerrar y aplicar**.

Los instantes que llegan en UTC (`creado_en`, `actualizado_en`, etc.) se
convierten a hora de Lima dentro del script. La fecha de negocio del calendario
sigue siendo la columna `fecha`.

---

## 2. Crear el modelo

1. Importa el tema visual: **Vista → Temas → Examinar temas** →
   `powerbi/tema_crocanti.json`.
2. Crea la tabla **Calendario** con el DAX de `powerbi/README.md`:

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

3. Marca `Calendario` como **tabla de fechas**.
4. Crea estas relaciones:

```text
Calendario[Date]            1 ── *  vw_bi_pedidos[fecha]
Calendario[Date]            1 ── *  vw_bi_produccion[fecha]
vw_bi_pedidos[pedido_id]    1 ── *  vw_bi_detalle[pedido_id]
vw_bi_productos[producto_id] 1 ── * vw_bi_detalle[producto_id]
vw_bi_repartidores[repartidor_id] 1 ── * vw_bi_pedidos[repartidor_id]
vw_bi_pedidos[pedido_id]    1 ── 1  vw_bi_eta[pedido_id]
vw_bi_ml_modelos[modelo_key] 1 ── * vw_bi_ml_metricas[modelo_key]
vw_bi_ml_modelos[modelo_key] 1 ── * vw_bi_ml_importancias[modelo_key]
vw_bi_ml_modelos[modelo_key] 1 ── * vw_bi_ml_resumen[modelo_key]
```

5. Copia las medidas de `powerbi/medidas_dax.txt` con **Modelado → Nueva medida**.

---

## 3. Páginas del tablero

Crea una página por cada bloque. Usa el tema `Crocanti` y el formato de moneda
`S/`.

### Página 1 · Resumen ejecutivo

| Visual | Campos |
|---|---|
| Tarjetas | `Ventas`, `Pedidos`, `Ticket promedio`, `% Pagos QR` |
| Línea | Eje: `Calendario[Date]` · Valores: `Ventas` |
| Dona | Leyenda: `vw_bi_pedidos[tipo_entrega]` · Valores: `Pedidos` |
| Barras | Eje: `vw_bi_pedidos[estado]` · Valores: `Pedidos` |
| Tabla | `vw_bi_productos[nombre]`, `Unidades vendidas`, `Ventas por categoría` |

### Página 2 · Productos

- Top 10 productos por `Unidades vendidas` (barras horizontales).
- Ventas por `categoria` (barras).
- Tarjeta `Productos vendidos`.
- Tabla con producto, unidades, ventas y ticket promedio.
- Segmentador por categoría.

### Página 3 · Delivery y repartidores

- Dona `Pedidos Delivery` vs `Pedidos Recojo`.
- Tarjeta `Tiempo promedio de entrega`.
- Barras por `vw_bi_repartidores[nombre]` con pedidos asignados.
- Tarjeta `Repartidores activos`.
- Tabla de pedidos con repartidor, estado y ETA.

### Página 4 · Modelo ETA

- Tarjetas `MAE ETA`, `MAE heuristico`, `Mejora MAE %`, `% Dentro del intervalo`.
- Dispersión: `vw_bi_eta[eta_predicho]` vs `vw_bi_eta[minutos_reales]`.
- Línea: `vw_bi_eta[fecha]` con `eta_predicho`, `minutos_reales` y `eta_heuristico`.
- Tabla: pedido, fecha, ETA, real, error y si está dentro del intervalo.
- Segmentador por fecha.

### Página 5 · Producción ML-01

- Segmentadores: `fecha`, `franja`, `modelo`.
- Línea: `esperado`, `vendido`, `preparado` por fecha/franja.
- Área o líneas: `minimo` y `maximo` para la banda.
- Tarjetas: `Producción esperada`, `Pollos preparados`, `Pollos vendidos`,
  `Merma pollos`, `% Merma`.
- Tabla: fecha, franja, esperado, mínimo, máximo, preparado, vendido, sobrante,
  error y modelo.
- Tarjeta `% Franjas dentro del rango`.

### Página 6 · Modelos ML de Colab

Esta página usa el puente `ml_*`:

- Segmentador: `vw_bi_ml_modelos[nombre]`.
- Tarjeta `Modelos registrados`.
- Tarjetas específicas: `MAE modelo ETA`, `MAE modelo demanda`,
  `MAE modelo ventas`, `AUC churn`, `AUC crédito aprobado`, `AUC crédito mora`.
- Barras: `vw_bi_ml_resumen[modelo]` con `mae` para los modelos de regresión.
- Barras: `vw_bi_ml_resumen[modelo]` con `auc` para los modelos de clasificación.
- Matriz: filas `vw_bi_ml_metricas[modelo]`, columnas `metrica`, valores `valor`.
- Barras horizontales: Top 10 `vw_bi_ml_importancias[feature]` por
  `importancia` (filtrado por el modelo seleccionado).
- Tarjeta `Mejora MAE ETA % (Excel)`.

### Página 7 · Calidad y notas (opcional)

- Fecha de última actualización (`vw_bi_ml_modelos[actualizado_en]`).
- Modelos con AUC > 0.80.
- Nota visible: “Datos sintéticos con fines académicos”.
- Aviso de que el backend sigue usando `eta_rf_v1`.

---

## 4. Guardar el `.pbix`

1. **Archivo → Guardar como**.
2. Guarda en:

```text
powerbi/crocanti_operaciones.pbix
```

3. Cierra y vuelve a abrir el archivo para comprobar que las relaciones y medidas
   se conservan.

---

## 5. Tomar las capturas

Power BI Desktop no exporta páginas PNG directamente. Usa una de estas opciones:

- **Windows:** `Win + Shift + S` y guarda el recorte.
- **Power BI:** **Archivo → Exportar → PDF**, luego convierte cada página a PNG.
- **Snipping Tool** con la ventana de Power BI maximizada.

Guarda las capturas en `powerbi/capturas/` con estos nombres:

```text
powerbi/capturas/01_resumen.png
powerbi/capturas/02_productos.png
powerbi/capturas/03_delivery.png
powerbi/capturas/04_eta.png
powerbi/capturas/05_produccion.png
powerbi/capturas/06_modelos_ml.png
powerbi/capturas/07_calidad.png (opcional)
```

Luego agrega las imágenes a `EVIDENCIAS.md` en la sección **Power BI** y
referencia el `.pbix` en el README.

---

## 6. Publicar en Power BI Service (opcional)

1. **Publicar** en un workspace.
2. Configurar credenciales de Neon si usas `DirectQuery`.
3. Programar actualización si usas `Import`.
4. No uses el usuario principal de la base: create `powerbi_reader` con `SELECT`.
5. No compartas el `.pbix` con la contraseña de Neon dentro.

---

## 7. Checklist de la entrega Power BI

- [ ] `powerbi/crocanti_operaciones.pbix` guardado.
- [ ] Página Resumen con ventas, pedidos y ticket.
- [ ] Página Productos.
- [ ] Página Delivery / repartidores.
- [ ] Página ETA con predicción vs real.
- [ ] Página Producción ML-01 con banda mínimo/máximo.
- [ ] Página Modelos ML con `vw_bi_ml_*`.
- [ ] Tema `tema_crocanti.json` aplicado.
- [ ] Capturas en `powerbi/capturas/`.
- [ ] Capturas enlazadas desde `EVIDENCIAS.md`.
- [ ] Nota de datos sintéticos visible.
