# Power BI · empieza aquí (Resumen Ejecutivo)

Esta guía es el camino corto para crear las medidas y la primera página del
tablero. El `.pbix` se construye **solo** en Power BI Desktop: no se puede
generar desde código porque es un formato binario de la aplicación.

> Si todavía no tienes Power BI Desktop: instálalo gratis desde Microsoft Store
> buscando **Power BI Desktop** (o en `powerbi.microsoft.com/desktop`).

---

## 0. Antes de abrir Power BI

Ten a mano:

- `powerbi/medidas_dax.txt`
- `powerbi/tema_crocanti.json`
- Los CSV de `powerbi/datos/` (opción rápida) o la conexión a Neon (opción recomendada).

Para el histórico de 3 años ya están generados:

- `powerbi/datos/pedidos.csv` (37.438 filas: reales + simuladas)
- `powerbi/datos/detalle_pedidos.csv` (98.183 filas)
- `powerbi/datos/ventas_diarias.csv`
- `powerbi/datos/eta_modelo.csv`
- `powerbi/datos/produccion.csv`
- `powerbi/datos/productos.csv`, `repartidores.csv`
- `powerbi/datos/ml_*.csv`

---

## 1. Cargar los datos

### Opción A · Neon (recomendada)

1. **Inicio → Obtener datos → PostgreSQL**.
2. Servidor: el host de Neon (sin `postgresql://`, sin puerto).
3. Base de datos: `neondb` (o la que uses).
4. Modo: **Importar**.
5. Usuario y contraseña: los de Neon. No los compartas.
6. Selecciona estas vistas:
   - `vw_bi_pedidos`
   - `vw_bi_detalle`
   - `vw_bi_productos`
   - `vw_bi_repartidores`
   - `vw_bi_ventas_diarias`
   - `vw_bi_ventas_diarias_origen`
   - `vw_bi_eta`
   - `vw_bi_produccion`
   - `vw_bi_ml_modelos`, `vw_bi_ml_metricas`, `vw_bi_ml_importancias`, `vw_bi_ml_resumen`
7. **Cargar**.

### Opción B · CSV (si no tienes Neon a mano)

1. **Inicio → Obtener datos → Texto/CSV**.
2. Importa los CSV de `powerbi/datos/` y renombra cada consulta igual que la vista:
   `vw_bi_pedidos`, `vw_bi_detalle`, etc.
3. Revisa tipos:
   - fechas → Date/DateTime
   - totales, minutos, MAE, AUC → Decimal
   - IDs y cantidades → Whole Number
4. **Cerrar y aplicar**.

> Atajo: usa `powerbi/carga_csv.pq` y `powerbi/carga_csv_consultas.txt`; crea
> las tablas ya renombradas y tipadas.

---

## 2. Crear la tabla Calendario

En **Modelado → Nueva tabla** pega:

```DAX
Calendario =
ADDCOLUMNS(
    CALENDAR(DATE(2024,1,1), DATE(2026,12,31)),
    "Año", YEAR([Date]),
    "Mes", FORMAT([Date], "MMMM"),
    "NúmeroMes", MONTH([Date]),
    "Día", DAY([Date]),
    "NombreDía", FORMAT([Date], "dddd"),
    "AñoMes", FORMAT([Date], "YYYY-MM")
)
```

Luego:

1. Selecciona `Calendario` → **Herramientas de tabla → Marcar como tabla de fechas** → columna `Date`.
2. Selecciona `Mes` → **Herramientas de columna → Ordenar por columna → NúmeroMes**.
   Así enero no sale después de diciembre.
3. En la vista **Modelo**, crea estas relaciones (arrastra una columna sobre otra):

```text
Calendario[Date]              1 ── *  vw_bi_pedidos[fecha]
Calendario[Date]              1 ── *  vw_bi_produccion[fecha]
vw_bi_pedidos[pedido_id]      1 ── *  vw_bi_detalle[pedido_id]
vw_bi_productos[producto_id]  1 ── *  vw_bi_detalle[producto_id]
vw_bi_repartidores[repartidor_id] 1 ─ * vw_bi_pedidos[repartidor_id]
vw_bi_pedidos[pedido_id]      1 ── 1  vw_bi_eta[pedido_id]
vw_bi_ml_modelos[modelo_key]  1 ── *  vw_bi_ml_metricas[modelo_key]
vw_bi_ml_modelos[modelo_key]  1 ── *  vw_bi_ml_importancias[modelo_key]
vw_bi_ml_modelos[modelo_key]  1 ── *  vw_bi_ml_resumen[modelo_key]
```

Todas las relaciones deben ser **1 a muchos** y con dirección única (la flecha
desde la dimensión hacia la tabla de hechos), salvo la de ETA que es 1 a 1.

---

## 3. Crear las 8 medidas

En la vista **Informe**, panel **Datos**:

1. Clic derecho sobre `vw_bi_pedidos` → **Nueva medida**.
2. Pega el DAX y pulsa **Enter**.
3. Repite para las demás.

Las medidas aparecen con un **icono de calculadora**. Si ves un icono de tabla
o de columna, creaste una columna calculada, no una medida.

### Ventas

```DAX
Ventas =
CALCULATE(
    SUM(vw_bi_pedidos[total]),
    vw_bi_pedidos[estado] = "ENTREGADO" || vw_bi_pedidos[estado] = "ENTREGADO_PAGADO"
)
```

### Pedidos

```DAX
Pedidos =
CALCULATE(
    COUNTROWS(vw_bi_pedidos),
    vw_bi_pedidos[estado] = "ENTREGADO" || vw_bi_pedidos[estado] = "ENTREGADO_PAGADO"
)
```

### Ticket promedio

```DAX
Ticket promedio = DIVIDE([Ventas], [Pedidos])
```

### % Pagos QR

La versión de `medidas_dax.txt` usa `[Ventas QR]`. Si solo vas a crear estas
medidas, usa esta versión autocontenida:

```DAX
% Pagos QR =
DIVIDE(
    CALCULATE(
        [Ventas],
        vw_bi_pedidos[tipo_pago] = "QR"
    ),
    [Ventas]
)
```

### Tiempo promedio de entrega

```DAX
Tiempo promedio de entrega = AVERAGE(vw_bi_eta[minutos_reales])
```

### MAE ETA

```DAX
MAE ETA =
AVERAGEX(
    vw_bi_eta,
    ABS(vw_bi_eta[minutos_reales] - vw_bi_eta[eta_predicho])
)
```

### Producción esperada

```DAX
Producción esperada = SUM(vw_bi_produccion[esperado])
```

### % Merma

La versión de `medidas_dax.txt` usa `[Merma pollos]` y `[Pollos preparados]`.
Versión autocontenida:

```DAX
% Merma =
DIVIDE(
    SUM(vw_bi_produccion[sobrante]),
    SUM(vw_bi_produccion[preparado])
)
```

### Formato recomendado

| Medida | Formato |
| --- | --- |
| `Ventas` | Moneda, 2 decimales, símbolo `S/` |
| `Pedidos` | Número entero, separador de miles |
| `Ticket promedio` | Moneda, 2 decimales, `S/` |
| `% Pagos QR` | Porcentaje, 1 decimal |
| `Tiempo promedio de entrega` | Decimal, 1 decimal, sufijo `min` |
| `MAE ETA` | Decimal, 1 decimal, sufijo `min` |
| `Producción esperada` | Número entero |
| `% Merma` | Porcentaje, 1 decimal |

Para cambiar el formato: selecciona la medida → **Herramientas de medida** →
Formato.

---

## 4. Primera tarjeta: Ventas

1. Crea una página nueva y ponle **Resumen Ejecutivo**.
2. En **Visualizaciones**, elige **Tarjeta**.
3. En **Campos**, arrastra la medida **`Ventas`** (icono de calculadora).
   **No arrastres `vw_bi_pedidos[total]`** (icono de columna).
4. En **Formato visual** (pincel):
   - Título: `Ventas totales`
   - Valor de llamada: fuente 28–32, negrita
   - Unidades: Ninguna
   - Moneda: `S/`, 2 decimales
5. Ajusta el tamaño de la tarjeta.

### Valor esperado

Si cargaste los CSV de `powerbi/datos/` (reales + 3 años simulados), la
tarjeta debe mostrar aproximadamente:

```text
Ventas totales   S/ 1.281.602,03
```

Si cargaste solo `powerbi/datos/historico/`, mostrará:

```text
Ventas totales   S/ 1.280.984,93
```

Si te conectas a la rama operativa (`main`) verás solo 18 pedidos reales. Los
3 años están en la rama **`historico`**; conecta Power BI/Colab a esa rama.
También puedes usar los CSV/Excel si prefieres una fuente de archivos.

Si muestra un número mucho mayor o menor, revisa que hayas usado la **medida**
y no la columna `total`.

---

## 5. Completar la página

Crea el resto de visuales:

| Visual | Campos |
| --- | --- |
| Tarjeta | `Pedidos` |
| Tarjeta | `Ticket promedio` |
| Tarjeta | `% Pagos QR` |
| Gráfico de líneas | Eje: `Calendario[Date]` · Valores: `Ventas` |
| Dona | Leyenda: `vw_bi_pedidos[tipo_entrega]` · Valores: `Pedidos` |
| Barras | Eje: `vw_bi_pedidos[estado]` · Valores: `Pedidos` |
| Tabla | `vw_bi_productos[nombre]`, `Unidades vendidas`, `Ventas por categoría` |
| Segmentador | `Calendario[Año]` |
| Segmentador | `Calendario[Mes]` |

### Dos correcciones importantes

1. **Barras por estado:** `[Pedidos]` solo cuenta entregados, así que solo verás
   `ENTREGADO` y `ENTREGADO_PAGADO`. Para ver también cancelados y no
   entregados, crea:

   ```DAX
   Pedidos totales = COUNTROWS(vw_bi_pedidos)
   ```

   y úsala en las barras por `estado`.

2. **Tabla de productos:** `Unidades vendidas` y `Ventas por categoría` del
   archivo suman todas las líneas, incluidas las de pedidos cancelados. Si
   quieres que sean solo ventas reales:

   ```DAX
   Unidades vendidas =
   CALCULATE(
       SUM(vw_bi_detalle[cantidad]),
       vw_bi_detalle[es_venta] = TRUE()
   )

   Ventas por categoría =
   CALCULATE(
       SUM(vw_bi_detalle[subtotal]),
       vw_bi_detalle[es_venta] = TRUE()
   )
   ```

---

## 6. Guardar y capturar

1. **Archivo → Guardar como**:
   `C:\Users\USER\Desktop\CONEXION_NEON\powerbi\crocanti_operaciones.pbix`
2. Antes de capturar, haz clic en un espacio vacío del lienzo para quitar
   selecciones.
3. Usa **Win + Shift + S** (Recortes) o la herramienta de capturas.
4. Guarda en `powerbi/capturas/` con estos nombres:

```text
01_resumen.png
02_productos.png
03_delivery.png
04_eta.png
05_produccion.png
06_modelos_ml.png
```

5. Verifica que la captura se lea bien: títulos, cifras y segmentadores
   visibles.

---

## 7. Errores frecuentes

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| La tarjeta muestra otro número | Usaste `vw_bi_pedidos[total]` | Usa la medida `Ventas` |
| `% Pagos QR` sale en blanco | Falta `[Ventas QR]` | Usa la versión autocontenida de esta guía |
| `% Merma` sale en blanco | Faltan `[Merma pollos]` o `[Pollos preparados]` | Usa la versión autocontenida |
| El calendario no filtra | No está marcado como tabla de fechas o falta la relación | Márcalo y relaciona `Calendario[Date]` con `vw_bi_pedidos[fecha]` |
| Los meses salen desordenados | `Mes` es texto | Ordenar `Mes` por `NúmeroMes` |
| Las barras de estado solo muestran 2 | `[Pedidos]` filtra entregados | Usa `Pedidos totales` |
| Los visuales van lentos | Importaste todo en DirectQuery | Usa modo **Importar** |
| Los importes salen como texto | El CSV se importó como texto | Cambia el tipo a Decimal |

---

## 8. Checklist de esta primera entrega

- [ ] Power BI Desktop instalado.
- [ ] Datos cargados (Neon o CSV).
- [ ] `Calendario` creado, marcado como tabla de fechas y relacionado.
- [ ] `Mes` ordenado por `NúmeroMes`.
- [ ] 8 medidas creadas y con icono de calculadora.
- [ ] Tarjeta `Ventas` con la medida, no la columna.
- [ ] Valor de la tarjeta coincide con `S/ 1.281.602,03` (o `S/ 1.280.984,93` si usas solo el histórico).
- [ ] Captura `01_resumen.png` guardada en `powerbi/capturas/`.
- [ ] `.pbix` guardado en `powerbi/crocanti_operaciones.pbix`.

Cuando tengas la captura, agrégala al chat y revisamos cifras, formato y
segmentadores antes de construir las páginas 2 a 6.
