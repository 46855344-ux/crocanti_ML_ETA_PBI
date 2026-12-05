# Evidencias · Crocanti Chicken

Registro de las pruebas realizadas para demostrar el funcionamiento del pedido
online, el modo offline, la sincronización, la idempotencia, el rechazo de
conflictos y el CRM.

| Dato | Valor |
| --- | --- |
| Fecha de la sesión | 30/11/2026 |
| Emulador | `Pixel_9` · Android 37.2 (API 37) · 1080 × 2424 |
| App CLIENTE | `com.example.crocanti_chiken_s5.cliente` (debug) |
| Backend local | `http://localhost:3000` |
| Backend de la app | Render (`https://crocanti-ml-eta-pbi-api-backend.onrender.com/`) |
| Base de datos | Neon PostgreSQL |
| Usuario cliente | `ronald@crocanti.com` |
| Usuario CRM | `admin@crocanti.com` |

> Las apps se compilaron con la URL por defecto (Render). El backend local se usó
> para verificar la API, la idempotencia y los conflictos; ambos apuntan a la misma
> base Neon. La app CLIENTE se puso en modo avión para las pruebas offline.

---

## Resumen

| # | Evidencia | Resultado | Archivo |
| --- | --- | --- | --- |
| 1 | Pedido online | Pedido `ORD-132461` confirmado y registrado | `evidencias/01_pedido_online.png` |
| 2 | Pedido offline | Pedido `ORD-373907` guardado en Room sin red | `evidencias/02_pedido_offline.png` |
| 3 | Estado `PENDIENTE` | Seguimiento y evento inicial `Pendiente` | `evidencias/03_estado_pendiente.png` |
| 4 | Sincronización y `SINCRONIZADO` | Cola pendiente → “Todo está sincronizado con Neon” | `evidencias/04a_sync_pendiente.png`, `evidencias/04b_sync_sincronizado.png` |
| 5 | Reenvío sin duplicados | 3 envíos con el mismo UUID → 1 fila y 1 detalle | `evidencias/05_reenvio_sin_duplicados.txt`, `evidencias/05b_verificacion_bd.txt` |
| 6 | Conflicto rechazado | HTTP `409` en transición inválida y producto duplicado | `evidencias/06_conflicto_rechazado.txt` |
| 7 | CRM funcionando | Cola de pedidos con 16 pedidos y 3 pendientes | `evidencias/07_crm_funcionando.jpg` |

---

## 1. Pedido online

**Objetivo:** confirmar que un pedido creado con conexión se registra en el
servidor y recibe un número de orden.

**Procedimiento**

1. Iniciar sesión en CLIENTE con `ronald@crocanti.com`.
2. Abrir **Explorar Menú de Productos**.
3. Agregar **1/2 Pollo** al carrito.
4. Entrar al carrito y pulsar **Confirmar Pedido**.
5. Elegir **Recojo** en **Tienda Chiclayo Centro** y pago en **Efectivo**.
6. Pulsar **Confirmar y registrar pedido**.

**Resultado observado**

- La app mostró **“¡Pedido Confirmado!”** con el número `ORD-132461`.
- Total: `S/ 14.50`; recojo en Tienda Chiclayo Centro.
- El pedido quedó en estado `PENDIENTE` en el servidor.

![Confirmación del pedido online](evidencias/01_pedido_online.png)

---

## 2. Pedido offline

**Objetivo:** comprobar que un pedido puede crearse sin conexión y queda en la
cola local de Room.

**Procedimiento**

1. Activar **modo avión** en el emulador.
2. Verificar el banner **“Modo Offline: tus datos se guardan en Room…”**.
3. Repetir el checkout con **1/2 Pollo** en Tienda Chiclayo Centro.
4. Confirmar el pedido.

**Resultado observado**

- La app mostró **“¡Pedido Confirmado!”** con el número `ORD-373907`.
- El pedido quedó guardado localmente; el perfil mostró **“1 pendiente(s)”** y
  **“1 error(es)”** por el intento de subida sin red.
- El pedido no se envió a Neon mientras el emulador estuvo en modo avión; quedó
  en la cola local de Room.

![Pedido offline y modo avión](evidencias/02_pedido_offline.png)

La pantalla de sincronización muestra la operación `CREAR_PEDIDO` con estado
`ERROR` y el UUID `edad7e46-b0ae-451f-afa1-96c084c70623`:

![Cola de cambios pendiente](evidencias/04a_sync_pendiente.png)

> El error visible es de red (`Unable to resolve host ...onrender.com`), no de
> validación. Room conserva el pedido y la operación para reintentarla.

---

## 3. Estado `PENDIENTE`

**Objetivo:** demostrar que el pedido recién creado aparece como `PENDIENTE` y
que se registra el primer evento de la línea de tiempo.

**Procedimiento**

1. Desde la confirmación del pedido online, pulsar **Seguir mi pedido**.
2. Revisar la tarjeta de seguimiento y el historial.

**Resultado observado**

- Badge **Pendiente** junto a `ORD-132461`.
- Línea de tiempo: **Pedido recibido** activo; los demás pasos pendientes.
- Historial: evento **Pendiente** con la nota “Pedido registrado desde la app Cliente”.

![Seguimiento del pedido en estado PENDIENTE](evidencias/03_estado_pendiente.png)

---

## 4. Sincronización y `SINCRONIZADO`

**Objetivo:** verificar que al recuperar la red la cola se envía automáticamente
y el pedido queda sincronizado.

**Procedimiento**

1. Desactivar el **modo avión**.
2. Esperar la sincronización automática de CLIENTE (cada 5 segundos).
3. Abrir **Sincronización** desde el chip de pendientes.

**Resultado observado**

- La cola pasó de **1 operación pendiente** a **“Todo está sincronizado con Neon”**.
- Snackbar: **“Sincronización completada correctamente.”**
- El pedido `ORD-373907` se creó en Neon con `id = 35`.
- Se guardó la última sincronización: `30/11/2026 03:13`.

Antes:

![Cola pendiente](evidencias/04a_sync_pendiente.png)

Después:

![Sincronización completada](evidencias/04b_sync_sincronizado.png)

---

## 5. Reenvío sin duplicados

**Objetivo:** demostrar la idempotencia del pedido cuando se reenvía la misma
operación varias veces.

**Procedimiento**

Se tomó el pedido offline `ORD-373907` con UUID
`edad7e46-b0ae-451f-afa1-96c084c70623` y se envió **tres veces** el mismo payload
a `POST /api/pedidos`.

**Resultado**

| Envío | HTTP | `id` devuelto | Estado |
| ---: | ---: | ---: | --- |
| 1 | 201 | 35 | `PENDIENTE` |
| 2 | 201 | 35 | `PENDIENTE` |
| 3 | 201 | 35 | `PENDIENTE` |

- Filas en `pedidos` con ese UUID: **1**.
- Líneas en `detalle_pedido`: **1**.
- Mismo `id` en los 3 envíos: **sí**.
- UUID de pedido duplicados en toda la tabla: **0**.

[Ver log de los tres envíos y el conteo en Neon](evidencias/05_reenvio_sin_duplicados.txt).

Los logs completos están en:

- [`evidencias/05_reenvio_sin_duplicados.txt`](evidencias/05_reenvio_sin_duplicados.txt)
- [`evidencias/05b_verificacion_bd.txt`](evidencias/05b_verificacion_bd.txt)

**Consulta de verificación**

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

### 6.1 Transición de estado inválida

Se intentó pasar el pedido `35` de `PENDIENTE` directamente a `ENTREGADO`:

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

Se intentó crear un producto con el nombre de uno existente (`1/2 Pollo`):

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
- No se creó ningún pedido ni producto adicional.
- El servidor devolvió las transiciones permitidas para que la app pueda corregir.

El log completo está en
[`evidencias/06_conflicto_rechazado.txt`](evidencias/06_conflicto_rechazado.txt).

---

## 7. CRM funcionando

**Objetivo:** verificar el CRM web con datos reales de la base.

**Procedimiento**

1. Abrir `http://localhost:3000/crm/`.
2. Iniciar sesión como `admin@crocanti.com`.
3. Entrar al módulo **Pedidos**.

**Resultado observado**

- El CRM muestra **16 pedidos** y **4 activos**.
- Aparecen los pedidos de la prueba: `ORD-373907`, `ORD-230342` y `ORD-132461`
  en estado **Pendiente**.
- Se ven cliente, tipo de entrega, pago, total y estado.
- El menú lateral incluye Resumen, Pedidos, Cocina, Clientes, Productos,
  Promociones, Repartidores, Caja, Producción, Crédito y Reseñas.

![CRM con la cola de pedidos](evidencias/07_crm_funcionando.jpg)

---

## 8. Trazabilidad de los pedidos de prueba

| Pedido | `id` Neon | `uuidOperation` | Escenario | Evidencia |
| --- | ---: | --- | --- | --- |
| `ORD-132461` | 33 | `2c9eb691-169a-41ea-958b-f7d36cf631bf` | Pedido online | 01 y 03 |
| `ORD-230342` | 34 | `40c5089a-43a8-40db-8211-2f5860bdea93` | Pedido online intermedio | 07 |
| `ORD-373907` | 35 | `edad7e46-b0ae-451f-afa1-96c084c70623` | Pedido offline y reenvío | 02, 04a, 04b, 05 y 07 |

Consulta usada:

```sql
SELECT id, numero_orden, estado, uuid_operation, creado_en
FROM pedidos
WHERE numero_orden IN ('ORD-132461', 'ORD-230342', 'ORD-373907')
ORDER BY id;
```

Resultado: **3 filas, una por pedido, sin duplicados**.

---

## 9. Reproducción

### 9.1 Preparación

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

1. Iniciar sesión en CLIENTE.
2. Agregar un producto y confirmar el pedido con recojo y efectivo.
3. Verificar el número de orden y el estado `PENDIENTE`.

### 9.3 Pedido offline

1. `& $adb shell cmd connectivity airplane-mode enable`
2. Crear otro pedido y confirmarlo.
3. Verificar el banner **Modo Offline** y la cola con 1 pendiente.
4. `& $adb shell cmd connectivity airplane-mode disable`
5. Esperar la sincronización y verificar **Todo está sincronizado con Neon**.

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

La prueba de reenvío de pedido se hizo con un script Node contra
`POST /api/pedidos`; el resultado quedó en `05_reenvio_sin_duplicados.txt`.

---

## 10. Notas

- Los pedidos `ORD-132461`, `ORD-230342` y `ORD-373907` se dejaron como datos de
  evidencia. Se pueden cancelar o archivar cuando termine la presentación.
- Las capturas se tomaron del emulador con `adb shell screencap`; no son montajes.
- El modo avión se usó para simular la pérdida total de red. Un fallo del backend
  con red disponible también genera la cola, pero el mensaje sería distinto.
- La app CLIENTE usa el backend de Render por defecto; el backend local se usó
  para las pruebas de API y comparte la misma base Neon.
- La clave de Google Maps y las credenciales locales no se incluyen en este documento.

---

## 11. Power BI

El **puente de modelos ML** ya está operativo en Neon:

| Evidencia | Resultado |
| --- | --- |
| Migración `014_ml_powerbi.sql` | Aplicada |
| `ml_modelos` | 6 modelos |
| `ml_metricas` | 46 métricas |
| `ml_importancias` | 55 importancias |
| Vistas | `vw_bi_ml_modelos`, `vw_bi_ml_metricas`, `vw_bi_ml_importancias`, `vw_bi_ml_resumen` |
| CSV | `ml_modelos.csv`, `ml_metricas.csv`, `ml_importancias.csv`, `ml_resumen.csv` |
| Notebook Colab | Sección 7 de exportación a Neon |
| Comando local | `npm run exportar-ml` |

**Pendiente de captura:** el tablero `.pbix` y las imágenes de las páginas se
construyen en Power BI Desktop, que no está instalado en esta máquina. La guía
completa está en [`powerbi/PASO_A_PASO.md`](powerbi/PASO_A_PASO.md); las capturas
deben guardarse en `powerbi/capturas/` con los nombres indicados allí.

Cuando estén listas, agrégalas aquí:

```markdown
![Resumen](powerbi/capturas/01_resumen.png)
![ETA](powerbi/capturas/04_eta.png)
![Modelos ML](powerbi/capturas/06_modelos_ml.png)
```

### 11.1 Histórico simulado de 3 años

Se generó y cargó un dataset sintético reproducible para que el tablero tenga
tendencias y comparación interanual:

| Evidencia | Resultado |
| --- | --- |
| Periodo | 2024-01-01 a 2026-12-02 (1.067 días) |
| Excel | `powerbi/datos/Crocanti_Historico_3Anios.xlsx` (10 hojas) |
| CSV | `powerbi/datos/historico/*.csv` |
| Pedidos generados | 37.422 (archivos, todos `SIMULADO`) |
| Líneas de detalle | 98.139 |
| Eventos / pagos / ETA | 98.064 / 37.422 / 37.422 |
| Ventas entregadas | S/ 1.280.984,93 |
| Ticket promedio | S/ 36,44 |
| Simulación en Neon | Rama `historico`, simulación id 3 |
| Pedidos en la rama | 37.440 (37.422 `SIMULADO` + 18 `REAL`) |
| Base operativa (main/Render) | 18 `REAL`, 0 `SIMULADO` |
| Power BI / Colab | Conectados a la rama `historico`; conteos comparados y coincidentes |
| Migración | `015_datos_simulados.sql` aplicada |
| Prueba | `test/historico.test.js` en verde |

Verificación actual de la rama con `npm.cmd run verificar-historico -- --historico`:

```text
Pedidos REAL: 18        Pedidos SIMULADO: 37.422
vw_bi_pedidos: 37.440   vw_bi_detalle: 98.186
vw_bi_eta: 35.167
```

La carga se ejecutó dos veces: los conteos no cambiaron y las consultas de
duplicados dieron `0` en `pedidos.uuid_operation`,
`detalle_pedido (pedido_id, producto_id)`, `pagos.uuid_operation` y
`eventos_pedido.uuid_operation`. La base operativa quedó intacta con 18 pedidos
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
- [x] Sincronización automática y estado `SINCRONIZADO`.
- [x] Reenvío con el mismo UUID sin duplicar filas.
- [x] Conflicto de estado y duplicado rechazados con `409`.
- [x] CRM operativo con pedidos reales.
- [x] Logs y capturas archivados en `evidencias/`.
- [x] Puente `ml_*` cargado en Neon (6 modelos, 46 métricas, 55 importancias).
- [x] Histórico simulado de 3 años generado, validado y cargado como `SIMULADO`.
- [ ] `.pbix` construido en Power BI Desktop.
- [ ] Capturas de las páginas en `powerbi/capturas/`.
