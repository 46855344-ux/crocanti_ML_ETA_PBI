// ============================================================================
//  CROCANTI CHICKEN · CARGA DE powerbi/datos/*.csv EN POWER BI DESKTOP
//  ---------------------------------------------------------------------------
//  Genera las 11 tablas vw_bi_* con el nombre y los tipos ya aplicados, para
//  que el modelo, las relaciones y las medidas DAX del repositorio funcionen
//  sin retoques manuales.
//
//  CÓMO USARLO
//  1. Power BI Desktop -> Inicio -> Obtener datos -> Consulta en blanco.
//  2. Inicio -> Editor avanzado -> borra el contenido y pega TODO este archivo.
//  3. Renombra la consulta a  _CrocantiBase  (F2 en el panel Consultas).
//  4. Clic derecho sobre _CrocantiBase -> desmarcar "Habilitar carga".
//     (Es un registro, no una tabla: no debe cargarse al modelo.)
//  5. Crea una consulta en blanco por cada tabla y pega la línea que
//     corresponda de  powerbi/carga_csv_consultas.txt  (una sola línea).
//  6. Inicio -> Cerrar y aplicar.
//
//  NOTAS
//  - Los CSV se regeneran con:  cd crocanti-backend && npm.cmd run exportar-powerbi
//  - Si mueves la carpeta powerbi/datos, actualiza RutaDatos.
//  - Los instantes que llegan en UTC (terminan en "Z") se convierten a hora de
//    Lima (UTC-5) de forma explícita, sin depender de la zona de la máquina.
//  - La fecha de negocio para el calendario es siempre la columna [fecha].
// ============================================================================
let
    RutaDatos = "C:\Users\USER\Desktop\CONEXION_NEON\powerbi\datos",

    // Lee un CSV UTF-8 con encabezados, sin inferencia de tipos.
    LeerCsv = (archivo as text) as table =>
        let
            origen = Csv.Document(
                File.Contents(RutaDatos & "\" & archivo),
                [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
            ),
            conEncabezados = Table.PromoteHeaders(origen, [PromoteAllScalars = true])
        in
            conEncabezados,

    // "2026-11-14T23:31:00.000Z" (UTC) -> 2026-11-14 18:31 (America/Lima).
    ALima = (valor as any) as any =>
        if valor = null or valor = "" then
            null
        else
            DateTimeZone.RemoveZone(
                DateTimeZone.SwitchZone(DateTimeZone.FromText(Text.From(valor)), -5)
            ),

    // Aplica ALima a las columnas de fecha-hora ISO.
    FechasLima = (t as table, columnas as list) as table =>
        List.Accumulate(
            columnas,
            t,
            (actual, col) => Table.TransformColumns(actual, {{col, ALima, type datetime}})
        ),

    // Tipos explícitos (Decimal = number, Fecha = date, etc.).
    Tipar = (t as table, tipos as list) as table =>
        Table.TransformColumnTypes(t, tipos, "en-US"),

    // ---------------------------------------------------------------- PEDIDOS
    vw_bi_pedidos = FechasLima(
        Tipar(
            LeerCsv("pedidos.csv"),
            {
                {"pedido_id", Int64.Type},
                {"numero_orden", type text},
                {"fecha", type date},
                {"hora", Int64.Type},
                {"dia_semana", Int64.Type},
                {"es_fin_semana", Int64.Type},
                {"estado", type text},
                {"tienda", type text},
                {"tipo_entrega", type text},
                {"tipo_pago", type text},
                {"total", type number},
                {"costo_delivery", type number},
                {"cliente_nombre", type text},
                {"cliente_correo", type text},
                {"repartidor_id", Int64.Type},
                {"repartidor_nombre", type text},
                {"repartidor_correo", type text},
                {"pago_medio", type text},
                {"pago_estado", type text},
                {"minutos_entrega", type number},
                {"distancia_km", type number},
                {"eta_minutos", Int64.Type},
                {"eta_minimo", Int64.Type},
                {"eta_maximo", Int64.Type},
                {"modelo_eta", type text},
                {"carga_cocina", Int64.Type},
                {"repartidores_disponibles", Int64.Type},
                {"cantidad_items", Int64.Type},
                {"hora_sin", Int64.Type},
                {"dia_semana_prediccion", Int64.Type}
            }
        ),
        {"creado_en", "en_camino_en", "entregado_en"}
    ),

    // ------------------------------------------------------- DETALLE PEDIDOS
    vw_bi_detalle = Tipar(
        LeerCsv("detalle_pedidos.csv"),
        {
            {"detalle_id", Int64.Type},
            {"pedido_id", Int64.Type},
            {"numero_orden", type text},
            {"fecha", type date},
            {"estado", type text},
            {"tienda", type text},
            {"tipo_entrega", type text},
            {"tipo_pago", type text},
            {"producto_id", Int64.Type},
            {"nombre_producto", type text},
            {"categoria", type text},
            {"cantidad", Int64.Type},
            {"precio_unitario", type number},
            {"subtotal", type number},
            {"es_venta", type logical}
        }
    ),

    // -------------------------------------------------------------- PRODUCTOS
    vw_bi_productos = Tipar(
        LeerCsv("productos.csv"),
        {
            {"producto_id", Int64.Type},
            {"nombre", type text},
            {"categoria", type text},
            {"precio", type number},
            {"disponible", type logical},
            {"en_promocion", type logical},
            {"uuid_operation", type text},
            {"imagen_url", type text}
        }
    ),

    // ----------------------------------------------------------- REPARTIDORES
    vw_bi_repartidores = FechasLima(
        Tipar(
            LeerCsv("repartidores.csv"),
            {
                {"repartidor_id", Int64.Type},
                {"usuario_id", Int64.Type},
                {"nombre", type text},
                {"correo", type text},
                {"telefono", type text},
                {"turno_activo", type logical},
                {"disponible", type logical},
                {"latitud", type number},
                {"longitud", type number}
            }
        ),
        {"actualizado_en"}
    ),

    // -------------------------------------------------------- VENTAS DIARIAS
    vw_bi_ventas_diarias = Tipar(
        LeerCsv("ventas_diarias.csv"),
        {
            {"fecha", type date},
            {"pedidos", Int64.Type},
            {"ventas", type number},
            {"ticket_promedio", type number},
            {"ventas_qr", type number},
            {"ventas_efectivo", type number},
            {"pedidos_delivery", Int64.Type},
            {"pedidos_recojo", Int64.Type}
        }
    ),

    // ------------------------------------------------------------- ETA MODELO
    vw_bi_eta = Tipar(
        LeerCsv("eta_modelo.csv"),
        {
            {"pedido_id", Int64.Type},
            {"numero_orden", type text},
            {"fecha", type date},
            {"hora", Int64.Type},
            {"dia_semana", Int64.Type},
            {"es_fin_semana", Int64.Type},
            {"tipo_entrega", type text},
            {"tienda", type text},
            {"distancia_km", type number},
            {"carga_cocina", Int64.Type},
            {"repartidores_disponibles", Int64.Type},
            {"cantidad_items", Int64.Type},
            {"total", type number},
            {"eta_predicho", Int64.Type},
            {"eta_minimo", Int64.Type},
            {"eta_maximo", Int64.Type},
            {"modelo_eta", type text},
            {"minutos_reales", type number},
            {"error_minutos", type number},
            {"error_absoluto", type number},
            {"dentro_intervalo", type logical},
            {"eta_heuristico", type number}
        }
    ),

    // ------------------------------------------------------------- PRODUCCIÓN
    vw_bi_produccion = FechasLima(
        Tipar(
            LeerCsv("produccion.csv"),
            {
                {"fecha", type date},
                {"franja", type text},
                {"dia_semana", Int64.Type},
                {"esperado", Int64.Type},
                {"minimo", Int64.Type},
                {"maximo", Int64.Type},
                {"sugerido", Int64.Type},
                {"preparado", Int64.Type},
                {"vendido", Int64.Type},
                {"sobrante", Int64.Type},
                {"error_pronostico", type number},
                {"tasa_merma", type number},
                {"dentro_del_rango", type logical},
                {"modelo", type text}
            }
        ),
        {"actualizado_en"}
    ),

    // ---------------------------------------------------- ML · MODELOS (ml_*)
    vw_bi_ml_modelos = FechasLima(
        Tipar(
            LeerCsv("ml_modelos.csv"),
            {
                {"modelo_key", type text},
                {"nombre", type text},
                {"version", type text},
                {"algoritmo", type text},
                {"target", type text},
                {"dataset", type text},
                {"metrica_principal", type text},
                {"valor_principal", type number},
                {"excel_sha256", type text},
                {"run_id", type text}
            }
        ),
        {"entrenado_en", "actualizado_en"}
    ),

    vw_bi_ml_metricas = Tipar(
        LeerCsv("ml_metricas.csv"),
        {
            {"id", Int64.Type},
            {"modelo_key", type text},
            {"modelo", type text},
            {"version", type text},
            {"algoritmo", type text},
            {"metrica", type text},
            {"conjunto", type text},
            {"valor", type number},
            {"run_id", type text}
        }
    ),

    vw_bi_ml_importancias = Tipar(
        LeerCsv("ml_importancias.csv"),
        {
            {"id", Int64.Type},
            {"modelo_key", type text},
            {"modelo", type text},
            {"version", type text},
            {"feature", type text},
            {"importancia", type number},
            {"run_id", type text}
        }
    ),

    vw_bi_ml_resumen = Tipar(
        LeerCsv("ml_resumen.csv"),
        {
            {"modelo_key", type text},
            {"modelo", type text},
            {"version", type text},
            {"algoritmo", type text},
            {"metrica_principal", type text},
            {"valor_principal", type number},
            {"mae", type number},
            {"rmse", type number},
            {"r2", type number},
            {"mape", type number},
            {"auc", type number},
            {"accuracy", type number},
            {"precision", type number},
            {"recall", type number},
            {"f1", type number},
            {"baseline_mae", type number},
            {"mejora_mae_porcentaje", type number}
        }
    )
in
    [
        vw_bi_pedidos = vw_bi_pedidos,
        vw_bi_detalle = vw_bi_detalle,
        vw_bi_productos = vw_bi_productos,
        vw_bi_repartidores = vw_bi_repartidores,
        vw_bi_ventas_diarias = vw_bi_ventas_diarias,
        vw_bi_eta = vw_bi_eta,
        vw_bi_produccion = vw_bi_produccion,
        vw_bi_ml_modelos = vw_bi_ml_modelos,
        vw_bi_ml_metricas = vw_bi_ml_metricas,
        vw_bi_ml_importancias = vw_bi_ml_importancias,
        vw_bi_ml_resumen = vw_bi_ml_resumen
    ]
