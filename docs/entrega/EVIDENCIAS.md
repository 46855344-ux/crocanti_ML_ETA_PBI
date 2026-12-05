# Evidencias Â· Crocanti Chicken

Registro de las pruebas realizadas para demostrar el funcionamiento del pedido
online, el modo offline, la sincronizaciÃ³n, la idempotencia, el rechazo de
conflictos y el CRM.

| Dato | Valor |
| --- | --- |
| Fecha de la sesiÃ³n | 30/11/2026 |
| Emulador | `Pixel_9` Â· Android 37.2 (API 37) Â· 1080 Ã— 2424 |
| App CLIENTE | `com.example.crocanti_chiken_s5.cliente` (debug) |
| Backend local | `http://localhost:3000` |
| Backend de la app | Render (`https://crocanti-ml-eta-pbi-api-backend.onrender.com/`) |
| Base de datos | Neon PostgreSQL |
| Usuario cliente | `ronald@crocanti.com` |
| Usuario CRM | `admin@crocanti.com` |

> Las apps se compilaron con la URL por defecto (Render). El backend local se usÃ³
> para verificar la API, la idempotencia y los conflictos; ambos apuntan a la misma
> base Neon. La app CLIENTE se puso en modo aviÃ³n para las pruebas offline.

---

## Resumen

| # | Evidencia | Resultado | Archivo |
| --- | --- | --- | --- |
| 1 | Pedido online | Pedido `ORD-132461` confirmado y registrado | `evidencias/01_pedido_online.png` |
| 2 | Pedido offline | Pedido `ORD-373907` guardado en Room sin red | `evidencias/02_pedido_offline.png` |
| 3 | Estado `PENDIENTE` | Seguimiento y evento inicial `Pendiente` | `evidencias/03_estado_pendiente.png` |
| 4 | SincronizaciÃ³n y `SINCRONIZADO` | Cola pendiente â†’ â€œTodo estÃ¡ sincronizado con Neonâ€ | `evidencias/04a_sync_pendiente.png`, `evidencias/04b_sync_sincronizado.png` |
| 5 | ReenvÃ­o sin duplicados | 3 envÃ­os con el mismo UUID â†’ 1 fila y 1 detalle | `evidencias/05_reenvio_sin_duplicados.txt`, `evidencias/05b_verificacion_bd.txt` |
| 6 | Conflicto rechazado | HTTP `409` en transiciÃ³n invÃ¡lida y producto duplicado | `evidencias/06_conflicto_rechazado.txt` |
| 7 | CRM funcionando | Cola de pedidos con 16 pedidos y 3 pendientes | `evidencias/07_crm_funcionando.jpg` |

---

## 1. Pedido online

**Objetivo:** confirmar que un pedido creado con conexiÃ³n se registra en el
servidor y recibe un nÃºmero de orden.

**Procedimiento**

1. Iniciar sesiÃ³n en CLIENTE con `ronald@crocanti.com`.
2. Abrir **Explorar MenÃº de Productos**.
3. Agregar **1/2 Pollo** al carrito.
4. Entrar al carrito y pulsar **Confirmar Pedido**.
5. Elegir **Recojo** en **Tienda Chiclayo Centro** y pago en **Efectivo**.
6. Pulsar **Confirmar y registrar pedido**.

**Resultado observado**

- La app mostrÃ³ **â€œÂ¡Pedido Confirmado!â€** con el nÃºmero `ORD-132461`.
- Total: `S/ 14.50`; recojo en Tienda Chiclayo Centro.
- El pedido quedÃ³ en estado `PENDIENTE` en el servidor.

![ConfirmaciÃ³n del pedido online](evidencias/01_pedido_online.png)

---

## 2. Pedido offline

**Objetivo:** comprobar que un pedido puede crearse sin conexiÃ³n y queda en la
cola local de Room.

**Procedimiento**

1. Activar **modo aviÃ³n** en el emulador.
2. Verificar el banner **â€œModo Offline: tus datos se guardan en Roomâ€¦â€**.
3. Repetir el checkout con **1/2 Pollo** en Tienda Chiclayo Centro.
4. Confirmar el pedido.

**Resultado observado**

- La app mostrÃ³ **â€œÂ¡Pedido Confirmado!â€** con el nÃºmero `ORD-373907`.
- El pedido quedÃ³ guardado localmente; el perfil mostrÃ³ **â€œ1 pendiente(s)â€** y
  **â€œ1 error(es)â€** por el intento de subida sin red.
- El pedido no se enviÃ³ a Neon mientras el emulador estuvo en modo aviÃ³n; quedÃ³
  en la cola local de Room.

![Pedido offline y modo aviÃ³n](evidencias/02_pedido_offline.png)

La pantalla de sincronizaciÃ³n muestra la operaciÃ³n `CREAR_PEDIDO` con estado
`ERROR` y el UUID `edad7e46-b0ae-451f-afa1-96c084c70623`:

![Cola de cambios pendiente](evidencias/04a_sync_pendiente.png)

> El error visible es de red (`Unable to resolve host ...onrender.com`), no de
> validaciÃ³n. Room conserva el pedido y la operaciÃ³n para reintentarla.

---

## 3. Estado `PENDIENTE`

**Objetivo:** demostrar que el pedido reciÃ©n creado aparece como `PENDIENTE` y
que se registra el primer evento de la lÃ­nea de tiempo.

**Procedimiento**

1. Desde la confirmaciÃ³n del pedido online, pulsar **Seguir mi pedido**.
2. Revisar la tarjeta de seguimiento y el historial.

**Resultado observado**

- Badge **Pendiente** junto a `ORD-132461`.
- LÃ­nea de tiempo: **Pedido recibido** activo; los demÃ¡s pasos pendientes.
- Historial: evento **Pendiente** con la nota â€œPedido registrado desde la app Clienteâ€.

![Seguimiento del pedido en estado PENDIENTE](evidencias/03_estado_pendiente.png)

---

## 4. SincronizaciÃ³n y `SINCRONIZADO`

**Objetivo:** verificar que al recuperar la red la cola se envÃ­a automÃ¡ticamente
y el pedido queda sincronizado.

**Procedimiento**

1. Desactivar el **modo aviÃ³n**.
2. Esperar la sincronizaciÃ³n automÃ¡tica de CLIENTE (cada 5 segundos).
3. Abrir **SincronizaciÃ³n** desde el chip de pendientes.

**Resultado observado**

- La cola pasÃ³ de **1 operaciÃ³n pendiente** a **â€œTodo estÃ¡ sincronizado con Neonâ€**.
- Snackbar: **â€œSincronizaciÃ³n completada correctamente.â€**
- El pedido `ORD-373907` se creÃ³ en Neon con `id = 35`.
- Se guardÃ³ la Ãºltima sincronizaciÃ³n: `30/11/2026 03:13`.

Antes:

![Cola pendiente](evidencias/04a_sync_pendiente.png)

DespuÃ©s:

![SincronizaciÃ³n completada](evidencias/04b_sync_sincronizado.png)

---

## 5. ReenvÃ­o sin duplicados

**Objetivo:** demostrar la idempotencia del pedido cuando se reenvÃ­a la misma
operaciÃ³n varias veces.

**Procedimiento**

Se tomÃ³ el pedido offline `ORD-373907` con UUID
`edad7e46-b0ae-451f-afa1-96c084c70623` y se enviÃ³ **tres veces** el mismo payload
a `POST /api/pedidos`.

**Resultado**

| EnvÃ­o | HTTP | `id` devuelto | Estado |
| ---: | ---: | ---: | --- |
| 1 | 201 | 35 | `PENDIENTE` |
| 2 | 201 | 35 | `PENDIENTE` |
| 3 | 201 | 35 | `PENDIENTE` |

- Filas en `pedidos` con ese UUID: **1**.
- LÃ­neas en `detalle_pedido`: **1**.
- Mismo `id` en los 3 envÃ­os: **sÃ­**.
- UUID de pedido duplicados en toda la tabla: **0**.

[Ver log de los tres envÃ­os y el conteo en Neon](evidencias/05_reenvio_sin_duplicados.txt).

Los logs completos estÃ¡n en:

- [`evidencias/05_reenvio_sin_duplicados.txt`](evidencias/05_reenvio_sin_duplicados.txt)
- [`evidencias/05b_verificacion_bd.txt`](evidencias/05b_verificacion_bd.txt)

**Consulta de verificaciÃ³n**

```sql
SELECT uuid_operation, count(*) AS veces
FROM pedidos
WHERE uuid_operation IS NOT NULL
GROUP BY uuid_operation
HAVING count(*) > 1;
```

Resultado: **0 filas**.

---

## 6. Conflicto rechazado

**Objetivo:** comprobar que el backend rechaza operaciones que violan una regla
de negocio, en lugar de aceptarlas o sobrescribirlas.

### 6.1 TransiciÃ³n de estado invÃ¡lida

Se intentÃ³ pasar el pedido `35` de `PENDIENTE` directamente a `ENTREGADO`:

```http
PUT /api/pedidos/35/estado
Authorization: Bearer <token admin>
Content-Type: application/json

{ "estado": "ENTREGADO" }
```

Respuesta:

```json
HTTP 409
{
  "error": "No se puede pasar de PENDIENTE a ENTREGADO",
  "transicionesPermitidas": ["RECIBIDO", "EN_COCINA", "CANCELADO"]
}
```

### 6.2 Producto duplicado

Se intentÃ³ crear un producto con el nombre de uno existente (`1/2 Pollo`):

```http
POST /api/productos
Authorization: Bearer <token admin>
Content-Type: application/json

{ "nombre": "1/2 Pollo", "categoria": "Pollo", "precio": 14.5 }
```

Respuesta:

```json
HTTP 409
{
  "error": "Ya existe un producto con ese nombre"
}
```

**Resultado**

- Ambos conflictos fueron **rechazados** con `409`.
- No se creÃ³ ningÃºn pedido ni producto adicional.
- El servidor devolviÃ³ las transiciones permitidas para que la app pueda corregir.

El log completo estÃ¡ en
[`evidencias/06_conflicto_rechazado.txt`](evidencias/06_conflicto_rechazado.txt).

---

## 7. CRM funcionando

**Objetivo:** verificar el CRM web con datos reales de la base.

**Procedimiento**

1. Abrir `http://localhost:3000/crm/`.
2. Iniciar sesiÃ³n como `admin@crocanti.com`.
3. Entrar al mÃ³dulo **Pedidos**.

**Resultado observado**

- El CRM muestra **16 pedidos** y **4 activos**.
- Aparecen los pedidos de la prueba: `ORD-373907`, `ORD-230342` y `ORD-132461`
  en estado **Pendiente**.
- Se ven cliente, tipo de entrega, pago, total y estado.
- El menÃº lateral incluye Resumen, Pedidos, Cocina, Clientes, Productos,
  Promociones, Repartidores, Caja, ProducciÃ³n, CrÃ©dito y ReseÃ±as.

![CRM con la cola de pedidos](evidencias/07_crm_funcionando.jpg)

---

## 8. Trazabilidad de los pedidos de prueba

| Pedido | `id` Neon | `uuidOperation` | Escenario | Evidencia |
| --- | ---: | --- | --- | --- |
| `ORD-132461` | 33 | `2c9eb691-169a-41ea-958b-f7d36cf631bf` | Pedido online | 01 y 03 |
| `ORD-230342` | 34 | `40c5089a-43a8-40db-8211-2f5860bdea93` | Pedido online intermedio | 07 |
| `ORD-373907` | 35 | `edad7e46-b0ae-451f-afa1-96c084c70623` | Pedido offline y reenvÃ­o | 02, 04a, 04b, 05 y 07 |

Consulta usada:

```sql
SELECT id, numero_orden, estado, uuid_operation, creado_en
FROM pedidos
WHERE numero_orden IN ('ORD-132461', 'ORD-230342', 'ORD-373907')
ORDER BY id;
```

Resultado: **3 filas, una por pedido, sin duplicados**.

---

## 9. ReproducciÃ³n

### 9.1 PreparaciÃ³n

```powershell
# Backend
cd crocanti-backend
npm.cmd start

# Emulador / dispositivo
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb reverse tcp:3000 tcp:3000
```

### 9.2 Pedido online

1. Iniciar sesiÃ³n en CLIENTE.
2. Agregar un producto y confirmar el pedido con recojo y efectivo.
3. Verificar el nÃºmero de orden y el estado `PENDIENTE`.

### 9.3 Pedido offline

1. `& $adb shell cmd connectivity airplane-mode enable`
2. Crear otro pedido y confirmarlo.
3. Verificar el banner **Modo Offline** y la cola con 1 pendiente.
4. `& $adb shell cmd connectivity airplane-mode disable`
5. Esperar la sincronizaciÃ³n y verificar **Todo estÃ¡ sincronizado con Neon**.

### 9.4 Idempotencia y conflicto

```powershell
# Los scripts usados quedaron fuera del repositorio; los comandos equivalentes son:
cd crocanti-backend

# Reenviar el mismo pedido 3 veces con el mismo uuidOperation
# y contar filas:
npm.cmd run probar-sync -- admin@crocanti.com <clave>

# Conflicto de estado:
# PUT /api/pedidos/35/estado con { "estado": "ENTREGADO" }
```

La prueba de reenvÃ­o de pedido se hizo con un script Node contra
`POST /api/pedidos`; el resultado quedÃ³ en `05_reenvio_sin_duplicados.txt`.

---

## 10. Notas

- Los pedidos `ORD-132461`, `ORD-230342` y `ORD-373907` se dejaron como datos de
  evidencia. Se pueden cancelar o archivar cuando termine la presentaciÃ³n.
- Las capturas se tomaron del emulador con `adb shell screencap`; no son montajes.
- El modo aviÃ³n se usÃ³ para simular la pÃ©rdida total de red. Un fallo del backend
  con red disponible tambiÃ©n genera la cola, pero el mensaje serÃ­a distinto.
- La app CLIENTE usa el backend de Render por defecto; el backend local se usÃ³
  para las pruebas de API y comparte la misma base Neon.
- La clave de Google Maps y las credenciales locales no se incluyen en este documento.

---

## 11. Power BI

El **puente de modelos ML** ya estÃ¡ operativo en Neon:

| Evidencia | Resultado |
| --- | --- |
| MigraciÃ³n `014_ml_powerbi.sql` | Aplicada |
| `ml_modelos` | 6 modelos |
| `ml_metricas` | 46 mÃ©tricas |
| `ml_importancias` | 55 importancias |
| Vistas | `vw_bi_ml_modelos`, `vw_bi_ml_metricas`, `vw_bi_ml_importancias`, `vw_bi_ml_resumen` |
| CSV | `ml_modelos.csv`, `ml_metricas.csv`, `ml_importancias.csv`, `ml_resumen.csv` |
| Notebook Colab | SecciÃ³n 7 de exportaciÃ³n a Neon |
| Comando local | `npm run exportar-ml` |

**Pendiente de captura:** el tablero `.pbix` y las imÃ¡genes de las pÃ¡ginas se
construyen en Power BI Desktop, que no estÃ¡ instalado en esta mÃ¡quina. La guÃ­a
completa estÃ¡ en [`powerbi/PASO_A_PASO.md`](powerbi/PASO_A_PASO.md); las capturas
deben guardarse en `../powerbi/capturas/` con los nombres indicados allÃ­.

Capturas generadas desde `../powerbi/capturas/crocanti_operaciones.pdf`:

![Resumen](../powerbi/capturas/01_resumen.png)

![Productos](../powerbi/capturas/02_productos.png)

![ETA](../powerbi/capturas/04_eta.png)

![ProducciÃ³n ML-01](../powerbi/capturas/05_produccion.png)

![Modelos ML](../powerbi/capturas/06_modelos_ml.png)

![PronÃ³stico Prophet](../powerbi/capturas/07_prophet.png)

> La pÃ¡gina **Delivery y repartidores** no estÃ¡ incluida en el PDF; queda
> pendiente `03_delivery.png`.

### 11.1 HistÃ³rico simulado de 3 aÃ±os

Se generÃ³ y cargÃ³ un dataset sintÃ©tico reproducible para que el tablero tenga
tendencias y comparaciÃ³n interanual:

| Evidencia | Resultado |
| --- | --- |
| Periodo | 2024-01-01 a 2026-12-02 (1.067 dÃ­as) |
| Excel | `powerbi/datos/Crocanti_Historico_3Anios.xlsx` (10 hojas) |
| CSV | `powerbi/datos/historico/*.csv` |
| Pedidos generados | 37.422 (archivos, todos `SIMULADO`) |
| LÃ­neas de detalle | 98.139 |
| Eventos / pagos / ETA | 98.064 / 37.422 / 37.422 |
| Ventas entregadas | S/ 1.280.984,93 |
| Ticket promedio | S/ 36,44 |
| SimulaciÃ³n en Neon | Rama `historico`, simulaciÃ³n id 3 |
| Pedidos en la rama | 37.440 (37.422 `SIMULADO` + 18 `REAL`) |
| Base operativa (main/Render) | 18 `REAL`, 0 `SIMULADO` |
| Power BI / Colab | Conectados a la rama `historico`; conteos comparados y coincidentes |
| MigraciÃ³n | `015_datos_simulados.sql` aplicada |
| Prueba | `test/historico.test.js` en verde |

VerificaciÃ³n actual de la rama con `npm.cmd run verificar-historico -- --historico`:

```text
Pedidos REAL: 18        Pedidos SIMULADO: 37.422
vw_bi_pedidos: 37.440   vw_bi_detalle: 98.186
vw_bi_eta: 35.167
```

La carga se ejecutÃ³ dos veces: los conteos no cambiaron y las consultas de
duplicados dieron `0` en `pedidos.uuid_operation`,
`detalle_pedido (pedido_id, producto_id)`, `pagos.uuid_operation` y
`eventos_pedido.uuid_operation`. La base operativa quedÃ³ intacta con 18 pedidos
reales. Para recargar o verificar la rama:

```powershell
cd crocanti-backend
npm.cmd run cargar-historico -- --cargar --historico
npm.cmd run verificar-historico -- --historico
```

## 12. Checklist de evidencias

- [x] Pedido online confirmado y registrado.
- [x] Pedido offline guardado en Room.
- [x] Estado `PENDIENTE` visible en seguimiento.
- [x] SincronizaciÃ³n automÃ¡tica y estado `SINCRONIZADO`.
- [x] ReenvÃ­o con el mismo UUID sin duplicar filas.
- [x] Conflicto de estado y duplicado rechazados con `409`.
- [x] CRM operativo con pedidos reales.
- [x] Logs y capturas archivados en `evidencias/`.
- [x] Puente `ml_*` cargado en Neon (6 modelos, 46 mÃ©tricas, 55 importancias).
- [x] HistÃ³rico simulado de 3 aÃ±os generado, validado y cargado como `SIMULADO`.
- [ ] `.pbix` construido en Power BI Desktop.
- [ ] Capturas de las pÃ¡ginas en `../powerbi/capturas/`.

