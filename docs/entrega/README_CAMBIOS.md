# Historial de cambios · Crocanti Chicken

> Documento acumulativo con los cambios funcionales y técnicos realizados
> desde el inicio del proyecto hasta la fecha.
>
> **Última actualización:** 03/12/2026  
> **Documento principal:** [`README.md`](README.md)  
> **Backend:** Node.js + Express + Neon PostgreSQL  
> **Apps:** ADMIN, CLIENTE y REPARTIDOR (Kotlin + Jetpack Compose)  
> **Web:** CRM de operaciones en `crocanti-backend/crm/`

---

## 1. Resumen del proyecto

El sistema **Crocanti Chicken** está formado por tres aplicaciones Android y un backend REST:

| Componente | Package ID | Función |
| --- | --- | --- |
| ADMIN | `com.example.crocanti_chiken_s5` | Productos, promociones, pedidos, cocina, repartidores, caja, crédito, producción y analítica |
| CLIENTE | `com.example.crocanti_chiken_s5.cliente` | Catálogo, carrito, pedidos, pago QR, seguimiento, mapas, ETA, calificaciones y escaneo de QR |
| REPARTIDOR | `com.example.crocanti_chiken_s5.repartidor` | Turno, pedidos asignados, ruta, mapas, ETA, ubicación, evidencia fotográfica y cobro QR |

Características generales:

- Arquitectura **MVVM + Offline-First**.
- Room para caché local y cola de operaciones pendientes.
- Retrofit + OkHttp para la API.
- JWT para autenticación.
- Roles: `dueno`, `cajero`, `cocina`, `cliente` y `repartidor`.
- Backend en el puerto `3000`.
- Apps configuradas con `BASE_URL = http://127.0.0.1:3000/`.
- Emulador o celular por USB mediante `adb reverse tcp:3000 tcp:3000`.

---

## 2. Línea de tiempo de cambios

> Las fechas son de referencia y se tomaron de los archivos del proyecto.

### 03/12/2026 — Histórico simulado de 3 años y trazabilidad

- Se agregó `sql/015_datos_simulados.sql` con `pedidos.origen_datos`,
  `pedidos.simulacion_id`, la tabla `simulaciones_datos` y las vistas
  `vw_bi_ventas_diarias_origen` y `vw_bi_simulaciones`.
- Se creó `ml/generar_historico_3anios.py`: 37.422 pedidos y 98.139 líneas
  entre 2024-01-01 y 2026-12-02, con estacionalidad, inflación, pagos, eventos
  y ETA.
- Se generó `powerbi/datos/Crocanti_Historico_3Anios.xlsx` (10 hojas) y
  `powerbi/datos/historico/*.csv`.
- Se creó `scripts/cargar_datos_historicos.js` (validación, carga idempotente
  y borrado por simulación) y `scripts/verificar_historico.js`.
- `GET /api/pedidos` devuelve solo pedidos `REAL` por defecto; el histórico se
  consulta con `?origen=SIMULADO` o `?origen=TODOS`.
- Se actualizaron `README.md`, `DOCUMENTO_TECNICO.md`, `powerbi/README.md`,
  `powerbi/PASO_A_PASO.md` y `ml/README.md`.
- Se agregó la prueba `test/historico.test.js` (integridad, totales y
  estacionalidad). `npm test` queda en 94 pruebas.

### 04/11/2026 — Base de datos, catálogo y sincronización

- Se creó el esquema inicial de Neon con `sql/001_sync_neon.sql`.
- Se agregó la deduplicación del catálogo con `sql/002_dedupe_productos.sql`.
- Se incorporaron repartidores, entregas, pagos QR, caja y eventos de pedido con `sql/003_repartidor_pagos_cocina.sql`.
- Se implementó la sincronización por operaciones con `sync_operaciones` e idempotencia.
- Se agregaron productos, promociones, tiendas, pedidos y detalle de pedido.

### 06/11/2026 — Seguridad y roles

- Se agregó `sql/004_seguridad_usuarios.sql`.
- Se normalizaron los roles y se creó el índice único de correo.
- Se incorporó el hash de contraseñas con **bcrypt**.
- Se implementó autenticación con **JWT**.
- Se agregaron códigos de invitación para crear cuentas de administrador y repartidor.
- Se creó el middleware de roles en `seguridad.js`.

### 09–11/11/2026 — Operación local y scripts

- Se agregaron scripts para sincronizar y probar la conexión con Neon.
- Se creó `SINCRONIZAR.cmd`.
- Se creó `REPARAR_CONEXION.cmd` para reconstruir `adb reverse`.
- Se creó `LEVANTAR_PROYECTO.cmd` para backend + instalación + apertura de apps.
- Se creó `INICIAR_LAPTOP.cmd` para el arranque diario.
- Se prepararon los APK debug en `APKS/`.

### 14/11/2026 — Caja, crédito y producción

- Se agregó `sql/005_caja_credito.sql`.
- Se agregó `sql/006_produccion.sql`.
- Se implementó el **cierre de caja** con ventas QR, efectivo, abonos y conciliación.
- Se implementó el módulo de **crédito** con resumen, solicitudes y simulación.
- Se implementó la **producción sugerida** por franja horaria.
- Se agregaron las pantallas `CajaScreen`, `CreditoScreen` y `ProduccionScreen` en ADMIN.
- Se incorporaron roles operativos `cajero` y `cocina` con tarjetas de inicio diferenciadas.

### 15/11/2026 — Calificaciones, ETA, mapas y notificaciones

- Se agregó `sql/007_calificaciones.sql`.
- Se agregó `sql/008_mapa_eta.sql`.
- Se implementó la calificación de pedidos con 1–5 estrellas y comentario.
- Se implementó el cálculo de **ETA** y distancia en el backend.
- Se agregó ETA en CLIENTE y REPARTIDOR.
- Se integró **Google Maps SDK** en CLIENTE y REPARTIDOR.
- Se creó el componente `RutaMapa` con marcadores, ruta, zoom, brújula y ubicación actual.
- Se agregaron notificaciones locales por cambios de estado.
- Se reforzó el seguimiento automático del pedido cada 5 segundos.
- Se actualizaron los APK de las tres apps.

### 16/11/2026 — Cámara, escaneo de QR y evidencia fotográfica

- Se agregó permiso de **cámara** a CLIENTE.
- Se integró el escáner QR con **ZXing** en CLIENTE.
- Se agregó la tarjeta **Pago con QR** en el seguimiento del pedido.
- Se implementó la validación del payload `BANCO-ANDINO|referencia|monto|orden`.
- Se agregó permiso de **cámara** a REPARTIDOR.
- Se implementó la **toma de foto de evidencia** con cámara en REPARTIDOR.
- Se mantuvo la opción de elegir una foto desde la galería.
- Se agregó `FileProvider` y `res/xml/file_paths.xml` en REPARTIDOR.
- Se corrigió la clave de Google Maps mal escrita en el manifiesto de CLIENTE.
- Se limpiaron pedidos de prueba y se restauró el estado de los pedidos reales.

### 17/11/2026 — CRUD REST, seguridad local y UX/UI

- Se agregaron los endpoints `GET /:id`, `POST`, `PUT` y `DELETE` de productos y promociones.
- El catálogo público solo devuelve productos disponibles; ADMIN puede pedir todos con `?incluirNoDisponibles=true`.
- Se corrigió la desaparición de productos ocultos en el catálogo administrativo.
- CLIENTE refleja la disponibilidad remota: un producto oculto en Neon deja de mostrarse sin borrar su historial.
- El login de CLIENTE y ADMIN ahora valida contra la API; CLIENTE ya no auto-registra credenciales incorrectas.
- Las contraseñas locales se almacenan con PBKDF2 + sal; se migran las claves antiguas en texto plano.
- CLIENTE incorporó `SyncScreen`, `ConnectivityBanner`, `SyncStatusIndicator` y `sync_metadata` con última sincronización.
- ADMIN muestra la última sincronización, programa WorkManager periódico y respeta el rol en la cola.
- El pedido del CLIENTE se guarda con cabecera, detalle y operación pendiente en una sola transacción.
- Mejoras de UX/UI: estados vacíos, filtros de visibilidad, validación de precio/descuento, ayudas de formulario y feedback de carga/errores.
- Se agregó `009_catalogo_inicial.sql` y `npm run seed-catalogo` para garantizar el mínimo de 30 productos en Neon.
- Backend: 42 pruebas en verde. Android: 40 pruebas en verde. APK debug regenerados.

### 18/11/2026 — Modelo predictivo de ETA y Power BI

- Se creó `ml/entrenar_eta.py` con un `RandomForestRegressor` y un dataset sintético de 3,200 registros.
- Métricas del modelo: MAE 3.38 min, RMSE 4.27 min, R² 0.94 y mejora de 60.3 % frente a la fórmula heurística.
- Se exportó el modelo a `ml/modelo_eta.json` y se implementó inferencia en Node.js (`ml/eta_model.js`).
- `GET /api/pedidos/:id/eta` ahora devuelve ETA con rango (`etaMinimo`–`etaMaximo`), modelo y respaldo heurístico.
- Se agregó `eta_predicciones` para comparar ETA predicho vs. tiempo real.
- Las apps CLIENTE y REPARTIDOR muestran el rango estimado de llegada.
- CLIENTE permite escanear el QR de cobro con cámara o elegir una imagen desde la galería.
- Se agregaron las vistas `vw_bi_*` para Power BI y el script `npm run exportar-powerbi`.
- Se creó la carpeta `powerbi/` con guía, medidas DAX y CSV exportados.
- Backend: 46 pruebas en verde. Android: 43 pruebas en verde.

### 19/11/2026 — Cancelación de pedidos desde CLIENTE

- Se agregó `POST /api/pedidos/:id/cancelar` para que el cliente anule su propio pedido.
- La cancelación se permite en `PENDIENTE`, `RECIBIDO` y `EN_COCINA`; desde `LISTO` la gestiona el local.
- El endpoint valida la propiedad del pedido con el JWT, actualiza el estado en una transacción y registra el evento `CANCELADO` en `eventos_pedido`.
- La operación es idempotente: si el pedido ya está cancelado responde `sinCambios: true`.
- **CLIENTE:** nuevo botón **Cancelar pedido** en `SeguimientoPedidoScreen` con diálogo de confirmación.
- **CLIENTE:** al confirmar se actualiza Room y la tarjeta de seguimiento pasa a **Cancelado** sin esperar la siguiente sincronización.
- Reglas de presentación puras en `util/CancelarPedido.kt`, con pruebas JUnit (`CancelarPedidoTest`).
- Nuevo DTO `CancelarPedidoResponseDto`, método `cancelarPedido()` en `ApiService` y en `SyncRepository`.
- Backend: 50 pruebas en verde. Android: 46 pruebas en verde.

### 19/11/2026 — Corrección: promociones estables en CLIENTE

- Se detectó que el catálogo y la tabla de promociones escribían `enPromocion` en pasos distintos; como la sincronización corre cada 5 s, la pestaña **Promociones** alternaba entre dos conjuntos de productos.
- `ProductoDto.reconciliarCon()` conserva la marca local de promoción y no reescribe filas que no cambiaron.
- `ProductoDao.reemplazarPromociones()` aplica la limpieza y las marcas en una sola transacción de Room.
- `ProductoRepository` y `SyncRepository` usan la misma reconciliación.
- La tabla `promociones` con `activa = true` queda como única fuente de verdad para el distintivo de promoción en CLIENTE.
- Pruebas nuevas en `ProductoMapperTest` (4 casos).
- **Backend:** se agregó un manejador de errores al pool de Neon (`index.js`) para que una conexión inactiva cerrada por el proveedor (`ECONNRESET`) no tumbe el servidor.
- Android: 50 pruebas en verde (23 CLIENTE, 15 ADMIN, 12 REPARTIDOR).

### 19/11/2026 — Iconos de rol para las tres apps

- Se reemplazó el icono genérico de Android Studio por un icono adaptativo distinto para cada rol:
  - **CLIENTE:** bolsa de compra con destello sobre degradado coral.
  - **ADMIN:** gorro de chef con check sobre degradado azul índigo.
  - **REPARTIDOR:** paquete con líneas de velocidad sobre degradado verde.
- Cada app incluye capa `monochrome` para los iconos temáticos de Android 13+.
- Se generaron PNG de respaldo para API 24–25 en todas las densidades (`mdpi` a `xxxhdpi`).
- Se agregaron iconos de 512×512 para la ficha de Play Store en `APKS/iconos/`.
- La app ADMIN ahora se muestra como **Crocanti Admin** (antes `crocanti_chiken_s5`).
- Se regeneraron los tres APK debug en `APKS/`.

### 19/11/2026 — Conexión de celular físico y pruebas multipantalla

- Se agregó `CONECTAR_CELULAR_USB.cmd`: verifica el backend, detecta el celular, crea `adb reverse`, instala los 3 APK y abre las apps.
- Se agregó `CONECTAR_CELULAR_WIFI.cmd`: conecta por ADB inalámbrico, crea el puente, instala y abre las apps.
- Se creó `CONEXIONES_PRUEBA.md` con los modos PC/emulador, celular USB, celular Wi-Fi, red local directa y túnel remoto, además de pruebas con varios celulares y solución de problemas.
- Se verificó el backend contra Neon con login real de administrador.

### 23/11/2026 — HU-C01, HU-C02 y HU-C03 del App Cliente

- **HU-C01 · Pedido**
  - El checkout de delivery exige una **dirección guardada** o un **punto marcado en el mapa**. Ya no basta con escribir texto libre.
  - Se agregó `DireccionRepository` (SharedPreferences por cliente) para guardar direcciones frecuentes con etiqueta, teléfono y coordenadas.
  - Se agregó `SelectorUbicacionMapa` con Google Maps: el cliente toca el mapa, se obtiene la dirección con `Geocoder` y puede guardarla para reutilizarla.
  - Se implementó la validación de **zona de reparto de 5 km** en `ZonaDelivery` (Haversine) y en el backend al registrar el pedido.
  - Si la dirección está fuera de la zona, la app muestra la distancia, deshabilita Delivery y deja únicamente Recojo.
  - El pedido offline se conserva en `PENDIENTE`; al recuperar la red se envía con el mismo `uuidOperation`. Se reinician las operaciones que quedaron en `ENVIANDO` y el backend aplica `ON CONFLICT (uuid_operation)` para no duplicar.
- **HU-C02 · Pago**
  - El cliente **no puede marcar el pedido como pagado**: solo muestra el estado que devuelve la API.
  - Se agregó `nucleo_banco.js`, que simula el núcleo del Banco Andino y valida referencia, monto y vencimiento del QR.
  - `POST /api/pagos/:pagoId/confirmar` consulta ese núcleo antes de actualizar `pagos`; si el abono no está confirmado o el QR venció, responde `409` sin cambiar el estado.
  - `PUT /api/pedidos/:id/estado` rechaza `ENTREGADO_PAGADO` para pedidos QR si no existe un abono confirmado por el banco.
  - El cliente muestra `Pago: Pagado` solo cuando `pagoEstado = CONFIRMADO` y `pagoBancoConfirmado = true` (regla en `PagoPedido`).
- **HU-C03 · Seguimiento**
  - Nuevo endpoint `GET /api/pedidos/:id/repartidor-ubicacion` para el dueño del pedido, disponible mientras está `EN_CAMINO`.
  - El ETA se calcula desde la ubicación real del repartidor cuando la entrega está en curso.
  - El mapa de seguimiento muestra un marcador azul con la ubicación del repartidor y el tiempo estimado de llegada se actualiza cada 5 segundos.
- **REPARTIDOR:** `UbicacionProvider` ahora escucha actualizaciones GPS/red mientras el turno está activo, en lugar de usar solo la última ubicación conocida.
- **Pruebas:** backend 70 en verde; Android 64 en verde (31 CLIENTE, 21 ADMIN y 12 REPARTIDOR).

---

### 23/11/2026 — HU-K01 · Tablero de cocina para el rol cocinero

- **Rol cocinero enfocado:** el inicio muestra únicamente la tarjeta **Cocina**; Producción, caja, crédito, analítica, catálogo y sincronización quedan fuera del alcance del rol.
- **Tablero por estado:** la pantalla de cocina muestra tres columnas: **Recibido**, **En cocina** y **Listo**. `PENDIENTE` y `RECIBIDO` se agrupan en la primera columna y las comandas se ordenan de la más antigua a la más reciente. Cada comanda muestra número, productos, hora y tipo (delivery/recojo).
- **Avance con un toque:** tocar una comanda de Recibido la envía a `EN_COCINA`; tocar una de En cocina la marca `LISTO`. La columna Listo ya no permite acciones de cocina.
- **Alerta de demora:** desde `enCocinaDesde` (último evento `EN_COCINA` de `eventos_pedido`) se calculan los minutos. Después de 20 minutos la tarjeta se muestra en rojo con la etiqueta `+20 min`; el reloj se refresca cada 15 segundos.
- **Backend:** `GET /api/pedidos` y `GET /api/pedidos/:id` agregan `creadoEn` y `enCocinaDesde`; `PUT /api/pedidos/:id/estado` impide que el rol cocina marque entregas o pagos.
- **Notificación al cliente:** cada avance registra un evento en `eventos_pedido`; el cliente lo recibe con su sincronización periódica y el notificador local existente.
- **Pruebas:** backend 70 en verde; Android 64 en verde (31 CLIENTE, 21 ADMIN, 12 REPARTIDOR).

---

### 23/11/2026 — HU-A01 · Asignación de salidas para el rol cajero

- **Repartidores disponibles:** la app ADMIN muestra nombre y cantidad de pedidos activos de cada repartidor. Solo se puede asignar a quien tiene turno activo, está disponible y no supera los 3 pedidos.
- **Salida agrupada:** nuevo botón **Agrupar salida** en el módulo de pedidos. El cajero selecciona hasta 3 pedidos `LISTO` de delivery, de la misma tienda y a 2 km o menos entre sí, y elige un repartidor con capacidad.
- **Validación en backend:** `PUT /api/pedidos/:id/asignar` acepta `pedidoIds` y valida máximo 3, pedidos listos, delivery, misma tienda, cercanía, repartidor activo/disponible y capacidad total de 3. Todo se ejecuta en una transacción.
- **Notificación:** cada asignación registra un evento y el pedido aparece en `GET /api/repartidor/pedidos`; la app REPARTIDOR lo detecta con su sincronización cada 5 segundos y muestra la notificación local. Se corrigió la línea base del notificador para avisar incluso cuando al abrir la app no había pedidos.
- **Pruebas:** backend 76 en verde; Android 68 en verde (31 CLIENTE, 25 ADMIN, 12 REPARTIDOR).

---

### 23/11/2026 — HU-A02 · Cierre de caja con conciliación bancaria

- **Ventas por medio de pago:** el cierre separa **QR (recojo)**, **contraentrega con QR (delivery)** y **efectivo**. `GET /api/caja/cierre` devuelve `totalQrRecojo`, `totalQrContraentrega`, `totalQr` y `totalEfectivo`.
- **Conciliación automática:** los abonos se toman de los pagos con estado `CONFIRMADO` y `nro_operacion_banco`, usando la fecha de confirmación del núcleo del banco (`COALESCE(confirmado_en, creado_en)`), no el total digitado por el cajero.
- **Diferencias detalladas:** el endpoint devuelve `pedidosSinAbono` (pedidos QR entregados sin abono confirmado o con monto distinto) y `abonosSinPedido` (abonos confirmados de un pedido fuera de la caja QR del día o sin pedido), con sus totales.
- **Bloqueo del cierre:** `POST /api/caja/cerrar` responde `400` con `codigo: DIFERENCIAS_SIN_JUSTIFICAR` si hay diferencias y no se envía justificación. La app deshabilita el botón hasta escribirla.
- **UI:** `CajaScreen` muestra el desglose por medio de pago, las listas de diferencias, el estado de conciliación y el campo de justificación obligatoria.
- **Pruebas:** backend 81 en verde; Android 68 en verde (31 CLIENTE, 25 ADMIN, 12 REPARTIDOR).

---

### 23/11/2026 — HU-A03, HU-A04 y HU-A05 · Crédito y tablero exclusivos del dueño

- **HU-A03 · Simulación y solicitud de crédito**
  - `POST /api/credito/cuota` simula cuota, intereses y cronograma con monto y plazo (3 a 36 meses, tasa anual 18 %).
  - `GET /api/credito/resumen` devuelve ventas agregadas por mes y número de comprobantes; no incluye nombres, correos, teléfonos ni direcciones de clientes.
  - La solicitud exige `autorizaCompartir = true` y guarda una fotografía JSON del resumen compartido.
  - Se eliminaron los botones de simulación del comité de la app del dueño. La decisión se registra con `POST /api/credito/solicitudes/:id/decision`, protegido por el token `COMITE_CREDITO_TOKEN`.
  - Las solicitudes y el resumen compartido se filtran por el usuario dueño autenticado.
  - Estados soportados: `ENVIADO`, `EN_EVALUACION`, `APROBADO`, `CONDICIONADO`, `RECHAZADO`, `DESEMBOLSADO`.
- **HU-A04 · Cronograma y cuotas**
  - Migración `012_credito_cuotas.sql`: plazos, tasa, cuota, total, resumen compartido y tabla `credito_cuotas`.
  - El cronograma se genera para créditos aprobados/desembolsados y muestra fecha, capital, interés, cuota, saldo y estado.
  - `POST /api/credito/cuotas/:id/pagar` consulta el núcleo del Banco Andino; la cuota pasa a `PAGADA` solo con la confirmación del banco.
  - La app muestra un diálogo de confirmación antes de pagar y el cronograma se refresca con el resultado del banco.
  - El dueño recibe un recordatorio local a los 3 días del vencimiento mediante `CreditoReminderWorker` y WorkManager diario.
- **HU-A05 · Tablero del dueño**
  - `GET /api/analitica/tablero` muestra ventas, pedidos, ticket promedio, tiempo medio de entrega y merma del día.
  - Incluye ventas por franja horaria, productos más vendidos del día y comparación con el mismo día de la semana anterior.
  - Las ventas fuera de las franjas 11:00–23:00 se agrupan en **Otros horarios**; si no hay base anterior, no se muestra un porcentaje engañoso.
  - Se agregó comparación con el pronóstico de ventas calculado como promedio de las últimas 4 semanas del mismo día.
  - Las fechas de negocio se calculan en `America/Lima`, no en UTC.
- **Acceso exclusivo del dueño:** las rutas de crédito y tablero siguen protegidas con rol `dueno`; la app también redirige a Inicio si otro rol intenta abrirlas.
- **Pruebas:** backend 86 en verde; Android 68 en verde (31 CLIENTE, 25 ADMIN, 12 REPARTIDOR).

---

### 24/11/2026 — HU-K02 · Producción ML-01 y Power BI interactivo

- **Próximas 3 franjas:** `GET /api/produccion/sugerida` devuelve solo las 3 franjas próximas del día seleccionado. Si ya no quedan franjas hoy, la app lo indica y permite planificar mañana.
- **Modelo ML-01:** `ml/produccion_model.js` calcula el valor esperado con las últimas 4 semanas del mismo día de la semana, dando mayor peso a las semanas recientes. Devuelve también `minimo`, `maximo` y `confianzaPct`.
- **Respaldo:** si no hay historial del día de la semana, el modelo usa el promedio general de las últimas 4 semanas para no dejar la planificación en cero.
- **Preparado y merma:** el chef registra cuántos pollos preparó y cuántos sobraron. El backend valida que el sobrante no supere lo preparado y guarda la merma real.
- **Persistencia del pronóstico:** migración `013_ml_produccion_powerbi.sql`; la tabla `produccion` guarda `esperado`, `minimo`, `maximo` y `modelo`.
- **Comandas:** cada tarjeta muestra número, productos, hora, tipo (delivery/recojo), tiempo transcurrido y alerta roja después de 20 minutos.
- **Power BI:** nueva vista `vw_bi_produccion`, exportación `powerbi/datos/produccion.csv`, medidas DAX y guía de páginas interactivas para ETA y producción.
- **Pruebas:** backend 92 en verde; Android 68 en verde (31 CLIENTE, 25 ADMIN, 12 REPARTIDOR).

---

### 24/11/2026 — QR real de cobro en REPARTIDOR

- Se reemplazó `QrSimulado` por `QrReal`, que codifica el payload real con ZXing:
  `BANCO-ANDINO|referencia|monto|numero_orden`.
- Se agregó la dependencia `com.google.zxing:core:3.5.3` a REPARTIDOR.
- El QR se genera como bitmap de 720 px con margen de 4 módulos, fondo blanco y tamaño de pantalla de 240 dp.
- La app CLIENTE ya puede leerlo con la cámara o desde una captura de la galería y validar que pertenezca al pedido.
- APK actualizado: `APKS/Crocanti-Repartidor-debug.apk`.

---

### 30/11/2026 — Puente de modelos ML a Power BI

- Nueva migración `sql/014_ml_powerbi.sql`: tablas `ml_modelos`, `ml_metricas` y
  `ml_importancias`, más las vistas `vw_bi_ml_modelos`, `vw_bi_ml_metricas`,
  `vw_bi_ml_importancias` y `vw_bi_ml_resumen`.
- Nuevo comando `npm run exportar-ml`: lee `ml/modelos_excel/metricas_modelos.json`
  y recarga las tablas `ml_*` en Neon.
- El notebook de Colab incluye la sección **7. Exportar los modelos a Neon** con
  `psycopg2` y `DATABASE_URL` desde Colab Secrets.
- `npm run exportar-powerbi` ahora genera también `ml_modelos.csv`,
  `ml_metricas.csv`, `ml_importancias.csv` y `ml_resumen.csv`.
- Nueva guía `powerbi/PASO_A_PASO.md` para construir el `.pbix` y dejar capturas
  en `powerbi/capturas/`.
- Se actualizaron `README.md`, `DOCUMENTO_TECNICO.md`, `AGENTS.md`, `colab/README.md`
  y `powerbi/README.md`.

---

## 3. Backend y base de datos

### 3.1 API REST

Se implementaron los siguientes módulos:

- Salud del servicio: `GET /api/health`.
- Autenticación: login y registro con JWT.
- Catálogo: productos, promociones y tiendas.
- Pedidos: creación, consulta, detalle, estados y eventos.
- Sincronización: `POST /api/sync` con idempotencia.
- Cocina: comandas y cambios de estado.
- Repartidores: listado, turno, ubicación, entregas y asignación individual o agrupada de hasta 3 pedidos.
- Pagos QR: generación, consulta y verificación del abono en el núcleo del Banco Andino.
- Seguimiento: ubicación del repartidor en camino y ETA recalculado.
- Caja: cierre diario, histórico y conciliación.
- Crédito: resumen, solicitudes y simulación.
- Analítica: ventas y tablero.
- Producción: sugerencia por franja y registro de preparado.
- Combos: sugerencias según productos del carrito.
- Calificaciones: consulta, registro y resumen.
- ETA: tiempo y distancia estimados por pedido.

### 3.2 Seguridad

- Contraseñas con **bcrypt**.
- Tokens **JWT** con expiración configurable.
- Middleware `proteger(...)` para roles específicos.
- Middleware `protegerAdmin(...)` para roles administrativos.
- Middleware `bloquearRolAdmin(...)` para impedir acciones no permitidas.
- Registro público solo para clientes.
- Registro de staff con código de invitación.

### 3.3 Migraciones SQL

| Archivo | Contenido |
| --- | --- |
| `001_sync_neon.sql` | Tablas base, catálogo, pedidos, sincronización |
| `002_dedupe_productos.sql` | Deduplicación de productos |
| `003_repartidor_pagos_cocina.sql` | Repartidores, entregas, pagos QR, caja y eventos |
| `004_seguridad_usuarios.sql` | Roles, índice único de correo y restricciones |
| `005_caja_credito.sql` | Cierres de caja, abonos y crédito |
| `006_produccion.sql` | Producción sugerida y registros de preparación |
| `007_calificaciones.sql` | Calificaciones de pedidos |
| `008_mapa_eta.sql` | Coordenadas, ETA y datos de mapa |
| `009_catalogo_inicial.sql` | Catálogo inicial de 30 productos (idempotente) |
| `010_eta_predicciones.sql` | Predicciones de ETA por pedido |
| `011_powerbi_views.sql` | Vistas `vw_bi_*` para Power BI |
| `012_credito_cuotas.sql` | Simulación, cronograma y pago de cuotas del crédito |
| `013_ml_produccion_powerbi.sql` | Pronóstico ML-01 y vista `vw_bi_produccion` |

### 3.4 Pruebas y scripts

- `npm test` para pruebas del backend con `node:test`.
- `npm run hashear-claves` para migrar contraseñas a bcrypt.
- `npm run probar-sync` para probar el ciclo INSERT → UPDATE → DELETE contra Neon.
- `npm run crear-roles` para crear cuentas demo de cajero y cocina.
- `npm run seed-catalogo` para cargar el catálogo inicial de 30 productos.
- `npm run aplicar-sql -- sql/archivo.sql` para aplicar una migración.
- `npm run entrenar-eta` para reentrenar el modelo predictivo.
- `npm run exportar-datos-eta` para exportar pedidos reales de ETA.
- `npm run exportar-powerbi` para generar los CSV del tablero.

---

## 4. App ADMIN

### 4.1 Pantallas

- `HomeScreen`: tarjetas según el rol.
- `ListaProductosScreen` y `FormProductoScreen`.
- `ListaPromocionesScreen` y `FormPromocionScreen`.
- `PedidosScreen`: pedidos, cocina, estados y asignación.
- `CajaScreen`: cierre diario y conciliación.
- `CreditoScreen`: resumen, solicitudes y simulación.
- `AnaliticaScreen`: tablero de ventas.
- `ProduccionScreen`: sugerencia de pollos por franja.
- `SyncScreen`: cola de pendientes y estado de red.
- `LoginScreen`, `RegistroScreen` y `SplashScreen`.

### 4.2 Roles administrativos

| Acción | Dueño | Cajero | Cocina |
| --- | --- | --- | --- |
| Ver tablero y analítica | Sí | No | No |
| Gestionar productos y promociones | Sí | No | No |
| Ver pedidos y comandas | Sí | Sí | Sí |
| Asignar repartidor | Sí | Sí | No |
| Cerrar caja | Sí | Sí | No |
| Crédito | Sí | No | No |
| Producción sugerida | Sí | No | Sí |
| Confirmar pagos QR | Sí | Sí | No |
| Sincronización | Sí | No | No |

### 4.3 Cuentas demo

- Dueño / administrador: `admin@crocanti.com` / `admin123`.
- Cajero: `cajero@crocanti.com` / `cajero123`.
- Cocina: `cocina@crocanti.com` / `cocina123`.

---

## 5. App CLIENTE

### 5.1 Funcionalidades

- Inicio de sesión y registro.
- Catálogo con búsqueda y filtros por categoría.
- Detalle de producto.
- Carrito con cantidades y eliminación.
- Sugerencias de combos según el carrito.
- Checkout con recojo o delivery.
- Selección de tienda.
- Pago en efectivo o **QR Banco Andino**.
- Confirmación de pedido.
- Historial de compras.
- Seguimiento con actualización automática cada 5 segundos.
- Cancelación del pedido por el cliente mientras no esté `LISTO`.
- Línea de tiempo y eventos del pedido.
- ETA y distancia.
- Mapa con tienda, entrega y ruta.
- Calificación de 1 a 5 estrellas.
- Notificaciones locales por cambio de estado.
- Escaneo del QR de cobro del repartidor.

### 5.2 Pago con QR

- La tarjeta **Pago con QR** aparece cuando el pedido es QR y el pago aún no está confirmado.
- El botón **Escanear QR** solicita permiso de cámara si es la primera vez.
- También se puede pulsar **Elegir QR de la galería** y seleccionar una captura de pantalla o foto del QR; se decodifica localmente con ZXing.
- El escáner abre en vertical con el mensaje: “Apunta al QR de cobro del repartidor”.
- El payload esperado es:

```text
BANCO-ANDINO|referencia|monto|numero_orden
```

- Si el QR corresponde al pedido, se muestra:
  - QR verificado.
  - Pedido.
  - Monto.
  - Referencia.
- Si el QR pertenece a otro pedido, se muestra un aviso.
- El cliente **no confirma el pago**: el repartidor lo confirma desde su app.

### 5.3 Cuenta demo

- Cliente: `ronald@crocanti.com` / `123456`.
- También existe `ronald@cliente.com` con contraseña definida en Neon.

---

## 6. App REPARTIDOR

### 6.1 Funcionalidades

- Inicio de sesión y registro con código de invitación.
- Turno activo/inactivo.
- Filtros de entregas: Activos, Listos, En camino y Entregados.
- Tarjetas con datos del pedido y ETA.
- Detalle del pedido.
- Mapa con tienda, entrega, ruta y ubicación actual.
- Botón para abrir la ruta en Google Maps.
- Cambio de estado: listo → en camino → entregado.
- Registro de ubicación.
- Evidencia fotográfica de entrega.
- Cobro con QR: generar y confirmar pago.
- Notificaciones.
- Cierre de sesión.

### 6.2 Evidencia fotográfica

Se puede obtener la foto de dos formas:

1. **Tomar foto de evidencia** con la cámara.
2. **Elegir de la galería**.

Después de obtener la imagen:

- Se reduce a un máximo de 1024 px y se comprime en JPEG al 75 %.
- Se muestra la vista previa.
- Se muestra el peso aproximado en KB.
- Se habilita **Registrar entrega con foto**.
- La foto se envía al backend junto con la ubicación.

La cámara usa `FileProvider` y guarda el archivo temporal en `cache/evidencias/`; no se almacena permanentemente en la galería del teléfono.

### 6.3 Cuenta demo

- Repartidor: `repartidor@crocanti.pe` / `repartidor123`.

---

## 7. Mapas y ubicación

- Google Maps SDK integrado en CLIENTE y REPARTIDOR.
- Componente compartido `RutaMapa`.
- Marcador naranja para la tienda.
- Marcador rojo para la entrega.
- Punto azul para la ubicación actual del repartidor.
- Línea de ruta entre tienda y entrega.
- Ventanas de información en los marcadores.
- Controles de zoom y brújula.
- Ajuste automático del encuadre para mostrar ambos puntos.
- La clave se lee desde el `meta-data` del manifiesto:

```xml
<meta-data
    android:name="com.google.android.geo.API_KEY"
    android:value="TU_CLAVE" />
```

- También se mantiene compatibilidad con `MAPS_API_KEY` en `local.properties`.
- La clave debe estar restringida a:
  - `com.example.crocanti_chiken_s5.cliente`
  - `com.example.crocanti_chiken_s5.repartidor`
  - La huella SHA-1 de debug.
- Debe estar habilitado **Maps SDK for Android**.

---

## 8. Notificaciones

- Permiso `POST_NOTIFICATIONS` en CLIENTE y REPARTIDOR.
- Notificaciones locales cuando cambia el estado de un pedido.
- En CLIENTE se notifican los avances del seguimiento.
- En REPARTIDOR se notifican las asignaciones y cambios relevantes.
- Se solicita permiso en Android 13 o superior.

---

## 9. Cámara y permisos

### 9.1 CLIENTE

- Permiso `android.permission.CAMERA`.
- Solicitud en tiempo de ejecución al pulsar **Escanear QR**.
- Escáner ZXing con actividad en vertical.
- Actividad del escáner no exportada.
- Si el usuario niega el permiso, se muestra un mensaje y no se abre la cámara.

### 9.2 REPARTIDOR

- Permiso `android.permission.CAMERA`.
- Solicitud en tiempo de ejecución al pulsar **Tomar foto de evidencia**.
- `FileProvider` con autoridad:

```text
com.example.crocanti_chiken_s5.repartidor.fileprovider
```

- Archivo de configuración `res/xml/file_paths.xml`.
- Captura con `ActivityResultContracts.TakePicture()`.
- Vista previa y envío en Base64.

### 9.3 ADMIN

- No requiere cámara para el flujo actual.
- La selección de imágenes de productos usa el selector del sistema, no la cámara.

---

## 10. Correcciones importantes

- Se corrigió una clave de Google Maps mal escrita en el manifiesto de CLIENTE.
- Se eliminó una variable duplicada `etasCargadas` en el ViewModel de REPARTIDOR.
- Se protegió `showInfoWindow()` con `runCatching` para evitar cierres inesperados del mapa.
- Se corrigió la orientación del escáner QR a vertical.
- Se limpiaron pedidos de prueba creados durante las validaciones.
- Se restauró el estado original del pedido `ORD-823829` después de probar la cámara.
- Se mantuvo el backend únicamente en el puerto `3000`.
- Se recreó el puente `adb reverse` cuando el emulador se reinició.

---

## 11. Scripts y operación

| Script | Función |
| --- | --- |
| `LEVANTAR_PROYECTO.cmd` | Verifica/levanta backend, crea `adb reverse`, instala los APK y abre las apps |
| `INICIAR_LAPTOP.cmd` | Arranque diario: backend, `adb reverse` y apertura de apps |
| `REPARAR_CONEXION.cmd` | Reconstruye `adb reverse` y comprueba el backend |
| `crocanti-backend\SINCRONIZAR.cmd` | Prueba de sincronización contra Neon |

Flujo recomendado:

1. Encender el emulador `Pixel_9` o conectar el celular por USB.
2. Verificar que el backend esté en `http://127.0.0.1:3000`.
3. Ejecutar `adb reverse tcp:3000 tcp:3000`.
4. Instalar los APK de `APKS/`.
5. Abrir las apps.

---

## 12. Pruebas realizadas

| Prueba | Resultado |
| --- | --- |
| Backend `GET /api/health` | Correcto |
| Conexión a Neon | Correcta |
| Compilación ADMIN | Correcta |
| Compilación CLIENTE | Correcta |
| Compilación REPARTIDOR | Correcta |
| Instalación de los 3 APK | Correcta |
| Login de administrador | Correcto |
| Login de cliente | Correcto |
| Login de repartidor | Correcto |
| Permiso de cámara en CLIENTE | Solicitado y concedido |
| Apertura del escáner QR | Correcta |
| Permiso de cámara en REPARTIDOR | Concedido |
| Apertura de cámara para evidencia | Correcta |
| Captura de foto de evidencia | Correcta |
| Vista previa y peso de la foto | Correcto |
| Mapa y marcadores | Cargando correctamente |
| ETA en CLIENTE y REPARTIDOR | Correcto |
| Pruebas unitarias Android | 50 en verde (23 CLIENTE, 15 ADMIN, 12 REPARTIDOR) |
| Pruebas backend (`npm test`) | 50 en verde |

> La lectura real de un QR necesita un QR físico o mostrado en otra pantalla.
> La cámara virtual del emulador no trae un QR por defecto.

---

## 13. Estado actual del proyecto

- Backend corriendo en `http://127.0.0.1:3000`.
- Emulador `Pixel_9` encendido.
- `adb reverse tcp:3000 tcp:3000` activo.
- ADMIN, CLIENTE y REPARTIDOR instalados.
- CLIENTE con sesión de `ronald@crocanti.com`.
- REPARTIDOR con sesión de `Repartidor Demo`.
- Permiso de cámara concedido en CLIENTE y REPARTIDOR.
- APK actualizados en `APKS/`:
  - `Crocanti-Admin-debug.apk`
  - `Crocanti-Cliente-debug.apk`
  - `Crocanti-Repartidor-debug.apk`
- Pedidos reales en Neon:
  - `ORD-069592` (id 12), entregado y pagado.
  - `ORD-823829` (id 16), entregado y pagado.
- Catálogo en Neon: 35 productos (30 del catálogo inicial + 5 existentes).
- Modelo ETA `eta_rf_v1` disponible y predicciones guardadas en `eta_predicciones`.
- Vistas `vw_bi_*` creadas y CSV exportados en `powerbi/datos/`.
- Sin pedidos de prueba pendientes.

---

## 14. Pendientes y recomendaciones

- Restringir la clave de Google Maps a los dos package names y al SHA-1 de debug.
- Verificar que **Maps SDK for Android** esté habilitado y que la facturación esté activa.
- Cambiar las contraseñas demo y los códigos de invitación antes de publicar.
- Firmar una versión release de los APK.
- Probar la lectura real del QR con dos dispositivos o un QR impreso.
- Agregar una prueba unitaria para el parser del payload QR.
- Considerar que `LEVANTAR_PROYECTO.cmd` no enciende el emulador automáticamente.
- Para usar Wi-Fi en Android 17, evaluar el permiso `ACCESS_LOCAL_NETWORK`.
- Usar HTTPS y un dominio propio en producción.

---

## 15. Detalle de los cambios del 16/11/2026

### CLIENTE

- **`CLIENTE/app/src/main/AndroidManifest.xml`**
  - Se agregó `android.permission.CAMERA`.
  - Se agregó `uses-feature` de cámara con `required="false"`.
  - Se registró `CaptureActivity` de ZXing en vertical y sin exportar.
  - Se corrigió la clave de Google Maps que tenía una comilla faltante.

- **`CLIENTE/app/build.gradle.kts`**
  - Se agregó `com.journeyapps:zxing-android-embedded:4.3.0`.

- **`CLIENTE/.../SeguimientoPedidoScreen.kt`**
  - Se agregaron los estados `qrPago` y `mensajeQr`.
  - Se agregó el lanzador `ScanContract`.
  - Se agregó la solicitud de permiso con `RequestPermission`.
  - Se agregó la tarjeta `QrPagoCard`.
  - Se implementó la validación del payload `BANCO-ANDINO|referencia|monto|orden`.
  - Se oculta la tarjeta si el pago ya está confirmado o el pedido fue cancelado.

- **`APKS/Crocanti-Cliente-debug.apk`**
  - Se recompiló y actualizó con el escáner y el permiso de cámara.

### REPARTIDOR

- **`REPARTIDOR/app/src/main/AndroidManifest.xml`**
  - Se agregó `android.permission.CAMERA`.
  - Se agregó `uses-feature` de cámara con `required="false"`.
  - Se agregó `FileProvider` con autoridad `${applicationId}.fileprovider`.

- **`REPARTIDOR/app/src/main/res/xml/file_paths.xml`**
  - Se creó el path de caché `evidencias/`.

- **`REPARTIDOR/.../PedidoDetalleScreen.kt`**
  - Se agregaron `fotoUri`, `camaraLauncher` y `pedirPermisoCamara`.
  - Se agregó `ActivityResultContracts.TakePicture()`.
  - Se agregó `crearArchivoEvidencia()`.
  - Se agregó el botón **Tomar foto de evidencia**.
  - Se mantuvo el botón **Elegir de la galería**.
  - Se muestra la vista previa y el peso de la foto.
  - Se mantiene el envío de la foto en Base64 junto con la ubicación.

- **`APKS/Crocanti-Repartidor-debug.apk`**
  - Se recompiló y actualizó con la cámara y el `FileProvider`.

### Documentación y limpieza

- **`README.md`**
  - Se agregó el enlace al historial.
  - Se actualizaron migraciones, roles, mapas, credenciales y flujo funcional.
- **`README_CAMBIOS.md`**
  - Se creó este documento.
- **Base de datos**
  - Se eliminó el pedido de prueba creado para validar el escáner.
  - Se restauró `ORD-823829` a `ENTREGADO_PAGADO`.
  - No quedaron pedidos de prueba pendientes.

---

## 15.1 CRM web (25/11/2026)

- **Componente:** Backend + web.
- **Qué se cambió:** se agregó un CRM web servido por Express en `/crm/`.
  - Dashboard con ventas, pedidos, ticket, pagos QR, tiempo medio, merma, calificación y pronóstico.
  - Pedidos con filtros, detalle, historial de eventos, cambios de estado y asignación de repartidores.
  - Cocina en kanban (recibido, en cocina, listo) con tiempos y alerta de demora.
  - Clientes derivados de los pedidos, productos, promociones, repartidores y caja.
  - Producción ML-01 por franja, crédito con simulación de cuota y reseñas.
  - Login con JWT en `sessionStorage`; roles `dueño`, `cajero` y `cocina`.
- **Archivos modificados:**
  - `crocanti-backend/crm/index.html`
  - `crocanti-backend/crm/styles.css`
  - `crocanti-backend/crm/app.js`
  - `crocanti-backend/app.js` (rutas `/crm/` y `/`)
  - `crocanti-backend/test/crm.test.js`
- **Prueba realizada:** login con los tres roles, navegación por todas las secciones, apertura de pedidos, renderizado responsive y `npm test`.
- **Resultado:** correcto. Backend con **93 pruebas en verde**.

---

## 16. Archivos clave

| Archivo | Descripción |
| --- | --- |
| `README.md` | Documentación general del proyecto |
| `README_CAMBIOS.md` | Este historial de cambios |
| `SINCRONIZACION_MANUAL.md` | Guía de sincronización y operación |
| `crocanti-backend/app.js` | Rutas y reglas del backend |
| `crocanti-backend/seguridad.js` | JWT, bcrypt y middleware de roles |
| `crocanti-backend/crm/` | CRM web servido en `/crm/` |
| `crocanti-backend/sql/` | Migraciones 001-013 |
| `CLIENTE/app/src/main/AndroidManifest.xml` | Permisos, Maps y configuración de CLIENTE |
| `REPARTIDOR/app/src/main/AndroidManifest.xml` | Permisos, Maps, cámara y FileProvider |
| `CLIENTE/.../SeguimientoPedidoScreen.kt` | Seguimiento, ETA, mapa y escaneo QR |
| `REPARTIDOR/.../PedidoDetalleScreen.kt` | Detalle, ruta, evidencia fotográfica y cobro QR |
| `APKS/` | APK debug de las tres apps |

---

## 17. Plantilla para registrar nuevos cambios

Usar este formato al agregar una nueva modificación:

```markdown
### DD/MM/AAAA — Título del cambio

- **Componente:** ADMIN / CLIENTE / REPARTIDOR / Backend / Base de datos.
- **Qué se cambió:** descripción breve.
- **Archivos modificados:**
  - `ruta/archivo1`
  - `ruta/archivo2`
- **Prueba realizada:** qué se verificó.
- **Resultado:** correcto / pendiente / con observaciones.
```

---

**Fin del historial.**
