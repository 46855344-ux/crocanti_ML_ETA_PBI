# Crocanti Chicken · Sistema de pedidos, delivery y caja

Proyecto final compuesto por **tres aplicaciones Android**, un **CRM web** y un **backend REST** conectado a **Neon PostgreSQL**:

| Componente | Descripción | Stack |
| --- | --- | --- |
| `CLIENTE/` | Catálogo, carrito, pedidos, pago QR, seguimiento, mapas, ETA, calificaciones y escaneo de QR | Kotlin · Jetpack Compose · MVVM · Room · Coroutines/Flow · WorkManager |
| `ADMIN/` | Cocina, pedidos, repartidores, caja, crédito, producción y analítica | Kotlin · Jetpack Compose · MVVM · Room · DataStore |
| `REPARTIDOR/` | Pedidos asignados, turno, mapas, ETA, ubicación, evidencia con cámara y cobro QR | Kotlin · Jetpack Compose · MVVM · Room |
| `crocanti-backend/` | API REST, autenticación JWT, reglas de negocio y SQL | Node.js · Express · PostgreSQL (Neon) · bcrypt · JWT |
| `crocanti-backend/crm/` | CRM web de operaciones: pedidos, cocina, clientes, caja, producción, crédito y reseñas | HTML · CSS · JavaScript · API REST |
| `APKS/` | APK debug listos para instalar | Android |

Todo el texto visible de las apps está en español y cada icono va acompañado de su etiqueta.

> 📘 **Historial completo de cambios:** [`README_CAMBIOS.md`](README_CAMBIOS.md)
>
> 🧩 **Documento técnico (arquitectura, tablas, endpoints, permisos y sincronización):** [`DOCUMENTO_TECNICO.md`](DOCUMENTO_TECNICO.md)
>
> 🧪 **Evidencias de pedido online/offline, sincronización y CRM:** [`EVIDENCIAS.md`](EVIDENCIAS.md)
>
> 🤖 **Guía para agentes de IA y colaboradores:** [`AGENTS.md`](AGENTS.md)
>
> 🎤 **Presentación S14 · Agentes de IA:** [`S14_Agentes_IA_Crocanti.html`](S14_Agentes_IA_Crocanti.html) — adaptable a la exposición del proyecto final.

---

## 1. Arquitectura

```
┌─────────────────┐   ┌─────────────────┐   ┌──────────────────┐
│  App CLIENTE    │   │   App ADMIN     │   │ App REPARTIDOR   │
│  Room + MVVM    │   │  Room + MVVM    │   │  Room + MVVM     │
└────────┬────────┘   └────────┬────────┘   └────────┬─────────┘
         │  HTTP + JWT         │  HTTP + JWT         │  HTTP + JWT
         └──────────────┬──────┴──────────────────────┘
                        ▼
             ┌─────────────────────┐
             │  API REST Express   │
             │  seguridad.js       │
             │  bcrypt + JWT       │
             └──────────┬──────────┘
                        ▼
             ┌─────────────────────┐
             │   Neon PostgreSQL   │
             │  usuarios, pedidos, │
             │  pagos, entregas…   │
             └─────────────────────┘
```

Patrón **MVVM + Offline-First**:

- `ui/screens` → pantallas Compose.
- `viewmodel` → estado de UI con `StateFlow`/`mutableStateOf`.
- `data/repository` → reglas de negocio y sincronización.
- `data/local` → Room (caché y cola de operaciones pendientes).
- `data/remote` → Retrofit + OkHttp con interceptor JWT.
- `util` → reglas puras y testeables (estados, cálculos, clasificación de errores).
- `worker` → `SyncWorker` de WorkManager (CLIENTE).

Las operaciones que fallan por falta de red se guardan en Room y se reintentan cuando el servidor vuelve a estar disponible. El backend **no crea tablas automáticamente**: el esquema se aplica con los scripts SQL.

### Últimos cambios relevantes

- **CRM web:** nuevo módulo servido por el backend en `/crm/` con dashboard, pedidos, cocina, clientes, productos, promociones, repartidores, caja, producción, crédito y reseñas. Usa el mismo JWT y la misma API que las apps, sin CORS.
- **API:** endpoints CRUD de productos y promociones, catálogo administrativo con productos ocultos y validación de precio/descuento en servidor.
- **ML/ETA:** modelo RandomForest entrenado (MAE 3.38 min vs 8.51 min), ETA con rango e intervalo de confianza.
- **Power BI:** vistas `vw_bi_*`, puente `ml_*` para los modelos de Colab, exportación CSV, medidas DAX y páginas interactivas para ETA, producción ML-01 y modelos ML.
- **CLIENTE:** pantalla de sincronización con pendientes, errores y última fecha; login contra la API y contraseñas locales con PBKDF2.
- **CLIENTE:** checkout con dirección guardada o marcada en el mapa; valida la zona de reparto de 5 km y solo permite recojo si la dirección está fuera.
- **CLIENTE:** escaneo del QR de cobro con cámara o desde una imagen de la galería.
- **CLIENTE:** el pago solo figura como **Pagado** cuando la API confirma el abono en el núcleo del Banco Andino.
- **CLIENTE:** seguimiento con marcador azul del repartidor en el mapa y ETA recalculado desde su ubicación real.
- **ADMIN:** tablero de cocina para el rol cocinero, con columnas por estado, avance con un toque y alerta roja después de 20 minutos.
- **ADMIN:** producción sugerida ML-01 para las próximas 3 franjas, con valor esperado, rango mínimo/máximo y registro de preparado y merma.
- **ADMIN:** cierre de caja con desglose QR/recojo, contraentrega con QR y efectivo, conciliación automática con abonos confirmados y bloqueo si hay diferencias sin justificar.
- **ADMIN:** asignación de salidas de delivery de hasta 3 pedidos cercanos, mostrando la carga de cada repartidor disponible.
- **ADMIN (dueño):** crédito con simulación de cuota, resumen mensual agregado, cronograma y pago de cuotas confirmado por el banco.
- **ADMIN (dueño):** tablero del día con ventas, ticket, pedidos, tiempo medio, merma, franjas horarias, productos y comparación con la semana anterior.
- **ADMIN:** WorkManager periódico, última sincronización visible, filtros de visibilidad del catálogo y formularios con validación/estado de guardado.
- **UX/UI:** estados vacíos, ayudas de formulario, banners de conectividad, indicadores de sincronización y mensajes de error consistentes.
- **CLIENTE:** escaneo de QR de cobro con cámara, validación del payload y tarjeta “Pago con QR” en el seguimiento.
- **REPARTIDOR:** Genera el QR de cobro como un QR real con ZXing, legible por la cámara y la galería de la app CLIENTE.
- **REPARTIDOR:** foto de evidencia tomada con la cámara (además de la galería), con `FileProvider` y solicitud de permiso en tiempo de ejecución.
- **Mapas:** `RutaMapa` con marcadores de tienda, entrega y repartidor en camino, ruta, ubicación actual, zoom y brújula.
- **ETA:** tiempo y distancia estimados en CLIENTE y REPARTIDOR.
- **Roles:** `dueno`, `cajero`, `cocina`, `cliente` y `repartidor` con permisos diferenciados.

El detalle cronológico está en [`README_CAMBIOS.md`](README_CAMBIOS.md).

---

## 2. Requisitos

- **JDK 17** (Android Gradle Plugin).
- **Android Studio** reciente (o Gradle Wrapper incluido).
- **Node.js 18+**.
- Cuenta y base de datos en **Neon**.
- Emulador Android o celular conectado por **USB con ADB** (para `adb reverse`).

---

## 3. Backend

### 3.1 Instalación

```bash
cd crocanti-backend
npm install
cp .env.example .env        # Windows: Copy-Item .env.example .env
# Edita .env con tus valores reales
npm start
```

Variables de entorno (`.env`):

```dotenv
DATABASE_URL=postgresql://usuario:clave@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
PORT=3000
JWT_SECRET=una-cadena-larga-y-aleatoria
JWT_EXPIRA=30d
ADMIN_INVITE_CODE=CROCANTI-ADMIN
REPARTIDOR_INVITE_CODE=CROCANTI-REPARTIDOR
COMITE_CREDITO_TOKEN=CROCANTI-COMITE

# Object Storage para las fotos de entrega (opcional; si falta, se usa uploads/)
AWS_ENDPOINT_URL_S3=https://ep-xxxx.storage.c-7.us-east-2.aws.neon.tech
AWS_REGION=us-east-2
AWS_ACCESS_KEY_ID=tu_access_key
AWS_SECRET_ACCESS_KEY=tu_secret_key
S3_BUCKET=crocanti-entregas
```

> Si `JWT_SECRET` no está definido, el servidor arranca con una clave de desarrollo y muestra una advertencia. **En producción siempre define una clave propia.**

### 3.2 Migraciones en Neon

Ejecuta los scripts en el **SQL Editor de Neon**, en este orden y una sola vez:

1. `sql/001_sync_neon.sql` → tablas base y catálogo.
2. `sql/002_dedupe_productos.sql` → deduplicación del catálogo.
3. `sql/003_repartidor_pagos_cocina.sql` → repartidor, entregas, pagos QR, caja y eventos.
4. `sql/004_seguridad_usuarios.sql` → normalización de roles, índice único de correo y constraint de roles.
5. `sql/005_caja_credito.sql` → cierres de caja, abonos y crédito.
6. `sql/006_produccion.sql` → producción sugerida y registros de preparación.
7. `sql/007_calificaciones.sql` → calificaciones de pedidos.
8. `sql/008_mapa_eta.sql` → coordenadas, ETA y datos de mapa.
9. `sql/009_catalogo_inicial.sql` → catálogo inicial de 30 productos.
10. `sql/010_eta_predicciones.sql` → predicciones de ETA por pedido.
11. `sql/011_powerbi_views.sql` → vistas `vw_bi_*` para Power BI.
12. `sql/012_credito_cuotas.sql` → simulación, cronograma y pago de cuotas del crédito.
13. `sql/013_ml_produccion_powerbi.sql` → pronóstico ML-01 y vista `vw_bi_produccion`.
14. `sql/014_ml_powerbi.sql` → tablas `ml_*` y vistas `vw_bi_ml_*` para los modelos de Colab.
15. `sql/015_datos_simulados.sql` → `origen_datos`, `simulaciones_datos` y vistas con trazabilidad.

También puedes aplicar todo con:

```bash
cd crocanti-backend
npm run seed-catalogo
npm run aplicar-sql -- sql/010_eta_predicciones.sql
npm run aplicar-sql -- sql/011_powerbi_views.sql
npm run aplicar-sql -- sql/012_credito_cuotas.sql
npm run aplicar-sql -- sql/013_ml_produccion_powerbi.sql
npm run aplicar-sql -- sql/014_ml_powerbi.sql
npm run aplicar-sql -- sql/015_datos_simulados.sql
```

El catálogo es idempotente y solo inserta los productos que aún no existen por nombre normalizado.

### 3.3 Contraseñas

Las contraseñas se almacenan con **bcrypt**. Hay dos mecanismos de migración:

- **Automática:** al iniciar sesión, si la clave está en texto plano se compara y se reemplaza por su hash.
- **Masiva:** `npm run hashear-claves` recorre todos los usuarios pendientes.

### 3.4 Roles y registro

| Rol | Acceso |
| --- | --- |
| `dueno` / `administrador` | Acceso completo: productos, promociones, pedidos, repartidores, caja, crédito, producción, analítica y sincronización |
| `cajero` | Pedidos, comandas, asignación de repartidores, caja y confirmación de pagos |
| `cocina` | Comandas y producción sugerida |
| `cliente` | Catálogo, crear pedidos, ver sus pedidos, pagos QR propios, calificaciones y escaneo del QR de cobro |
| `repartidor` | Pedidos asignados, turno, ubicación, entregas, evidencia fotográfica y cobros QR |

El registro público **solo crea clientes**. Para crear cuentas de staff se exige un código de invitación:

- Administrador: valor de `ADMIN_INVITE_CODE`.
- Repartidor: valor de `REPARTIDOR_INVITE_CODE`.

La app **REPARTIDOR** incluye su propia pantalla de registro (`RegistroScreen`). El formulario pide nombre, correo, teléfono, contraseña, confirmación y código de invitación; la validación vive en `util/RegistroRepartidor.kt` y se prueba con JUnit. Al registrarse, el backend:

1. Crea la fila en `usuarios` con rol `repartidor` (clave bcrypt).
2. Crea su fila operativa en `repartidores` con `turno_activo = false` y `disponible = true`, dentro de la misma transacción.
3. Devuelve un JWT, por lo que el repartidor entra directo a su panel sin volver a iniciar sesión.

### 3.5 Endpoints principales

| Método | Ruta | Roles |
| --- | --- | --- |
| GET | `/api/health` | público |
| POST | `/api/auth/login` | público |
| POST | `/api/auth/register` | público (staff requiere código) |
| GET | `/api/productos` | público |
| GET | `/api/productos/:id` | público (los ocultos solo para staff) |
| POST | `/api/productos` | dueño |
| PUT | `/api/productos/:id` | dueño |
| DELETE | `/api/productos/:id` | dueño |
| GET | `/api/promociones` | público |
| GET | `/api/promociones/:id` | público |
| POST | `/api/promociones` | dueño |
| PUT | `/api/promociones/:id` | dueño |
| DELETE | `/api/promociones/:id` | dueño |
| GET | `/api/tiendas` | público |
| POST | `/api/sync` | dueño |
| POST | `/api/pedidos` | cliente, cajero, dueño |
| GET | `/api/pedidos` | cliente, admin, repartidor |
| GET | `/api/pedidos/:id` | cliente, admin, repartidor |
| GET | `/api/pedidos/:id/eventos` | cliente, admin, repartidor |
| PUT | `/api/pedidos/:id/estado` | cajero, dueño, repartidor |
| POST | `/api/pedidos/:id/cancelar` | cliente (solo su propio pedido y hasta `EN_COCINA`) |
| GET | `/api/cocina/comandas` | cocina, cajero, dueño |
| GET | `/api/repartidores` | cajero, dueño |
| PUT | `/api/pedidos/:id/asignar` | cajero, dueño |
| GET | `/api/repartidor/pedidos` | repartidor |
| GET | `/api/repartidor/perfil` | repartidor |
| PUT | `/api/repartidor/turno` | repartidor |
| POST | `/api/repartidor/ubicacion` | repartidor |
| POST | `/api/entregas` | repartidor |
| POST | `/api/pagos/qr` | cajero, dueño, repartidor |
| GET | `/api/pagos/:pedidoId` | cliente, admin, repartidor |
| POST | `/api/pagos/:pagoId/confirmar` | cajero, dueño, repartidor |
| GET | `/api/caja/cierre` | cajero, dueño |
| GET | `/api/caja/cierres` | cajero, dueño |
| POST | `/api/caja/cerrar` | cajero, dueño |
| GET | `/api/credito/resumen` | dueño |
| GET | `/api/credito/solicitudes` | dueño |
| POST | `/api/credito/cuota` | dueño |
| POST | `/api/credito/solicitudes` | dueño |
| POST | `/api/credito/solicitudes/:id/decision` | web del comité (token) |
| POST | `/api/credito/cuotas/:id/pagar` | dueño |
| GET | `/api/analitica/ventas` | dueño |
| GET | `/api/analitica/tablero` | dueño |
| GET | `/api/produccion/sugerida` | cocina, dueño |
| POST | `/api/produccion/preparado` | cocina, dueño |
| GET | `/api/ml/combos` | público |
| GET | `/api/ml/eta/modelo` | público |
| GET | `/api/pedidos/:id/calificacion` | cliente, admin, repartidor |
| POST | `/api/pedidos/:id/calificar` | cliente |
| GET | `/api/calificaciones/resumen` | dueño |
| GET | `/api/pedidos/:id/eta` | cliente, admin, repartidor |

El catálogo público solo devuelve productos disponibles. La app ADMIN consulta
`GET /api/productos?incluirNoDisponibles=true` con su JWT para gestionar también
los productos ocultos, y usa los endpoints CRUD cuando necesita operar en línea;
la cola offline sigue usando `POST /api/sync`.

Las rutas protegidas esperan la cabecera:

```
Authorization: Bearer <token>
```

Flujo de estados:

```
PENDIENTE / RECIBIDO → EN_COCINA → LISTO → EN_CAMINO → ENTREGADO → ENTREGADO_PAGADO
```

Los pedidos cancelados o no entregados salen del flujo operativo.

### 3.6 Pruebas del backend

```bash
cd crocanti-backend
npm test
```

Cubren pedidos, cocina, asignación de salidas, cierre de caja con conciliación bancaria, crédito, tablero, producción ML-01 y pagos QR, reparto, transiciones de estado, tiempos de cocina, seguridad (login con JWT, clave incorrecta, 401/403, códigos de invitación y creación de la fila en `repartidores`), CRUD de productos/promociones, catálogo visible/oculto, el modelo predictivo de ETA, el CRM web y la integridad del histórico simulado de 3 años. Resultado actual: **94 pruebas en verde**.

### 3.7 Probar la sincronización contra Neon

Con el backend corriendo, ejecuta:

```bash
cd crocanti-backend
npm run probar-sync -- admin@crocanti.com TU_CLAVE
```

En Windows también puedes ejecutar `crocanti-backend\SINCRONIZAR.cmd`: comprueba el backend, lo inicia si hace falta, pide la clave del administrador y lanza la prueba. La guía completa está en `SINCRONIZACION_MANUAL.md`.

El script hace un ciclo real **INSERT → UPDATE → DELETE** contra Neon y muestra en consola:

- El producto creado en la tabla `productos`.
- Que reenviar la misma operación no duplica filas (idempotencia).
- El precio actualizado tras el `UPDATE`.
- La fila eliminada tras el `DELETE`.
- La bitácora de `sync_operaciones` con los ids remotos y locales.

Para verlo directamente en Neon, ejecuta en el SQL Editor:

```sql
SELECT id, nombre, precio, categoria, uuid_operation
FROM productos
ORDER BY id DESC
LIMIT 10;

SELECT uuid_operation, entidad, tipo_operacion, id_remoto, id_local, procesado_en
FROM sync_operaciones
ORDER BY procesado_en DESC
LIMIT 10;
```

### 3.8 Modelo predictivo de ETA

El endpoint `GET /api/pedidos/:id/eta` usa un **RandomForestRegressor** entrenado
con variables operativas: distancia, carga de cocina, repartidores disponibles,
hora, día, fin de semana, cantidad de ítems, total y tipo de entrega.

| Métrica | Modelo ML | Heurístico anterior |
|---|---:|---:|
| MAE | **3.38 min** | 8.51 min |
| RMSE | **4.27 min** | 10.45 min |
| R² | **0.940** | — |
| Mejora MAE | **60.3 %** | — |

La respuesta incluye `etaMinutos`, `etaMinimo`, `etaMaximo` y `modelo`. Las apps
CLIENTE y REPARTIDOR muestran el rango estimado. La predicción se guarda en
`eta_predicciones` para comparar ETA vs. tiempo real en Power BI.

Archivos:

- `ml/entrenar_eta.py` → entrenamiento y exportación.
- `ml/modelo_eta.json` → bosque exportado para Node.js.
- `ml/metricas_eta.json` → métricas e importancia de variables.
- `ml/eta_model.js` → inferencia sin Python en producción.
- `ml/exportar_datos_reales.js` → exporta pedidos reales para reentrenar.

Comandos:

```bash
cd crocanti-backend
npm run entrenar-eta
npm run exportar-datos-eta
python ml/entrenar_eta.py --datos real
```

> El modelo actual se entrenó con 3,200 registros sintéticos porque Neon aún no
> tiene suficientes pedidos entregados. Es una simulación académica; el pipeline
> queda listo para reentrenar con datos reales. Ver `ml/README.md`.

#### Entrenamiento reproducible desde el Excel

`python ml/entrenar_modelos_excel.py` (o `npm run entrenar-modelos-excel`)
entrena **ETA, demanda, ventas, churn y crédito** desde
`powerbi/datos/Crocanti_Datos_Simulacion_ML.xlsx` y deja modelos y métricas en
`ml/modelos_excel/`, con semilla fija, hash del Excel y versiones de librerías.
Resultados: ETA MAE **4.70 min** (R² 0.430), demanda MAE **2.71 u.** (R² 0.375),
ventas MAE **S/ 149.17** (R² 0.613), churn AUC **0.859**, aprobación de crédito
AUC **0.954** y mora AUC **0.637**. El modelo `eta_rf_v1` sigue activo en el
backend hasta conectar estos artefactos.

### 3.9 Power BI

Se agregaron las vistas `vw_bi_pedidos`, `vw_bi_detalle`, `vw_bi_productos`,
`vw_bi_repartidores`, `vw_bi_ventas_diarias`, `vw_bi_eta`, `vw_bi_produccion` y
las vistas `vw_bi_ml_*` para los modelos de Colab.

La carpeta `powerbi/` contiene:

- `README.md` → conexión a Neon, relaciones, páginas interactivas de ETA, ML-01 y modelos ML, y usuario de solo lectura.
- `PASO_A_PASO.md` → cómo construir el `.pbix` y qué capturas dejar.
- `medidas_dax.txt` → medidas listas para copiar, incluidas producción, merma y modelos ML.
- `tema_crocanti.json` → tema visual para importar en Power BI Desktop.
- `capturas/` → capturas de las páginas del tablero.
- `datos/*.csv` → exportación para importar sin conectar la base, incluidos `ml_*.csv`.

```bash
cd crocanti-backend
npm run exportar-ml          # modelos de Colab -> ml_* en Neon
npm run exportar-powerbi     # vistas + ml_* -> CSV
```

#### Histórico simulado de 3 años

Para que el tablero tenga tendencias sin esperar años de operación real, el
proyecto genera un dataset sintético reproducible:

- `powerbi/datos/Crocanti_Historico_3Anios.xlsx` — 10 hojas con pedidos,
  detalle, ventas diarias/mensuales, productos, clientes y notas.
- `powerbi/datos/historico/*.csv` — mismos datos para Power BI o carga.
- 37.422 pedidos, 98.139 líneas y S/ 1.280.984,93 en ventas entregadas
  (2024-01-01 a 2026-12-02).

> Para la demo final la simulación está en la rama **`historico`**, separada de
> la rama operativa que usa Render. `main` conserva 18 pedidos reales. Para
> cargarla en la rama: `npm run cargar-historico -- --cargar --historico`.

```bash
cd crocanti-backend
npm run generar-historico                  # regenera Excel + CSV (semilla fija)
npm run cargar-historico                   # valida sin escribir en Neon
npm run cargar-historico -- --cargar       # carga en Neon como SIMULADO
npm run verificar-historico                # conteos, vistas y error ETA
npm run cargar-historico -- --borrar 1     # elimina la simulación id 1
```

Cada pedido queda con `origen_datos = 'SIMULADO'` y `simulacion_id`. La API
`GET /api/pedidos` devuelve solo datos `REAL` por defecto; para ver el histórico
usa `?origen=SIMULADO` o `?origen=TODOS`. Los estados generados son cerrados,
así que nada aparece como pendiente en cocina o reparto.

> Los datos son 100 % sintéticos. No los presentes como ventas reales ni los
> uses para decisiones de caja, crédito o producción.

El puente de modelos está explicado en
[`powerbi/README.md`](powerbi/README.md#puente-de-modelos-de-colab-a-neon) y en
[`colab/README.md`](colab/README.md#exportar-los-modelos-a-neon-power-bi).

> El `.pbix` se genera desde Power BI Desktop y no se puede crear desde código.
> [`powerbi/PASO_A_PASO.md`](powerbi/PASO_A_PASO.md) deja el paso a paso y la
> lista de capturas; si el curso exige tablero, hay que abrir Desktop una vez y
> guardar `powerbi/crocanti_operaciones.pbix` + `powerbi/capturas/*.png`.

### 3.10 Fotos de entrega en Neon Object Storage

Las fotos de evidencia se suben a **Neon Object Storage** cuando están
configuradas estas variables:

```dotenv
AWS_ENDPOINT_URL_S3=https://ep-xxxx.storage.c-7.us-east-2.aws.neon.tech
AWS_REGION=us-east-2
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
S3_BUCKET=crocanti-entregas
```

Pasos:

1. En Neon Console, abre tu proyecto y rama, entra a **Object storage** y crea
   un bucket llamado `crocanti-entregas` con acceso **public_read**.
2. Genera una credencial de storage con permisos `storage:read` y
   `storage:write` (Neon CLI o Console).
3. Copia `AWS_*` y `S3_BUCKET` al `.env` local y a las variables de Render.
4. Reinicia o redeploya el backend.

`POST /api/entregas` intenta primero la subida a Object Storage. Si el bucket
o la credencial fallan, guarda la foto en `uploads/` para no perder la entrega
y deja el aviso en los logs. En Render ese respaldo local es temporal.

Para comprobar la conexión:

```bash
cd crocanti-backend
npm run probar-s3
```

El script lista los buckets, sube un archivo de prueba, muestra su URL pública
y lo elimina. Si aparece `InvalidAccessKeyId`, genera una credencial nueva.

### 3.11 CRM web

El backend sirve un CRM web en **`/crm/`** con la misma API y el mismo JWT que
usan las tres apps. No requiere compilación ni un servidor aparte.

- **Local:** `http://localhost:3000/crm/`
- **Producción:** `https://crocanti-ml-eta-pbi-api-backend.onrender.com/crm/`
- **Roles:** `dueño`, `cajero` y `cocina`. Los clientes y repartidores usan sus apps.
- **Módulos:** resumen operativo, pedidos con detalle y acciones, cocina (kanban),
  clientes, productos, promociones, repartidores, caja, producción ML-01,
  crédito y reseñas.
- **Sesión:** el JWT se guarda en `sessionStorage`; se borra al cerrar la pestaña.
- **Sin CORS:** el CRM se sirve desde el mismo origen que la API.
- **Pruebas:** `crocanti-backend/test/crm.test.js` verifica que `/crm/` y sus
  assets se sirvan correctamente y que `/` redirija al CRM.

El dueño puede crear/editar/eliminar productos y promociones; el cajero puede
asignar repartidores y cerrar caja; el cocinero avanza comandas y registra
producción. El backend valida cada permiso y transición, igual que en las apps.

---

## 4. Aplicaciones Android

### 4.1 Configurar la URL del backend

Las tres apps leen `BASE_URL` desde su `app/build.gradle.kts`. El valor por
defecto es el backend desplegado en Render:

```kotlin
val baseUrl = (project.findProperty("baseUrl") as String?)
    ?: "https://crocanti-ml-eta-pbi-api-backend.onrender.com/"
```

Para trabajar contra el backend local se compila con la propiedad `baseUrl`:

```powershell
cd CLIENTE
.\gradlew.bat :app:assembleDebug -PbaseUrl=http://127.0.0.1:3000/
```

Y antes de abrir las apps, con el emulador encendido o el celular conectado por USB:

```bat
adb reverse tcp:3000 tcp:3000
```

Ese comando hace que `127.0.0.1:3000` dentro del dispositivo llegue al backend de la PC.

> **Android 17 (targetSdk 37):** las apps no pueden conectarse a una IP de red local
> (`10.0.2.2`, `192.168.x.x`) sin el permiso `ACCESS_LOCAL_NETWORK`. Por eso se usa
> loopback + `adb reverse`. Para probar por Wi-Fi en un celular físico habría que
> declarar y solicitar ese permiso, y la red debe permitir la comunicación entre
> dispositivos (las redes universitarias suelen bloquearla).

### 4.1.1 Google Maps (mapa y ETA)

El mapa dentro de las apps es opcional. La clave se toma de `local.properties`
y `app/build.gradle.kts` la inyecta en el manifiesto mediante un placeholder:

```properties
MAPS_API_KEY=TU_CLAVE_AQUI
```

Debe estar definida en `CLIENTE/local.properties` y `REPARTIDOR/local.properties`.
Luego vuelve a compilar las apps. Sin clave se muestra un aviso en lugar del mapa,
pero el resto de la app funciona normalmente.

> Los APK actuales de `APKS/` ya llevan una clave incrustada. Si recompilas sin
> volver a definir `MAPS_API_KEY`, los mapas dejarán de mostrarse en las nuevas
> compilaciones.

La clave debe tener habilitado **Maps SDK for Android**, la facturación activa y las
restricciones de los package names:

- `com.example.crocanti_chiken_s5.cliente`
- `com.example.crocanti_chiken_s5.repartidor`

Además, se debe registrar la huella **SHA-1 de debug**.

### 4.2 Compilar e instalar

En Windows, desde la raíz del proyecto puedes ejecutar `LEVANTAR_PROYECTO.cmd`: comprueba/levanta el backend, crea el puente `adb reverse`, instala los 3 APK en el dispositivo conectado y abre las apps.

Para el día a día usa `INICIAR_LAPTOP.cmd`: levanta el backend si hace falta, crea el puente `adb reverse` y abre las tres apps sin reinstalarlas.

Si las apps ya están instaladas pero dejaron de sincronizar (por ejemplo, después de reiniciar el emulador), ejecuta `REPARAR_CONEXION.cmd`: vuelve a crear el puente `adb reverse` y comprueba el backend.

Para **celular físico** usa `CONECTAR_CELULAR_USB.cmd` (USB) o `CONECTAR_CELULAR_WIFI.cmd` (ADB inalámbrico). La guía completa de modos de conexión, pruebas con varios celulares y solución de problemas está en [`CONEXIONES_PRUEBA.md`](CONEXIONES_PRUEBA.md).

Compilación manual:

```powershell
$env:JAVA_HOME='C:\Users\USER\.jdks\jbr-17.0.14'

cd CLIENTE
.\gradlew.bat :app:assembleDebug

cd ..\ADMIN
.\gradlew.bat :app:assembleDebug

cd ..\REPARTIDOR
.\gradlew.bat :app:assembleDebug
```

Los APK quedan en `app/build/outputs/apk/debug/app-debug.apk` y también se copian a `APKS/`.

### 4.3 Sesión y token

- El login devuelve un **JWT** que se guarda en memoria (`TokenStore`) y se persiste en `SessionManager` (SharedPreferences en CLIENTE y REPARTIDOR; DataStore en ADMIN).
- Un interceptor de OkHttp añade `Authorization: Bearer <token>` a todas las peticiones.
- El login del CLIENTE y del ADMIN consulta primero la API. Si no hay red, solo permite el acceso offline a un usuario que ya se autenticó antes en el dispositivo.
- Las contraseñas locales se guardan con **PBKDF2 + sal** en `Usuario.clave`; nunca en texto plano. Las instalaciones antiguas con texto plano se migran en el siguiente login.
- `AuthRepository.asegurarToken()` restaura el JWT persistido. Si el token expiró, se debe volver a iniciar sesión; no se reenvía la contraseña guardada.
- ADMIN y REPARTIDOR solo sincronizan cuando existe token.

### 4.4 Iconos de las apps

Cada app tiene un icono adaptativo propio, su versión monocroma para iconos temáticos (Android 13+) y PNG de respaldo para Android 7–7.1:

| App | Color | Símbolo |
| --- | --- | --- |
| CLIENTE | Coral | Bolsa de compra con destello |
| ADMIN | Azul índigo | Gorro de chef con check |
| REPARTIDOR | Verde | Paquete con líneas de velocidad |

- `mipmap-anydpi-v26/ic_launcher.xml` y `ic_launcher_round.xml` → icono adaptativo.
- `drawable/ic_launcher_background.xml`, `ic_launcher_foreground.xml` y `ic_launcher_monochrome.xml`.
- `mipmap-*/ic_launcher.png` y `ic_launcher_round.png` → respaldo para API 24–25.
- `APKS/iconos/` → PNG de 512×512 para la ficha de Play Store y `vista_previa.png`.

---

## 5. Pruebas unitarias Android

Se ejecutan con JUnit 4 sin modificar los archivos Gradle:

```powershell
cd CLIENTE
.\gradlew.bat :app:testDebugUnitTest

cd ..\ADMIN
.\gradlew.bat :app:testDebugUnitTest

cd ..\REPARTIDOR
.\gradlew.bat :app:testDebugUnitTest
```

| App | Clase de prueba | Qué valida |
| --- | --- | --- |
| CLIENTE | `util/EstadoPedidoTest` | Traducción de estados, línea de tiempo y estados finales |
| CLIENTE | `util/CalculadoraPedidoTest` | Delivery, costo de envío, total y redondeo |
| CLIENTE | `util/ClaveUtilTest` | Hash PBKDF2, sal distinta y compatibilidad con texto plano legado |
| CLIENTE | `util/QrPagoTest` | Payload `BANCO-ANDINO\|referencia\|monto\|orden` y rechazo de QR ajenos |
| CLIENTE | `util/CancelarPedidoTest` | Cancelación permitida hasta `EN_COCINA` y bloqueada desde `LISTO` |
| CLIENTE | `util/ZonaDeliveryTest` | Distancia Haversine y límite de 5 km para delivery |
| CLIENTE | `util/PagoPedidoTest` | Un pago solo es válido con confirmación del núcleo del banco |
| CLIENTE | `data/mapper/ProductoMapperTest` | Reconciliación del catálogo sin borrar la marca de promoción ni reescribir filas sin cambios |
| ADMIN | `util/EstadoPedidoTest` | Filtros de cocina/delivery/listos, siguiente estado y acciones |
| ADMIN | `util/TiempoCocinaTest` | Minutos en cocina, alerta de más de 20 minutos y formato de espera |
| ADMIN | `util/AgrupacionSalidasTest` | Distancia de pedidos cercanos y capacidad máxima de 3 por salida |
| ADMIN | `MapperTest` | Mapeo de productos y promociones con sus ids remotos |
| ADMIN | `util/ClaveUtilTest` | Hash PBKDF2 y migración transparente de claves antiguas |
| REPARTIDOR | `util/ReglasRepartidorTest` | Etiquetas, estados finales y clasificación de errores offline |
| REPARTIDOR | `util/RegistroRepartidorTest` | Validación del alta: nombre, correo, teléfono, claves y código de invitación |

Resultado actual: **68 pruebas unitarias Android en verde** (31 en CLIENTE, 25 en ADMIN y 12 en REPARTIDOR).

Las reglas probadas viven en código puro (`util/`) y son usadas por las pantallas y repositorios reales.

---

## 6. Credenciales de demostración

| Perfil | Correo | Contraseña |
| --- | --- | --- |
| Administrador / Dueño | `admin@crocanti.com` | `admin123` *(demo, cámbiala antes de publicar)* |
| Cajero | `cajero@crocanti.com` | `cajero123` |
| Cocina | `cocina@crocanti.com` | `cocina123` |
| Cliente (pruebas) | `ronald@crocanti.com` | `123456` |
| Cliente (histórico) | `ronald@cliente.com` | *(definida en Neon)* |
| Repartidor | `repartidor@crocanti.pe` | `repartidor123` |

Códigos de invitación por defecto:

- Admin: `CROCANTI-ADMIN`
- Repartidor: `CROCANTI-REPARTIDOR`

> Cámbialos en `.env` antes de publicar el sistema.

---

## 7. Flujo funcional resumido

1. El cliente se registra o inicia sesión (token JWT).
2. Explora el catálogo, arma el carrito y elige recojo o delivery. Para delivery debe elegir una dirección guardada o marcar el punto en el mapa; si está a más de 5 km, solo se ofrece recojo.
3. Confirma el pedido; si no hay red queda en Room y se sincroniza después. Mientras el pedido no esté `LISTO`, el cliente puede cancelarlo desde la pantalla de seguimiento.
4. ADMIN recibe el pedido, lo pasa a cocina, lo marca listo y asigna salidas de hasta 3 pedidos cercanos a un repartidor disponible.
5. Un nuevo repartidor puede crear su cuenta desde la app REPARTIDOR con el código `CROCANTI-REPARTIDOR`; el backend crea su usuario y su perfil operativo.
6. REPARTIDOR activa turno, ve sus pedidos, marca `EN_CAMINO`, registra ubicación y sube foto de entrega.
7. El cobro se realiza en efectivo o con **pago QR** (generación y verificación del abono en el núcleo del banco).
8. El cliente puede escanear el QR de cobro desde el seguimiento del pedido; el pedido solo pasa a pagado cuando la API confirma el abono del Banco Andino.
9. Mientras el pedido está `EN_CAMINO`, el cliente ve al repartidor en el mapa y el ETA de llegada.
10. El repartidor toma una **foto de evidencia** con la cámara o la elige de la galería antes de registrar la entrega.
11. El cliente califica el pedido con 1–5 estrellas.
12. El cocinero trabaja solo con el tablero de comandas; el dueño puede consultar además la producción sugerida por franja horaria.
13. ADMIN cierra caja, revisa crédito y consulta la analítica de ventas.

---

## 8. Limitaciones y notas

- Las apps usan `127.0.0.1` + `adb reverse` para las pruebas locales; para Wi-Fi se requiere configuración adicional. En producción se recomienda HTTPS y un dominio.
- Los APK incluidos son **debug**; para distribución se debe firmar una versión release.
- La app no crea tablas en Neon por diseño: si falta una migración, la API responderá con error.
- La verificación en teléfonos físicos requiere un dispositivo conectado por ADB.
- El cierre de caja y la analítica son de solo lectura; no incluyen exportación a PDF/Excel.
- El modelo de ETA se entrenó con datos sintéticos por falta de pedidos reales; las métricas son de demostración académica.
- Power BI no incluye `.pbix`: se entregan vistas SQL, CSV y medidas DAX para construirlo en Power BI Desktop.

---

## 9. Estructura del repositorio

```
CONEXION_NEON/
├── ADMIN/                 # App administrativa
├── CLIENTE/               # App de clientes
├── REPARTIDOR/            # App de repartidores
├── APKS/                  # APK debug de las tres apps
├── evidencias/            # Capturas y logs referenciados en EVIDENCIAS.md
├── powerbi/               # Guía, medidas DAX, CSV, capturas y puente ml_* para Power BI
├── crocanti-backend/
│   ├── app.js             # Rutas y reglas de negocio
│   ├── seguridad.js       # bcrypt, JWT, middleware de roles
│   ├── index.js           # Arranque del servidor
│   ├── crm/               # CRM web servido en /crm/
│   ├── ml/                # Dataset, entrenamiento y modelo ETA
│   ├── scripts/           # Migraciones, seed y exportaciones
│   ├── sql/               # Migraciones 001–013
│   └── test/              # Pruebas con node:test
├── README.md              # Documentación general
├── README_CAMBIOS.md      # Historial acumulativo de cambios
├── DOCUMENTO_TECNICO.md   # Arquitectura, tablas, endpoints, permisos y sync
├── EVIDENCIAS.md          # Capturas y logs de las pruebas
├── AGENTS.md              # Guía para agentes de IA y colaboradores
├── .gitignore             # Exclusiones de Git
├── .aiexclude             # Exclusiones para asistentes de IA
├── S14_Agentes_IA_Crocanti.html   # Presentación S14: agentes de IA
├── CONEXIONES_PRUEBA.md   # Guía de conexión PC, celular USB y Wi-Fi
```
