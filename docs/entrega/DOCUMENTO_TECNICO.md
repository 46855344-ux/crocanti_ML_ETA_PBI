# Documento técnico · Crocanti Chicken

Sistema de pedidos, delivery, caja, crédito y analítica para **Crocanti Chicken**.

| Dato | Valor |
| --- | --- |
| Versión del documento | 1.1 |
| Fecha | 03/12/2026 |
| Backend local | `http://localhost:3000` |
| Backend desplegado | `https://crocanti-ml-eta-pbi-api-backend.onrender.com/` |
| Base de datos | Neon PostgreSQL |
| Apps | CLIENTE, ADMIN y REPARTIDOR (Android) |
| Web | CRM en `/crm/` |
| Documentos relacionados | [`README.md`](README.md), [`README_CAMBIOS.md`](README_CAMBIOS.md), [`EVIDENCIAS.md`](EVIDENCIAS.md), [`AGENTS.md`](AGENTS.md) |

---

## 1. Resumen ejecutivo

Crocanti Chicken es un sistema académico compuesto por tres aplicaciones Android,
un backend REST, un CRM web y un conjunto de modelos analíticos. El objetivo es
cubrir el ciclo completo de un pedido:

1. El cliente explora el catálogo y confirma un pedido (recojo o delivery).
2. El pedido puede crearse sin conexión y sincronizarse después.
3. El administrador o cajero lo recibe, lo envía a cocina y lo asigna a un repartidor.
4. El repartidor activa su turno, consulta la ruta, registra ubicación y sube evidencia.
5. El cobro se realiza en efectivo o con un QR del Banco Andino simulado.
6. El cliente sigue el pedido, ve el ETA y califica la entrega.
7. El dueño cierra caja, consulta analítica, crédito y producción sugerida.

La arquitectura es **MVVM + Offline-First** en Android y **REST + PostgreSQL** en el
servidor. La sincronización se basa en operaciones con `uuidOperation` para que los
reintentos no dupliquen datos.

---

## 2. Arquitectura general

```mermaid
flowchart LR
    subgraph Android["Aplicaciones Android"]
        C["CLIENTE<br/>Compose · Room"]
        A["ADMIN<br/>Compose · Room"]
        R["REPARTIDOR<br/>Compose · Room"]
    end

    subgraph Web["Web"]
        CRM["CRM<br/>HTML · CSS · JS"]
        BI["Power BI<br/>vw_bi_* / ml_*"]
    end

    API["API REST<br/>Node.js · Express"]
    DB[("Neon<br/>PostgreSQL")]
    BANK["Núcleo Banco Andino<br/>simulado"]
    S3[("Neon Object Storage<br/>o uploads/")]
    ML["Modelos<br/>ETA y producción"]

    C -->|"HTTP + JWT"| API
    A -->|"HTTP + JWT"| API
    R -->|"HTTP + JWT"| API
    CRM -->|"fetch + JWT"| API
    API --> DB
    API --> BANK
    API --> S3
    API --> ML
    DB --> BI
```

### 2.1 Componentes

| Componente | Ruta | Responsabilidad |
| --- | --- | --- |
| App CLIENTE | `CLIENTE/` | Catálogo, carrito, checkout, pago QR, seguimiento, mapas, ETA, calificaciones y escaneo de QR |
| App ADMIN | `ADMIN/` | Productos, promociones, pedidos, cocina, repartidores, caja, crédito, producción y analítica |
| App REPARTIDOR | `REPARTIDOR/` | Turno, pedidos asignados, ruta, ubicación, evidencia fotográfica y cobro QR |
| Backend | `crocanti-backend/` | API REST, autenticación, reglas de negocio, SQL y sincronización |
| CRM | `crocanti-backend/crm/` | Operación web para dueño, cajero y cocina |
| ML | `crocanti-backend/ml/` | Entrenamiento ETA, inferencia y producción sugerida |
| Power BI | `powerbi/` | Vistas SQL, CSV y medidas DAX |
| APK | `APKS/` | Builds debug listos para instalar |

### 2.2 Comunicación

- Android usa **Retrofit + OkHttp**; un interceptor añade `Authorization: Bearer <token>`.
- El CRM usa `fetch` contra el mismo origen; no hay CORS porque se sirve desde el backend.
- El backend expone JSON en `camelCase`; la base usa `snake_case`.
- Por defecto las apps apuntan al backend de Render por HTTPS.
- Para pruebas locales se compilan con `-PbaseUrl=http://127.0.0.1:3000/` y se usa
  `adb reverse tcp:3000 tcp:3000`.

### 2.3 Despliegue

| Entorno | Backend | Base de datos | Apps |
| --- | --- | --- | --- |
| Local | `node index.js` en el puerto 3000 | Neon (o PostgreSQL compatible) | Emulador o celular con `adb reverse` |
| Producción | Render | Neon | APK debug o build release firmado |

---

## 3. Aplicaciones Android

### 3.1 Datos comunes

| App | `applicationId` | Rol principal | `minSdk` | `targetSdk` |
| --- | --- | --- | --- | --- |
| CLIENTE | `com.example.crocanti_chiken_s5.cliente` | `cliente` | 24 | 37 |
| ADMIN | `com.example.crocanti_chiken_s5` | `dueno`, `cajero`, `cocina` | 24 | 37 |
| REPARTIDOR | `com.example.crocanti_chiken_s5.repartidor` | `repartidor` | 24 | 37 |

Todas usan Kotlin, Jetpack Compose, MVVM, Room, Coroutines/Flow y Retrofit.
El texto visible está en español y los iconos van acompañados de etiqueta.

### 3.2 Capas

```text
ui/screens        → pantallas Compose
viewmodel         → estado de UI (StateFlow / mutableStateOf)
data/repository   → reglas de negocio y sincronización
data/local        → Room: caché, carrito, pedidos y cola de operaciones
data/remote       → Retrofit, DTOs e interceptor JWT
util              → reglas puras y testeables
worker            → WorkManager para sincronización periódica
```

### 3.3 CLIENTE

- Registro e inicio de sesión contra la API.
- Catálogo con búsqueda, filtros y disponibilidad remota.
- Carrito, sugerencias de combos y checkout.
- Recojo o delivery; el delivery exige dirección guardada o punto en el mapa.
- Validación de zona de reparto de **5 km** (Haversine) en app y backend.
- Pago en efectivo o QR del Banco Andino.
- Seguimiento cada 5 segundos, línea de tiempo y notificaciones locales.
- Cancelación mientras el pedido esté `PENDIENTE`, `RECIBIDO` o `EN_COCINA`.
- Mapa con tienda, entrega y repartidor; ETA con rango.
- Calificación de 1 a 5 estrellas.
- Escaneo de QR con cámara o imagen de galería.
- Historial y pantalla de sincronización con pendientes y errores.

**Persistencia local:** `usuarios`, `productos`, `pedidos`, `detalle_pedido`,
`carrito_items`, `operaciones_pendientes`, `sync_metadata`.

### 3.4 ADMIN

- Inicio con tarjetas según rol.
- CRUD de productos y promociones.
- Pedidos: filtros, detalle, cambio de estado, cocina y asignación.
- Tablero de cocina con columnas **Recibido**, **En cocina** y **Listo**.
- Alerta roja después de 20 minutos en cocina.
- Asignación individual o salida agrupada de hasta 3 pedidos cercanos.
- Cierre de caja con conciliación bancaria y justificación de diferencias.
- Crédito: resumen, simulación, solicitud, cronograma y pago de cuotas.
- Producción sugerida por franja y registro de preparado/merma.
- Tablero del dueño y analítica.
- Sincronización con cola de operaciones y WorkManager.

**Persistencia local:** `usuarios`, `productos`, `promociones`,
`operaciones_pendientes`, `sync_metadata`.

### 3.5 REPARTIDOR

- Login y registro con código de invitación.
- Turno activo/inactivo y disponibilidad.
- Pedidos asignados con filtros por estado.
- Detalle con mapa, ruta, ETA y botón a Google Maps.
- Cambio de estado `LISTO → EN_CAMINO → ENTREGADO`.
- Registro de ubicación GPS/red mientras el turno está activo.
- Evidencia fotográfica con cámara o galería.
- Cobro QR: genera un QR real con ZXing y confirma el abono.
- Notificaciones locales de asignación y cambios.
- Cierre de sesión.

**Persistencia local:** `pedidos_asignados`, `operaciones_pendientes`.

### 3.6 Sesión y contraseñas locales

- El JWT se guarda en `SessionManager` (SharedPreferences en CLIENTE y
  REPARTIDOR; DataStore en ADMIN) y en memoria en `TokenStore`.
- Las contraseñas locales se guardan con **PBKDF2 + sal**; las claves antiguas en
  texto plano se migran en el siguiente login.
- Si no hay red, CLIENTE y ADMIN permiten el acceso offline solo a un usuario que
  ya se autenticó antes en el dispositivo.
- `AuthRepository.asegurarToken()` restaura el token persistido. Si expiró, se debe
  iniciar sesión de nuevo; no se reenvía la contraseña.

---

## 4. Backend

### 4.1 Estructura

```text
crocanti-backend/
├── index.js              # arranque del servidor y pool de Neon
├── app.js                # rutas, validaciones y reglas de negocio
├── seguridad.js          # bcrypt, JWT y middleware de roles
├── sync.js               # motor de POST /api/sync
├── nucleo_banco.js       # simulación del Banco Andino
├── almacenamiento.js     # S3 / respaldo local de evidencias
├── crm/                  # CRM web servido en /crm/
├── ml/                   # modelo ETA, producción y scripts Python
├── scripts/              # migraciones, seed y exportaciones
├── sql/                  # migraciones 001–014
└── test/                 # pruebas con node:test
```

### 4.2 Puesta en marcha

```powershell
cd crocanti-backend
npm.cmd install
npm.cmd start
```

El servidor escucha en el puerto `PORT` (3000 por defecto) y verifica la conexión
a Neon al arrancar. No crea tablas ni aplica migraciones automáticamente.

### 4.3 Variables de entorno

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `DATABASE_URL` | Sí | Cadena de conexión a Neon PostgreSQL |
| `PORT` | No | Puerto HTTP (3000 por defecto) |
| `JWT_SECRET` | Recomendada | Firma de tokens; si falta usa una clave de desarrollo |
| `JWT_EXPIRA` | No | Vigencia del token (`30d` por defecto) |
| `ADMIN_INVITE_CODE` | No | Código para registrar administradores |
| `REPARTIDOR_INVITE_CODE` | No | Código para registrar repartidores |
| `COMITE_CREDITO_TOKEN` | No | Token del comité para decidir solicitudes |
| `AWS_ENDPOINT_URL_S3` | No | Endpoint de Neon Object Storage |
| `AWS_REGION` | No | Región del bucket |
| `AWS_ACCESS_KEY_ID` | No | Credencial de storage |
| `AWS_SECRET_ACCESS_KEY` | No | Secreto de storage |
| `S3_BUCKET` | No | Bucket de evidencias |
| `S3_PUBLIC_BASE_URL` | No | CDN o dominio público opcional |

Si S3 no está configurado o falla, `POST /api/entregas` guarda la foto en
`uploads/` para no perder la entrega. En Render ese respaldo es temporal.

### 4.4 Cabeceras y errores

Todas las respuestas incluyen:

```text
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Cache-Control: no-store
```

Códigos usados:

| Código | Significado |
| --- | --- |
| 200 / 201 | Operación correcta / recurso creado |
| 400 | Datos inválidos o regla de negocio incumplida |
| 401 | Token ausente, inválido o expirado |
| 403 | Rol sin permiso o token de comité incorrecto |
| 404 | Recurso no encontrado |
| 409 | Conflicto: transición inválida, duplicado, pago no confirmado o fuera de zona |
| 413 | Lote de sincronización mayor a 200 operaciones |
| 500 | Error interno |

---

## 5. Modelo de datos

La base tiene **21 tablas** y **11 vistas** para Power BI. El esquema se aplica con
las migraciones de `crocanti-backend/sql/`. Las tablas `ml_*` guardan el puente de
modelos entrenados en Colab (ETA, demanda, ventas, churn y crédito).

### 5.1 Diagrama entidad-relación

```mermaid
erDiagram
    usuarios ||--o| repartidores : "perfil operativo"
    usuarios ||--o{ pedidos : "cliente"
    usuarios ||--o{ pedidos : "repartidor asignado"
    usuarios ||--o{ ubicaciones_repartidor : "reporta"
    usuarios ||--o{ cierres_caja : "cierra"
    usuarios ||--o{ solicitudes_credito : "solicita"
    tiendas ||--o{ pedidos : "despacha"
    productos ||--o{ detalle_pedido : "línea"
    productos ||--o{ promociones : "oferta"
    pedidos ||--o{ detalle_pedido : "contiene"
    pedidos ||--o{ pagos : "cobro"
    pedidos ||--o{ eventos_pedido : "historial"
    pedidos ||--o| entregas : "evidencia"
    pedidos ||--o| calificaciones : "reseña"
    pedidos ||--o| eta_predicciones : "ETA"
    solicitudes_credito ||--o{ credito_cuotas : "cronograma"

    usuarios {
        int id PK
        text nombre
        text correo UK
        text clave
        text rol
        text telefono
    }
    pedidos {
        int id PK
        text numero_orden
        numeric total
        text estado
        text uuid_operation UK
        int usuario_id FK
        int tienda_id FK
        int repartidor_id FK
        timestamptz creado_en
    }
    productos {
        int id PK
        text nombre UK
        text categoria
        numeric precio
        boolean disponible
        text uuid_operation UK
    }
    detalle_pedido {
        int id PK
        int pedido_id FK
        int producto_id FK
        int cantidad
        numeric precio_unitario
        numeric subtotal
    }
    pagos {
        int id PK
        int pedido_id FK
        text referencia UK
        numeric monto
        text estado
    }
    sync_operaciones {
        text uuid_operation PK
        text entidad
        text tipo_operacion
        int id_remoto
        int id_local
    }
```

### 5.2 Resumen de tablas

| Tabla | Propósito | Claves y reglas |
| --- | --- | --- |
| `usuarios` | Cuentas de cliente y staff | `correo` único; `rol` restringido; `clave` bcrypt |
| `tiendas` | Puntos de recojo/despacho | `nombre` único por `lower(nombre)` |
| `productos` | Catálogo | `uuid_operation` único; nombre único normalizado |
| `promociones` | Descuentos por producto | FK a `productos` con `ON DELETE CASCADE` |
| `pedidos` | Cabecera del pedido | `uuid_operation` único; FKs a usuario, tienda y repartidor |
| `detalle_pedido` | Líneas del pedido | `subtotal` generado; único `(pedido_id, producto_id)` |
| `repartidores` | Perfil operativo del repartidor | `usuario_id` único; turno y disponibilidad |
| `ubicaciones_repartidor` | Historial GPS | FK a `usuarios`; índice por fecha |
| `pagos` | Cobros QR | `uuid_operation` y `referencia` únicos |
| `eventos_pedido` | Línea de tiempo | `uuid_operation` único; FK al pedido |
| `entregas` | Evidencia fotográfica | Un registro por pedido |
| `calificaciones` | Reseña del cliente | Una por pedido; 1–5 estrellas |
| `cierres_caja` | Cierre diario | Una fila por fecha |
| `solicitudes_credito` | Solicitud del dueño | Estados y resumen compartido |
| `credito_cuotas` | Cronograma de crédito | Único `(solicitud_id, numero)` |
| `produccion` | Producción sugerida y real | Único `(fecha, franja)` |
| `eta_predicciones` | Última ETA por pedido | PK/FK `pedido_id` |
| `sync_operaciones` | Bitácora de idempotencia | PK `uuid_operation` |
| `ml_modelos` | Registro de modelos de Colab | PK `modelo_key`; métrica principal y JSON |
| `ml_metricas` | Métricas planas por modelo | FK a `ml_modelos`; única `(modelo, métrica)` |
| `ml_importancias` | Importancia de variables | FK a `ml_modelos`; única `(modelo, feature)` |

### 5.3 Diccionario de tablas

#### `usuarios`

`id` PK serial · `nombre` · `correo` · `clave` · `rol` · `telefono`

- `correo` tiene índice único por `lower(correo)`.
- `rol` acepta `administrador`, `admin`, `cliente`, `repartidor`, `delivery`,
  `cajero`, `cocina`, `dueno` y `dueño`.
- `clave` guarda bcrypt; las claves legadas en texto plano se migran en el login.

#### `tiendas`

`id` PK · `nombre` · `direccion` · `telefono` · `activa` · `latitud` · `longitud`

- `nombre` único por `lower(nombre)`.
- Las coordenadas se usan para validar la zona de 5 km y calcular ETA.

#### `productos`

`id` PK · `nombre` · `categoria` · `precio` · `descripcion` · `imagen_emoji` ·
`imagen_url` · `disponible` · `en_promocion` · `uuid_operation`

- `precio >= 0`; `uuid_operation` único.
- Índice único por `lower(trim(nombre))` para evitar duplicados.
- `disponible = false` oculta el producto del catálogo público.

#### `promociones`

`id` PK · `producto_id` FK · `descuento_porcentaje` · `activa` · `uuid_operation`

- `descuento_porcentaje` entre 0 y 100.
- `producto_id` con `ON DELETE CASCADE`.
- `uuid_operation` único para la sincronización.

#### `pedidos`

`id` PK · `numero_orden` · `total` · `tienda` · `tienda_id` FK · `usuario_id` FK ·
`tipo_pago` · `codigo_operacion` · `direccion_entrega` · `estado` · `fecha` ·
`uuid_operation` · `tipo_entrega` · `repartidor_id` FK · `costo_delivery` ·
`telefono_entrega` · `latitud_entrega` · `longitud_entrega` · `creado_en`

- `uuid_operation` único: base de la idempotencia.
- `usuario_id` y `tienda_id` usan `ON DELETE SET NULL`.
- `repartidor_id` referencia `usuarios.id` con `ON DELETE SET NULL`.
- `fecha` es texto (`dd/MM/yyyy HH:mm`); `creado_en` es la fecha real de negocio.
- `estado` se valida contra el mapa de transiciones del backend.

#### `detalle_pedido`

`id` PK · `pedido_id` FK · `producto_id` FK · `nombre_producto` · `cantidad` ·
`precio_unitario` · `subtotal`

- `subtotal` es `GENERATED ALWAYS AS (cantidad * precio_unitario) STORED`.
- `cantidad > 0`; `precio_unitario >= 0`.
- `producto_id` usa `ON DELETE SET NULL` para conservar la línea histórica.
- Único `(pedido_id, producto_id)`.

#### `repartidores`

`id` PK · `usuario_id` FK único · `turno_activo` · `disponible` · `latitud` ·
`longitud` · `actualizado_en`

- `usuario_id` con `ON DELETE CASCADE`.
- Solo los repartidores con turno activo y disponibilidad pueden recibir pedidos.

#### `ubicaciones_repartidor`

`id` bigserial PK · `repartidor_id` FK · `latitud` · `longitud` · `fecha_hora`

- Historial de posiciones reportadas por la app REPARTIDOR.

#### `pagos`

`id` PK · `uuid_operation` · `pedido_id` FK · `medio` · `monto` · `referencia` ·
`nro_operacion_banco` · `estado` · `expira_en` · `confirmado_en` · `creado_en`

- `uuid_operation` y `referencia` son únicos.
- Estados usados: `PENDIENTE`, `QR_GENERADO`, `CONFIRMADO`.
- En pedidos QR, el pedido solo pasa a `ENTREGADO_PAGADO` con abono confirmado
  por el banco; el efectivo se cobra contra entrega.

#### `eventos_pedido`

`id` bigserial PK · `uuid_operation` · `pedido_id` FK · `estado` · `fecha_hora` ·
`usuario_id` FK · `nota`

- Línea de tiempo visible en CLIENTE y CRM.
- `uuid_operation` único para evitar eventos duplicados.

#### `entregas`

`id` PK · `pedido_id` FK único · `foto_url` · `latitud` · `longitud` · `fecha_hora`

- Una evidencia por pedido; el pedido se marca entregado en la misma operación.

#### `calificaciones`

`id` PK · `pedido_id` FK único · `usuario_id` FK · `estrellas` · `comentario` ·
`creado_en`

- `estrellas` entre 1 y 5; una calificación por pedido.

#### `cierres_caja`

`id` PK · `fecha` única · `total_ventas` · `total_entregado` · `total_efectivo` ·
`total_qr` · `total_abonos` · `diferencia` · `estado` · `justificacion` ·
`usuario_id` FK · `creado_en` · `cerrado_en`

- Un cierre por fecha; la diferencia debe justificarse para cerrar.

#### `solicitudes_credito`

`id` PK · `usuario_id` FK · `monto_solicitado` · `ventas_ultimo_mes` ·
`autoriza_compartir` · `estado` · `observacion` · `creado_en` · `actualizado_en` ·
`plazo_meses` · `tasa_anual` · `cuota_mensual` · `total_pagar` · `finalidad` ·
`resumen_compartido` JSONB · `decidido_en` · `desembolsado_en`

- Estados: `ENVIADO`, `EN_EVALUACION`, `APROBADO`, `CONDICIONADO`, `RECHAZADO`,
  `DESEMBOLSADO`.
- Tasa anual fija de 18 % y plazos de 3 a 36 meses para la simulación.

#### `credito_cuotas`

`id` PK · `solicitud_id` FK · `numero` · `fecha_vencimiento` · `capital` ·
`interes` · `cuota` · `saldo` · `estado` · `pagado_en` ·
`nro_operacion_banco` · `creado_en`

- Único `(solicitud_id, numero)`.
- La cuota pasa a `PAGADA` solo con confirmación del banco.

#### `produccion`

`id` PK · `fecha` · `franja` · `sugerido` · `preparado` · `vendido` · `sobrante` ·
`actualizado_en` · `esperado` · `minimo` · `maximo` · `modelo`

- Único `(fecha, franja)`.
- Guarda el pronóstico ML-01 y el resultado real para calcular merma.

#### `eta_predicciones`

`pedido_id` PK/FK · `eta_minutos` · `eta_minimo` · `eta_maximo` · `modelo` ·
`distancia_km` · `carga_cocina` · `repartidores_disponibles` · `hora_sin` ·
`dia_semana` · `cantidad_items` · `total` · `creado_en` · `actualizado_en`

- Una predicción por pedido; sirve para comparar ETA vs. tiempo real en Power BI.

#### `sync_operaciones`

`uuid_operation` PK · `entidad` · `tipo_operacion` · `id_remoto` · `id_local` ·
`procesado_en`

- Bitácora de idempotencia de `POST /api/sync`.
- `entidad` ∈ {`PRODUCTO`, `PROMOCION`}; `tipo_operacion` ∈ {`INSERT`, `UPDATE`, `DELETE`}.

#### `ml_modelos`

`modelo_key` PK · `nombre` · `version` · `algoritmo` · `target` · `dataset` ·
`metrica_principal` · `valor_principal` · `metricas` JSONB · `hiperparametros` JSONB ·
`entrenado_en` · `excel_sha256` · `run_id` · `actualizado_en`

- Un registro por modelo: `eta`, `demanda`, `ventas`, `churn`, `credito_aprobado`
  y `credito_mora`.
- `metricas` guarda el JSON completo; `ml_metricas` lo expone en filas para Power BI.
- Se carga con `npm run exportar-ml` o con la celda 7 del notebook de Colab.

#### `ml_metricas`

`id` PK · `modelo_key` FK · `metrica` · `valor` · `conjunto` · `run_id` · `actualizado_en`

- Una fila por métrica canónica (`mae`, `rmse`, `r2`, `auc`, `accuracy`, `f1`, etc.).
- `conjunto` distingue `prueba` de `oof` (mora).
- Único `(modelo_key, metrica)`.

#### `ml_importancias`

`id` PK · `modelo_key` FK · `feature` · `importancia` · `run_id` · `actualizado_en`

- Importancia de variables para ETA, ventas, churn y mora.
- Único `(modelo_key, feature)`.

### 5.4 Índices y restricciones destacadas

| Índice / restricción | Tabla | Efecto |
| --- | --- | --- |
| `ux_usuarios_correo_lower` | `usuarios` | Correos únicos sin distinguir mayúsculas |
| `ux_productos_uuid_operation` | `productos` | Idempotencia de sync |
| `ux_productos_nombre_normalizado` | `productos` | Evita duplicados por nombre |
| `ux_promociones_uuid_operation` | `promociones` | Idempotencia de sync |
| `ux_pedidos_uuid_operation` | `pedidos` | Evita pedidos duplicados por reintento |
| `ux_detalle_pedido_pedido_producto` | `detalle_pedido` | Una línea por producto y pedido |
| `ux_tiendas_nombre` | `tiendas` | Nombres de tienda únicos |
| `ux_pagos_uuid_operation` / `ux_pagos_referencia` | `pagos` | Un QR por operación |
| `ux_eventos_uuid_operation` | `eventos_pedido` | Un evento por operación |
| `ux_entregas_pedido` | `entregas` | Una evidencia por pedido |
| `ux_calificaciones_pedido` | `calificaciones` | Una reseña por pedido |
| `ux_cierres_fecha` | `cierres_caja` | Un cierre por día |
| `ux_credito_cuotas_solicitud_numero` | `credito_cuotas` | Cronograma sin cuotas repetidas |
| `ux_produccion_fecha_franja` | `produccion` | Una fila por franja |
| `ix_ml_metricas_modelo` | `ml_metricas` | Consultas por modelo |
| `ix_ml_importancias_modelo` | `ml_importancias` | Top de variables por modelo |

### 5.5 Correspondencia con Room

| Neon | ADMIN | CLIENTE | REPARTIDOR |
| --- | --- | --- | --- |
| `usuarios` | `usuarios` | `usuarios` | — |
| `productos` | `productos` | `productos` | — |
| `promociones` | `promociones` | — (marca en producto) | — |
| `pedidos` | — (API) | `pedidos` | `pedidos_asignados` |
| `detalle_pedido` | — (API) | `detalle_pedido` | — |
| `sync_operaciones` | `operaciones_pendientes` | `operaciones_pendientes` | `operaciones_pendientes` |
| — | `sync_metadata` | `sync_metadata` + `carrito_items` | — |

---

## 6. API REST

### 6.1 Convenciones

- Base local: `http://localhost:3000`
- Base producción: `https://crocanti-ml-eta-pbi-api-backend.onrender.com`
- Formato: JSON; fechas de pedido como texto `dd/MM/yyyy HH:mm`.
- Autenticación: `Authorization: Bearer <JWT>`.
- El token se obtiene en `POST /api/auth/login` o `POST /api/auth/register`.
- Las rutas administrativas validan el grupo de rol en el servidor.
- `GET /` redirige a `/crm/`.

### 6.2 Endpoints

#### Autenticación y catálogo

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| GET | `/api/health` | Público | Estado del servicio y almacenamiento |
| POST | `/api/auth/login` | Público | Login con correo y contraseña |
| POST | `/api/auth/register` | Público | Registro de cliente; staff exige código de invitación |
| GET | `/api/productos` | Público / staff | Catálogo; `?incluirNoDisponibles=true` para staff |
| GET | `/api/productos/:id` | Público / staff | Detalle; ocultos solo para staff |
| POST | `/api/productos` | Dueño | Crear producto |
| PUT | `/api/productos/:id` | Dueño | Editar producto |
| DELETE | `/api/productos/:id` | Dueño | Eliminar producto |
| GET | `/api/promociones` | Público | Listar promociones activas |
| GET | `/api/promociones/:id` | Público | Detalle de promoción |
| POST | `/api/promociones` | Dueño | Crear promoción |
| PUT | `/api/promociones/:id` | Dueño | Editar promoción |
| DELETE | `/api/promociones/:id` | Dueño | Eliminar promoción |
| GET | `/api/tiendas` | Público | Tiendas activas |

#### Pedidos y cocina

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| POST | `/api/pedidos` | Cliente / admin | Crear pedido; idempotente por `uuidOperation` |
| GET | `/api/pedidos` | Cliente / admin / repartidor | El cliente solo ve los suyos; admin y repartidor ven todos |
| GET | `/api/pedidos/:id` | Cliente / admin / repartidor | Detalle con líneas, pago y repartidor |
| GET | `/api/pedidos/:id/eventos` | Cliente / admin / repartidor | Línea de tiempo |
| PUT | `/api/pedidos/:id/estado` | Admin / repartidor | Avanzar estado; cocina solo a `EN_COCINA`/`LISTO` |
| POST | `/api/pedidos/:id/cancelar` | Cliente | Cancelar el propio pedido hasta `EN_COCINA` |
| GET | `/api/cocina/comandas` | Cocina / cajero / dueño | Comandas activas para el tablero |

#### Repartidores y entregas

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| GET | `/api/repartidores` | Cajero / dueño | Repartidores, turno y carga |
| PUT | `/api/pedidos/:id/asignar` | Cajero / dueño | Asignar uno o hasta 3 pedidos cercanos |
| GET | `/api/repartidor/pedidos` | Repartidor | Pedidos asignados |
| GET | `/api/repartidor/perfil` | Repartidor | Perfil y turno |
| PUT | `/api/repartidor/turno` | Repartidor | Activar/desactivar turno |
| POST | `/api/repartidor/ubicacion` | Repartidor | Registrar latitud/longitud |
| POST | `/api/entregas` | Repartidor | Registrar evidencia fotográfica y entrega |
| GET | `/api/pedidos/:id/repartidor-ubicacion` | Cliente dueño / admin / repartidor | Ubicación del repartidor mientras está `EN_CAMINO` |

#### Pagos y caja

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| POST | `/api/pagos/qr` | Admin / repartidor | Generar/reutilizar QR de cobro |
| GET | `/api/pagos/:pedidoId` | Cliente / admin / repartidor | Estado del pago del pedido |
| POST | `/api/pagos/:pagoId/confirmar` | Admin / repartidor | Confirmar abono contra el núcleo bancario |
| GET | `/api/caja/cierre` | Cajero / dueño | Resumen y conciliación de un día |
| GET | `/api/caja/cierres` | Cajero / dueño | Histórico de cierres |
| POST | `/api/caja/cerrar` | Cajero / dueño | Cerrar caja con justificación si hay diferencias |

#### Crédito, analítica, producción y ML

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| GET | `/api/credito/resumen` | Dueño | Ventas agregadas para la solicitud |
| GET | `/api/credito/solicitudes` | Dueño | Solicitudes y cronogramas del dueño |
| POST | `/api/credito/cuota` | Dueño | Simular cuota, interés y cronograma |
| POST | `/api/credito/solicitudes` | Dueño | Crear solicitud con resumen compartido |
| POST | `/api/credito/solicitudes/:id/decision` | Comité (token) | Aprobar, condicionar, rechazar o desembolsar |
| POST | `/api/credito/cuotas/:id/pagar` | Dueño | Pagar una cuota con confirmación bancaria |
| GET | `/api/analitica/ventas` | Dueño | Ventas y series históricas |
| GET | `/api/analitica/tablero` | Dueño | Tablero del día |
| GET | `/api/produccion/sugerida` | Cocina / dueño | Pronóstico de las próximas franjas |
| POST | `/api/produccion/preparado` | Cocina / dueño | Registrar preparado y merma |
| GET | `/api/ml/combos` | Público | Sugerencias de combos |
| GET | `/api/ml/eta/modelo` | Público | Métricas del modelo ETA |
| GET | `/api/pedidos/:id/eta` | Cliente / admin / repartidor | ETA con rango y distancia |

#### Sincronización, calificaciones y CRM

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| POST | `/api/sync` | Dueño | Procesar lote de operaciones (máx. 200) |
| GET | `/api/pedidos/:id/calificacion` | Cliente / admin / repartidor | Consultar reseña |
| POST | `/api/pedidos/:id/calificar` | Cliente | Registrar 1–5 estrellas |
| GET | `/api/calificaciones/resumen` | Dueño | Promedio y cantidad de reseñas |
| GET | `/` | Público | Redirige a `/crm/` |
| GET | `/crm/` | Público (login) | CRM web |

### 6.3 Ejemplos

**Login**

```http
POST /api/auth/login
Content-Type: application/json

{
  "correo": "admin@crocanti.com",
  "clave": "admin123"
}
```

Respuesta:

```json
{
  "token": "eyJhbGciOi...",
  "usuario": {
    "id": 2,
    "nombre": "admin",
    "correo": "admin@crocanti.com",
    "rol": "administrador"
  }
}
```

**Crear pedido idempotente**

```http
POST /api/pedidos
Authorization: Bearer <token>
Content-Type: application/json

{
  "numeroOrden": "ORD-373907",
  "total": 14.5,
  "tienda": "Tienda Chiclayo Centro",
  "tipoPago": "Efectivo",
  "estado": "PENDIENTE",
  "fecha": "30/11/2026 03:12",
  "uuidOperation": "edad7e46-b0ae-451f-afa1-96c084c70623",
  "usuarioCorreo": "ronald@crocanti.com",
  "tipoEntrega": "RECOJO",
  "detalles": [
    {
      "productoId": 1,
      "nombreProducto": "1/2 Pollo",
      "cantidad": 1,
      "precioUnitario": 14.5
    }
  ]
}
```

Si se repite el mismo `uuidOperation`, el backend devuelve el mismo `id` y
reemplaza el detalle; no crea otra cabecera.

**Sincronizar operaciones del ADMIN**

```http
POST /api/sync
Authorization: Bearer <token>
Content-Type: application/json

{
  "operaciones": [
    {
      "uuidOperation": "0de28471-55bc-4132-a012-b2ca33f8aabd",
      "entidad": "PRODUCTO",
      "tipoOperacion": "INSERT",
      "idLocal": 36,
      "datosJson": "{\"nombre\":\"Combo Crocanti\",\"categoria\":\"Combos\",\"precio\":25.9}"
    }
  ]
}
```

Respuesta:

```json
{
  "resultados": [
    {
      "uuidOperation": "0de28471-55bc-4132-a012-b2ca33f8aabd",
      "idRemoto": 45,
      "exito": true,
      "mensajeError": null
    }
  ]
}
```

---

## 7. Seguridad y permisos

### 7.1 Roles

El backend agrupa los roles históricos en tres grupos:

| Grupo | Roles aceptados | Uso |
| --- | --- | --- |
| `admin` | `administrador`, `admin`, `dueno`, `dueño`, `cajero`, `cocina`, `cocinero` | Rutas administrativas |
| `repartidor` | `repartidor`, `delivery` | Rutas de reparto |
| `cliente` | Cualquier otro rol o usuario sin rol administrativo | Rutas del cliente |

Además, `protegerAdmin(...)` restringe a roles administrativos concretos y
`bloquearRolAdmin('cajero')` o `bloquearRolAdmin('cocina')` impiden acciones
puntuales.

### 7.2 Matriz de permisos funcionales

| Acción | Dueño | Cajero | Cocina | Cliente | Repartidor |
| --- | :---: | :---: | :---: | :---: | :---: |
| Ver tablero / analítica | Sí | No | No | No | No |
| Gestionar productos y promociones | Sí | No | No | No | No |
| Ver pedidos y comandas | Sí | Sí | Sí | Solo los propios | Solo asignados |
| Cambiar estado del pedido | Sí | No | Solo cocina | No | Sí, según flujo |
| Asignar repartidor / salida | Sí | Sí | No | No | No |
| Cerrar caja | Sí | Sí | No | No | No |
| Crédito | Sí | No | No | No | No |
| Producción sugerida | Sí | No | Sí | No | No |
| Confirmar pagos QR | Sí | Sí | No | No | Sí |
| Sincronización de catálogo | Sí | No | No | No | No |
| Calificar pedido | No | No | No | Sí | No |
| Ver/editar su perfil y turno | No | No | No | No | Sí |

### 7.3 Permisos Android

| Permiso | CLIENTE | ADMIN | REPARTIDOR | Uso |
| --- | :---: | :---: | :---: | --- |
| `INTERNET` | Sí | Sí | Sí | API REST |
| `ACCESS_NETWORK_STATE` | Sí | Sí | Sí | Conectividad y modo offline |
| `ACCESS_LOCAL_NETWORK` | Sí | Sí | Sí | Red local en Android 17+ |
| `POST_NOTIFICATIONS` | Sí | Sí | Sí | Notificaciones locales |
| `CAMERA` | Sí | No | Sí | Escaneo QR / evidencia |
| `ACCESS_FINE_LOCATION` | No | No | Sí | Ubicación del repartidor |
| `ACCESS_COARSE_LOCATION` | No | No | Sí | Ubicación aproximada |

`REPARTIDOR` declara `FileProvider` con autoridad
`${applicationId}.fileprovider` para guardar la foto temporal de evidencia.
Las `uses-feature` de cámara y GPS son `required="false"` para no bloquear la
instalación en equipos sin esos sensores.

### 7.4 Autenticación y contraseñas

- Backend: **bcrypt** con 10 rondas.
- Token: **JWT** firmado con `JWT_SECRET`, expiración configurable (`30d` por defecto).
- Header: `Authorization: Bearer <token>`.
- Registro público: solo clientes.
- Staff: requiere `ADMIN_INVITE_CODE` o `REPARTIDOR_INVITE_CODE`.
- Android: contraseña local con **PBKDF2 + sal**; nunca en texto plano.
- Comité de crédito: header `x-comite-token` con `COMITE_CREDITO_TOKEN`.

### 7.5 Protección de datos

- El resumen de crédito no incluye nombres, correos, teléfonos ni direcciones.
- Las fotos de entrega se guardan en S3 o en `uploads/`; no se exponen rutas internas.
- El CRM guarda el JWT en `sessionStorage` y lo borra al cerrar la pestaña.
- `local.properties`, `.env` y keystores están excluidos de Git y del indexado de IA.

---

## 8. Sincronización offline-first

### 8.1 Principios

1. La UI nunca espera a la red para confirmar una acción local.
2. Room guarda la entidad y la operación pendiente en **una sola transacción**.
3. Cada operación tiene un `uuidOperation` único e inmutable.
4. El servidor aplica la operación una sola vez y registra el UUID.
5. Un reintento devuelve el mismo resultado; no duplica filas.
6. Un error de validación se marca como `ERROR` y no bloquea las demás operaciones.

### 8.2 Flujo ADMIN (productos y promociones)

```mermaid
sequenceDiagram
    participant UI as App ADMIN
    participant Room as Room
    participant API as POST /api/sync
    participant DB as Neon

    UI->>Room: Guardar producto/promoción + operación PENDIENTE
    UI->>API: Lote de operaciones (máx. 200)
    loop Cada operación
        API->>DB: BEGIN
        API->>DB: ¿uuid_operation ya existe?
        alt Ya existe
            DB-->>API: id_remoto guardado
        else Nueva
            API->>DB: INSERT / UPDATE / DELETE
            API->>DB: Registrar sync_operaciones
        end
        API->>DB: COMMIT
    end
    API-->>UI: resultados[] con exito e idRemoto
    UI->>Room: Guardar idRemoto y eliminar operación
    UI->>API: Descargar catálogo y promociones
```

Estados de la cola: `PENDIENTE → ENVIANDO → SINCRONIZADO` o `ERROR`.
Si la app se cierra en `ENVIANDO`, al volver se reinicia a `PENDIENTE`.

### 8.3 Flujo CLIENTE (pedidos)

```mermaid
sequenceDiagram
    participant UI as App CLIENTE
    participant Room as Room
    participant API as POST /api/pedidos
    participant DB as Neon

    UI->>Room: Pedido + líneas + operación CREAR_PEDIDO (una transacción)
    Note over UI,Room: Sin red el pedido queda PENDIENTE
    UI->>API: DTO con uuidOperation
    API->>DB: INSERT ... ON CONFLICT (uuid_operation) DO UPDATE
    API->>DB: DELETE detalle anterior + INSERT líneas
    API->>DB: COMMIT
    API-->>UI: id remoto
    UI->>Room: pedido SINCRONIZADO + idRemoto + operación SINCRONIZADO
```

Estados locales del pedido:

| Estado | Significado |
| --- | --- |
| `PENDIENTE` | Creado en el dispositivo, aún no confirmado por el servidor |
| `SINCRONIZADO` | Subido correctamente; el servidor ya tiene el pedido |
| `ERROR` | El servidor rechazó la operación; se muestra el motivo |

Después de sincronizar, el estado real del pedido lo impone el servidor:
`PENDIENTE → RECIBIDO → EN_COCINA → LISTO → EN_CAMINO → ENTREGADO →
ENTREGADO_PAGADO`, con `CANCELADO` y `NO_ENTREGADO` como salidas.

### 8.4 Idempotencia

| Escenario | Mecanismo |
| --- | --- |
| Reintento de pedido | `pedidos.uuid_operation` único + `ON CONFLICT ... DO UPDATE` |
| Reintento de línea | Se borra el detalle anterior y se inserta de nuevo en la misma transacción |
| Reintento de sync ADMIN | `sync_operaciones.uuid_operation` como PK; si existe, devuelve `id_remoto` |
| Producto con mismo nombre | Búsqueda por `lower(trim(nombre))` antes de insertar |
| Promoción creada antes que su producto | Traducción `id_local → id_remoto` desde `sync_operaciones` |
| Evento duplicado | `eventos_pedido.uuid_operation` único |
| Pago duplicado | `pagos.uuid_operation` y `pagos.referencia` únicos |

### 8.5 Conflictos rechazados

El backend no sobrescribe silenciosamente un conflicto de negocio. Devuelve
`409` y la app muestra el mensaje:

| Conflicto | Respuesta |
| --- | --- |
| Transición de estado inválida | `{"error":"No se puede pasar de PENDIENTE a ENTREGADO","transicionesPermitidas":[...]}` |
| Producto duplicado | `{"error":"Ya existe un producto con ese nombre"}` |
| Delivery fuera de zona | `{"error":"La dirección está a X km...","codigo":"FUERA_DE_ZONA"}` |
| QR sin abono confirmado | `{"error":"El banco no confirma el abono","codigo":"ABONO_NO_CONFIRMADO"}` |
| Comité sin token | `403` |

En la cola del ADMIN, un error de una operación se guarda en `mensajeError` y las
demás operaciones del lote continúan.

### 8.6 Frecuencia de sincronización

| App | Mientras está visible | Segundo plano |
| --- | --- | --- |
| ADMIN | Cada 20 s | WorkManager cada 15 min |
| CLIENTE | Cada 5 s | WorkManager cada 15 min |
| REPARTIDOR | Cada 5 s | WorkManager / al abrir |

### 8.7 Verificación en Neon

```sql
SELECT id, numero_orden, estado, uuid_operation
FROM pedidos
ORDER BY id DESC
LIMIT 10;

SELECT uuid_operation, entidad, tipo_operacion, id_remoto, id_local, procesado_en
FROM sync_operaciones
ORDER BY procesado_en DESC
LIMIT 10;

SELECT uuid_operation, count(*) AS veces
FROM pedidos
WHERE uuid_operation IS NOT NULL
GROUP BY uuid_operation
HAVING count(*) > 1;
```

La última consulta debe devolver **0 filas**.

---

## 9. Flujos funcionales

### 9.1 Ciclo del pedido

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE
    PENDIENTE --> RECIBIDO
    PENDIENTE --> EN_COCINA
    PENDIENTE --> CANCELADO
    RECIBIDO --> EN_COCINA
    RECIBIDO --> CANCELADO
    EN_COCINA --> LISTO
    EN_COCINA --> CANCELADO
    LISTO --> EN_CAMINO
    LISTO --> ENTREGADO
    LISTO --> ENTREGADO_PAGADO
    LISTO --> CANCELADO
    EN_CAMINO --> ENTREGADO
    EN_CAMINO --> ENTREGADO_PAGADO
    EN_CAMINO --> NO_ENTREGADO
    ENTREGADO --> ENTREGADO_PAGADO
    NO_ENTREGADO --> EN_CAMINO
    NO_ENTREGADO --> CANCELADO
    ENTREGADO_PAGADO --> [*]
    CANCELADO --> [*]
```

- El cliente solo puede cancelar hasta `EN_COCINA`.
- La cocina solo puede avanzar a `EN_COCINA` o `LISTO`.
- Un pedido QR no puede marcarse pagado sin abono confirmado.
- `ENTREGADO_PAGADO` es terminal.

### 9.2 Checkout y zona de delivery

1. El cliente elige recojo o delivery.
2. Para delivery debe seleccionar una dirección guardada o marcar el punto en el mapa.
3. La app calcula la distancia Haversine a la tienda.
4. Si supera **5 km**, deshabilita delivery y solo permite recojo.
5. El backend repite la validación al crear el pedido y responde `409 FUERA_DE_ZONA`.

### 9.3 Pago QR

1. Al crear un pedido QR se crea un registro `pagos` en estado `PENDIENTE` o
   `QR_GENERADO` con referencia única.
2. El repartidor genera el QR con payload:
   `BANCO-ANDINO|referencia|monto|numero_orden`.
3. El cliente escanea el QR o elige una imagen; la app valida que corresponda al pedido.
4. El repartidor confirma el cobro; el backend consulta el núcleo simulado.
5. Solo si el banco confirma referencia, monto y vigencia, el pago pasa a
   `CONFIRMADO` y el pedido puede pasar a `ENTREGADO_PAGADO`.
6. El cliente muestra “Pagado” únicamente cuando la API devuelve
   `pagoEstado = CONFIRMADO` y `pagoBancoConfirmado = true`.

### 9.4 Entrega con evidencia

1. El repartidor marca `EN_CAMINO`.
2. La app registra ubicación mientras el turno está activo.
3. Antes de entregar, toma una foto o elige una de la galería.
4. La imagen se reduce a 1024 px y se comprime en JPEG al 75 %.
5. `POST /api/entregas` guarda la foto en S3 o en `uploads/` y registra
   `entregas` + `eventos_pedido`.
6. El pedido pasa a `ENTREGADO`.

### 9.5 Cierre de caja

- `GET /api/caja/cierre?fecha=...` separa QR recojo, QR contraentrega y efectivo.
- Los abonos se toman de pagos `CONFIRMADO` con `nro_operacion_banco`.
- Devuelve `pedidosSinAbono` y `abonosSinPedido` para conciliar.
- Si hay diferencias sin justificar, `POST /api/caja/cerrar` responde
  `400 DIFERENCIAS_SIN_JUSTIFICAR`.
- El cierre queda en `cierres_caja` con una fila por fecha.

### 9.6 Crédito

1. El dueño consulta el resumen de ventas de los últimos 30 días.
2. Simula monto, plazo (3–36 meses) y tasa anual (18 %).
3. Envía la solicitud autorizando compartir el resumen.
4. El comité externo (token) decide: `EN_EVALUACION`, `APROBADO`,
   `CONDICIONADO`, `RECHAZADO` o `DESEMBOLSADO`.
5. Si se aprueba, se genera `credito_cuotas` con capital, interés, cuota y saldo.
6. El pago de una cuota solo se registra con confirmación del banco.
7. Un worker diario recuerda las cuotas próximas a vencer.

### 9.7 Producción sugerida (ML-01)

- Se calcula por día de la semana y franja horaria.
- Usa el promedio ponderado de las últimas 4 semanas, dando más peso a las recientes.
- Devuelve valor esperado, mínimo, máximo y confianza.
- La app permite registrar `preparado` y `sobrante`; el backend calcula la merma.
- La tabla `produccion` guarda sugerido, preparado, vendido, sobrante y el modelo.

### 9.8 Calificaciones

- Solo el cliente dueño del pedido puede calificar.
- Una calificación por pedido, de 1 a 5 estrellas con comentario opcional.
- El resumen se muestra en el tablero del dueño y en el CRM.

### 9.9 Mapas y ETA

- `RutaMapa` muestra tienda, entrega, repartidor y ruta.
- Google Maps SDK está integrado en CLIENTE y REPARTIDOR.
- El ETA usa distancia Haversine, carga de cocina, repartidores disponibles,
  hora, día, fin de semana, cantidad de ítems, total y tipo de entrega.
- Mientras el pedido está `EN_CAMINO`, el ETA se recalcula con la ubicación real
  del repartidor.

---

## 10. Analítica y machine learning

### 10.1 Modelo ETA

| Métrica | Modelo ML | Heurístico anterior |
| --- | ---: | ---: |
| MAE | **3.38 min** | 8.51 min |
| RMSE | **4.27 min** | 10.45 min |
| R² | **0.940** | — |
| Mejora MAE | **60.3 %** | — |

- Modelo: `RandomForestRegressor` exportado a JSON e inferido en Node.js.
- Endpoint: `GET /api/pedidos/:id/eta`.
- Respuesta: `etaMinutos`, `etaMinimo`, `etaMaximo`, `modelo`.
- Cada predicción se guarda en `eta_predicciones`.
- **Limitación:** el modelo actual se entrenó con 3,200 registros sintéticos porque
  aún hay pocos pedidos entregados reales. El pipeline queda listo para reentrenar.

### 10.2 Modelos desde Excel

`ml/entrenar_modelos_excel.py` entrena ETA, demanda, ventas, churn y crédito desde
`powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx`. Resultados documentados:

| Modelo | Métrica |
| --- | --- |
| ETA | MAE 4.70 min (R² 0.430) |
| Demanda | MAE 2.71 unidades (R² 0.375) |
| Ventas | MAE S/ 149.17 (R² 0.613) |
| Churn | AUC 0.859 |
| Aprobación de crédito | AUC 0.954 |
| Mora | AUC 0.637 |

El modelo `eta_rf_v1` sigue activo en el backend hasta conectar estos artefactos.

### 10.3 Power BI

Vistas disponibles:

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

Las vistas `vw_bi_pedidos`, `vw_bi_detalle` y `vw_bi_ventas_diarias_origen`
exponen `origen_datos` (`REAL` o `SIMULADO`). En Power BI conviene filtrar por
ese campo para separar la operación real del histórico de demostración.

El puente de modelos de Colab se carga con `npm run exportar-ml` o con la celda 7
del notebook; las tablas `ml_*` y las vistas `vw_bi_ml_*` quedan disponibles para
Power BI. La carpeta `powerbi/` incluye guía de conexión, medidas DAX, tema visual,
CSV y `PASO_A_PASO.md` con la construcción del tablero y las capturas. No se
entrega `.pbix`; se construye en Power BI Desktop.

El tablero es un **entregable de visualización**, no una dependencia para que las
apps o la API funcionen. Para la sustentación final conviene mostrar el `.pbix`
(ver `S14_Agentes_IA_Crocanti.html`, “Entregable: tablero Power BI”) o, como
mínimo, capturas de las páginas; la guía indica cómo generarlas.

### 10.4 Histórico simulado de 3 años

El proyecto incluye un dataset sintético reproducible para que el tablero tenga
tendencias y comparación interanual de tres años (2024-01-01 a 2026-12-02), sin
esperar a que la operación real acumule historial.

| Elemento | Ruta |
| --- | --- |
| Excel ejecutivo | `powerbi/datos/Crocanti_Historico_3Anios.xlsx` |
| CSV para Power BI y carga | `powerbi/datos/historico/*.csv` |
| Metadata de la simulación | `powerbi/datos/historico/simulacion_metadata.json` |
| Generador | `crocanti-backend/ml/generar_historico_3anios.py` |
| Cargador idempotente | `crocanti-backend/scripts/cargar_datos_historicos.js` |
| Migración de trazabilidad | `crocanti-backend/sql/015_datos_simulados.sql` |

Comandos:

```powershell
cd crocanti-backend
npm.cmd run generar-historico                  # regenera Excel + CSV (semilla fija)
npm.cmd run cargar-historico                   # valida sin escribir en Neon
npm.cmd run cargar-historico -- --cargar       # carga 3 años en Neon
npm.cmd run verificar-historico                # conteos, vistas y error ETA
npm.cmd run cargar-historico -- --borrar 1     # borra la simulación id 1
```

Reglas de diseño:

- **Trazabilidad:** cada pedido simulado lleva `origen_datos = 'SIMULADO'` y
  `simulacion_id`. La migración `015` crea `simulaciones_datos`, índices y el
  `CHECK` de origen.
- **No accionable:** solo se generan estados cerrados (`ENTREGADO`,
  `ENTREGADO_PAGADO`, `CANCELADO`, `NO_ENTREGADO`). Nunca quedan pedidos en
  cocina, listos ni en camino.
- **Operación real protegida:** `GET /api/pedidos` devuelve solo pedidos
  `REAL` por defecto. Para incluir simulados: `?origen=SIMULADO` o
  `?origen=TODOS`. El CRM y las apps no necesitan cambios.
- **Idempotencia:** los UUID se derivan de la semilla y el cargador usa
  `ON CONFLICT`. Reejecutar no duplica pedidos, líneas, pagos ni eventos.
- **Estacionalidad:** Fiestas Patrias, Navidad, Semana Santa, Día de la Madre,
  Día del Padre y quincenas. Crecimiento anual e inflación simulada de precios
  (+6 % en 2025, +11 % en 2026) y delivery.
- **Advertencia:** los datos son sintéticos; no deben presentarse como ventas
  reales ni usarse para decisiones de crédito, caja o producción real.

Resultado de la última generación (semilla `20261203`): 37.422 pedidos,
98.139 líneas, 98.064 eventos, 37.422 pagos y S/ 1.280.984,93 en ventas
entregadas. El Excel tiene 10 hojas: `Resumen`, `Pedidos`, `Detalle_Pedidos`,
`Ventas_Diarias`, `Ventas_Mensuales`, `Resumen_Anual`, `Productos`, `Clientes`,
`Repartidores` y `Notas`.

Para la demo final la simulación está en la rama **`historico`**, separada de
la rama operativa que usa Render. `main` conserva 18 pedidos reales. Power BI y
Colab se conectan a `historico`; Render y las apps siguen en `main`. La carga
en la rama se hace con `--cargar --historico`.

---

## 11. CRM web

- URL local: `http://localhost:3000/crm/`
- URL producción: `https://crocanti-ml-eta-pbi-api-backend.onrender.com/crm/`
- Servido por el mismo backend; no requiere compilación ni CORS.
- JWT en `sessionStorage`; se borra al cerrar la pestaña.
- Roles: dueño, cajero y cocina. Clientes y repartidores usan sus apps.

| Módulo | Funciones |
| --- | --- |
| Resumen | Ventas, pedidos, ticket, pagos digitales, tiempo medio, merma, calificación, pronóstico |
| Pedidos | Cola completa, búsqueda, filtros, detalle y acciones de estado |
| Cocina | Kanban Recibido / En cocina / Listo con alerta de demora |
| Clientes | Clientes, contacto e historial |
| Productos | Catálogo, visibilidad y edición |
| Promociones | Descuentos activos |
| Repartidores | Turno, disponibilidad y carga |
| Caja | Cierre, conciliación y diferencias |
| Producción | Pronóstico ML-01 y registro real |
| Crédito | Solicitudes, cronograma y cuotas |
| Reseñas | Calificaciones y comentarios |

El CRM consume los mismos endpoints y respeta los mismos roles que las apps.

---

## 12. Operación y despliegue

### 12.1 Migraciones

Ejecutar en orden en el SQL Editor de Neon:

| Archivo | Contenido |
| --- | --- |
| `001_sync_neon.sql` | Tablas base, pedidos, detalle, tiendas y sync |
| `002_dedupe_productos.sql` | Deduplicación y nombre único normalizado |
| `003_repartidor_pagos_cocina.sql` | Repartidores, ubicaciones, pagos, eventos y entregas |
| `004_seguridad_usuarios.sql` | Roles, correo único y constraint |
| `005_caja_credito.sql` | Cierres de caja, solicitudes y `creado_en` |
| `006_produccion.sql` | Producción sugerida |
| `007_calificaciones.sql` | Calificaciones |
| `008_mapa_eta.sql` | Coordenadas de tiendas |
| `009_catalogo_inicial.sql` | Catálogo inicial idempotente |
| `010_eta_predicciones.sql` | Predicciones ETA |
| `011_powerbi_views.sql` | Vistas `vw_bi_*` |
| `012_credito_cuotas.sql` | Cronograma y pago de cuotas |
| `013_ml_produccion_powerbi.sql` | Pronóstico ML-01 y `vw_bi_produccion` |
| `014_ml_powerbi.sql` | Tablas `ml_modelos`, `ml_metricas`, `ml_importancias` y vistas `vw_bi_ml_*` |
| `015_datos_simulados.sql` | `origen_datos`, `simulacion_id`, `simulaciones_datos` y vistas con trazabilidad |

También se puede aplicar una migración con:

```powershell
npm.cmd run aplicar-sql -- sql/010_eta_predicciones.sql
```

### 12.2 Scripts

| Script | Función |
| --- | --- |
| `LEVANTAR_PROYECTO.cmd` | Backend + `adb reverse` + instala APK + abre apps |
| `INICIAR_LAPTOP.cmd` | Arranque diario sin reinstalar |
| `REPARAR_CONEXION.cmd` | Reconstruye `adb reverse` y comprueba el backend |
| `CONECTAR_CELULAR_USB.cmd` | Celular físico por USB |
| `CONECTAR_CELULAR_WIFI.cmd` | ADB inalámbrico |
| `crocanti-backend/SINCRONIZAR.cmd` | Prueba real de sincronización |
| `npm run exportar-ml` | Carga los modelos de Colab en `ml_*` |
| `npm run exportar-powerbi` | Regenera los CSV de Power BI, incluidos `ml_*.csv` |
| `npm run generar-historico` | Genera el Excel y los CSV de 3 años simulados |
| `npm run cargar-historico` | Valida y, con `--cargar`, inserta la simulación en Neon |
| `npm run verificar-historico` | Comprueba pedidos, vistas y error ETA de la simulación |

### 12.3 Compilar Android

```powershell
$env:JAVA_HOME = 'C:\Users\USER\.jdks\openjdk-21.0.2'

cd CLIENTE
.\gradlew.bat :app:assembleDebug

cd ..\ADMIN
.\gradlew.bat :app:assembleDebug

cd ..\REPARTIDOR
.\gradlew.bat :app:assembleDebug
```

Los APK quedan en `app/build/outputs/apk/debug/app-debug.apk`. Para apuntar al
backend local:

```powershell
.\gradlew.bat :app:assembleDebug -PbaseUrl=http://127.0.0.1:3000/
```

Sin `-PbaseUrl`, las apps usan el backend de Render.

### 12.4 Publicación

- **Backend:** Render con las variables de `.env` y `DATABASE_URL` de Neon.
- **Base de datos:** Neon; aplicar migraciones antes de desplegar.
- **Storage:** bucket `crocanti-entregas` con lectura pública y credenciales de escritura.
- **Android:** los APK de `APKS/` son debug. Para distribución se debe firmar release.
- **Mapas:** `MAPS_API_KEY` en `local.properties`, restringida a los dos package names
  y al SHA-1 de debug.

---

## 13. Pruebas y calidad

### 13.1 Backend

```powershell
cd crocanti-backend
npm.cmd test
```

Resultado actual: **94 pruebas en verde** con `node:test`.

Cubren pedidos, cocina, asignación de salidas, caja con conciliación, crédito,
tablero, producción ML-01, pagos QR, reparto, transiciones, seguridad, CRUD,
catálogo visible/oculto, ETA y CRM.

### 13.2 Android

```powershell
cd CLIENTE
.\gradlew.bat :app:testDebugUnitTest
cd ..\ADMIN
.\gradlew.bat :app:testDebugUnitTest
cd ..\REPARTIDOR
.\gradlew.bat :app:testDebugUnitTest
```

Resultado actual: **68 pruebas en verde**:

| App | Pruebas | Temas |
| --- | ---: | --- |
| CLIENTE | 31 | Estados, carrito, PBKDF2, QR, cancelación, zona, pago, mapeo |
| ADMIN | 25 | Cocina, tiempos, salidas, mappers, claves |
| REPARTIDOR | 12 | Reglas de reparto y registro |

### 13.3 Evidencia manual

El flujo online/offline, la sincronización, la idempotencia, el conflicto `409` y
el CRM están documentados con capturas y logs en [`EVIDENCIAS.md`](EVIDENCIAS.md).

---

## 14. Limitaciones y riesgos

1. Los APK de `APKS/` son **debug**; no están firmados para producción.
2. El modelo ETA se entrenó con datos sintéticos; las métricas son académicas.
3. Las notificaciones son locales; no hay Firebase Cloud Messaging.
4. No hay control optimista de versiones en productos: dos ediciones concurrentes
   pueden quedar en la última escritura.
5. El CRM no funciona offline.
6. Power BI no incluye `.pbix`; se entrega todo para construirlo.
7. El respaldo local de fotos en Render es temporal.
8. Las credenciales demo deben cambiarse antes de publicar.
9. El backend no aplica migraciones automáticamente.
10. La clave de Google Maps debe restringirse antes de distribuir.
11. Los 3 años de histórico son sintéticos y llevan `origen_datos = 'SIMULADO'`.
    No deben usarse como evidencia de ventas reales; para verlos en la API hay
    que pedir `?origen=SIMULADO` o `?origen=TODOS`. Se pueden borrar con
    `npm run cargar-historico -- --borrar <id>`.

---

## 15. Anexos

### 15.1 Credenciales de demostración

| Perfil | Correo | Contraseña |
| --- | --- | --- |
| Dueño | `admin@crocanti.com` | `admin123` |
| Cajero | `cajero@crocanti.com` | `cajero123` |
| Cocina | `cocina@crocanti.com` | `cocina123` |
| Cliente | `ronald@crocanti.com` | `123456` |
| Repartidor | `repartidor@crocanti.pe` | `repartidor123` |

Códigos de invitación por defecto: `CROCANTI-ADMIN` y `CROCANTI-REPARTIDOR`.
Cambiarlos en `.env` antes de publicar.

### 15.2 Estado de la base al 04/12/2026

La simulación `historico_3anios_2024_2026` está cargada en la rama
**`historico`**, separada de la rama operativa que usa Render. La rama
operativa conserva solo pedidos reales; los 3 años también están en
`powerbi/datos/Crocanti_Historico_3Anios.xlsx` y `powerbi/datos/historico/`.

**Rama operativa (main, `neondb`, la de Render):**

| Tabla | Filas |
| --- | ---: |
| `usuarios` | 559 (incluye 552 usuarios simulados) |
| `productos` | 35 |
| `pedidos` | 18 (todos `REAL`) |
| `detalle_pedido` | 47 |
| `pagos` | 13 |
| `eventos_pedido` | 91 |
| `repartidores` | 13 |
| `eta_predicciones` | 12 |
| `simulaciones_datos` | 0 |
| `sync_operaciones` | 4 |
| `ml_modelos` | 6 |
| `ml_metricas` | 46 |
| `ml_importancias` | 55 |

**Rama histórica (`historico`, `neondb`):**

| Tabla | Filas |
| --- | ---: |
| `pedidos` | 37.440 (37.422 `SIMULADO` + 18 `REAL`) |
| `detalle_pedido` | 98.186 |
| `pagos` | 37.435 |
| `eventos_pedido` | 98.155 |
| `eta_predicciones` | 37.434 |
| `simulaciones_datos` | 1 (id 3) |
| `productos` | 35 |

La operación real conserva **18 pedidos** y **746,50** en total. Los usuarios
simulados se conservan para no romper relaciones; no tienen pedidos activos.
Para verificar la rama:

```powershell
npm.cmd run verificar-historico -- --historico
```

### 15.3 Glosario

| Término | Significado |
| --- | --- |
| `uuidOperation` | Identificador único de una operación para idempotencia |
| Room | Base de datos local de Android |
| WorkManager | Programador de tareas en segundo plano |
| JWT | Token firmado de sesión |
| ETA | Tiempo estimado de llegada |
| ML-01 | Modelo de producción sugerida por franja |
| Salida | Conjunto de hasta 3 pedidos asignados a un repartidor |
| Merma | Producción preparada que no se vendió |
| Conciliación | Comparación entre ventas, pagos y abonos del banco |
| `ml_*` | Tablas que exponen modelos, métricas e importancias de Colab |
| AUC | Área bajo la curva ROC; mide la capacidad de un clasificador |
