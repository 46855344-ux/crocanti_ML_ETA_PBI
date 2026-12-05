# Sincronización manual · Crocanti Chicken

Estado actual (17/11/2026):

- Backend en el puerto **3000** (si se cierra, inícialo con `npm start` o con `INICIAR_LAPTOP.cmd`).
- `crocanti-backend/.env` apunta a Neon.
- Las tres apps usan el backend de Render por defecto. Para sincronizar contra la PC se compilan con `-PbaseUrl=http://127.0.0.1:3000/` + `adb reverse tcp:3000 tcp:3000` (emulador o celular por USB).
- Los APK actualizados están en `APKS/`.

---

## Trabajar en la laptop (paso a paso)

1. Enciende el **emulador** en Android Studio (o conecta el celular por USB y acepta "Permitir depuración USB").
2. En la carpeta del proyecto, ejecuta **`INICIAR_LAPTOP.cmd`**.
   - Comprueba o levanta el backend.
   - Crea el puente `adb reverse tcp:3000 tcp:3000`.
   - Abre las tres apps.
3. Si las apps ya estaban abiertas y muestran "Sin conexión" o "Modo Offline", pulsa el botón de actualizar de esa pantalla o ejecuta `REPARAR_CONEXION.cmd`.

> Las apps no usan la IP del Wi-Fi: usan `127.0.0.1` dentro del emulador/celular y ADB lo redirige a la PC. Si el puente no está activo, las tres muestran "sin conexión" aunque el backend esté corriendo.

Requisitos en la laptop: Node.js, Android Studio con el emulador, y `crocanti-backend/.env` con la cadena de Neon. Los APK ya están en `APKS/`.

---

## Opción 1 · Script automático

Doble clic en:

```
crocanti-backend\SINCRONIZAR.cmd
```

El script:

1. Comprueba si el backend responde.
2. Si no está corriendo, lo abre en otra ventana.
3. Pide la clave de `admin@crocanti.com`.
4. Ejecuta la prueba real **INSERT → UPDATE → DELETE** contra Neon.

---

## Opción 2 · Manual en dos terminales

**Terminal 1 — backend**

```bat
cd C:\Users\USER\Desktop\CONEXION_NEON\crocanti-backend
npm start
```

Debe mostrar:

```
🚀 Servidor Backend corriendo en http://0.0.0.0:3000
✅ Conectado exitosamente a la base de datos Neon (PostgreSQL)
```

**Terminal 2 — prueba de sincronización**

```bat
cd C:\Users\USER\Desktop\CONEXION_NEON\crocanti-backend
npm run probar-sync -- admin@crocanti.com TU_CLAVE
```

También puedes evitar la clave en el comando:

```bat
set ADMIN_CLAVE=TU_CLAVE
npm run probar-sync -- admin@crocanti.com
```

El resultado esperado termina con:

```
Prueba de sincronización completada correctamente.
```

---

## Sincronizar las apps

Con el backend corriendo y el emulador encendido (o el teléfono desbloqueado por USB):

| App | Paquete | Cómo sincroniza |
| --- | --- | --- |
| ADMIN | `com.example.crocanti_chiken_s5` | Cada 20 s mientras está visible, WorkManager cada 15 min y botón manual. Inicia sesión con `admin@crocanti.com` / `admin123`. |
| CLIENTE | `com.example.crocanti_chiken_s5.cliente` | Cada 5 s mientras está visible, WorkManager cada 15 min y pantalla **Sincronización** con botón manual. |
| REPARTIDOR | `com.example.crocanti_chiken_s5.repartidor` | Inicia sesión con `repartidor@crocanti.pe` / `repartidor123`; luego sincroniza desde su panel. |

Abre cada app y déjala en primer plano unos segundos. En ADMIN y CLIENTE puedes entrar a **Sincronización** para ver pendientes, errores y la última fecha.

---

## Si no sincroniza o dice "Sin conexión"

1. Comprueba el backend en el navegador: `http://127.0.0.1:3000/api/health` debe devolver `{"ok":true,...}`.
2. Vuelve a crear el puente ADB (se pierde al reiniciar el emulador, ADB o la PC):

   ```bat
   adb reverse tcp:3000 tcp:3000
   ```

   O ejecuta `REPARAR_CONEXION.cmd` desde la raíz del proyecto.
3. Si ADMIN muestra `Error HTTP 401` en la cola, cierra sesión y vuelve a entrar con `admin@crocanti.com` / `admin123`. Si el JWT expiró, se debe iniciar sesión de nuevo; la contraseña ya no se guarda en texto plano.
4. Si en ADMIN no aparece el repartidor para asignar, espera unos 20 s o pulsa el botón de actualizar; la lista se refresca automáticamente después del login.

---

## Pagos y seguimiento

- Los pedidos con pago **QR** crean automáticamente una fila en la tabla `pagos` de Neon con estado `PENDIENTE`. El repartidor reutiliza ese mismo registro al generar el QR y lo pasa a `CONFIRMADO` al cobrar.
- La pantalla **Seguimiento del pedido** del cliente se refresca sola cada 15 segundos: estado actual, fecha/hora y eventos del pedido.
- Al eliminar un producto en ADMIN se eliminan también sus promociones locales y se evita que el producto vuelva a aparecer en la siguiente sincronización.
- Cada cuenta de cliente solo ve sus propios pedidos. Verifica que el correo de la sesión coincida con el correo con el que se creó la orden (por ejemplo, `ronald@cliente.com` no ve los pedidos de `ronald@crocanti.com`).

---

## Caja, crédito y tablero (ADMIN)

- **Cierre de Caja**: selecciona el día, revisa ventas QR/efectivo, escribe el total de abonos que reporta el banco y una justificación si hay diferencia. Al cerrar se guarda en `cierres_caja`.
- **Mi Crédito**: muestra las ventas de los últimos 30 días; permite enviar una solicitud autorizando compartir el resumen. Los botones de demo permiten simular la respuesta del comité; el comité real es externo.
- **Tablero y Analítica**: ventas, pedidos, ticket promedio, porcentaje de pagos digitales, ventas de los últimos 7 días, productos más vendidos y pedidos por estado.

Migración aplicada: `crocanti-backend/sql/005_caja_credito.sql` (tablas `cierres_caja`, `solicitudes_credito` y columna `pedidos.creado_en`).

### Producción sugerida (ML-01 simplificado)
- **ADMIN → Producción**: elige el día y revisa la sugerencia de pollos por franja horaria.
- La sugerencia se calcula con el promedio de ventas de las últimas 4 semanas para ese día de la semana, más un 10 % de margen.
- Permite registrar cuántos pollos se prepararon; la app calcula vendidos y sobrantes.
- Migración aplicada: `crocanti-backend/sql/006_produccion.sql` (tabla `produccion`).

### Combos sugeridos y calificación
- **App Cliente → Carrito**: muestra la sección **“Suelen pedirlo contigo”**. Usa reglas de asociación de los pedidos anteriores (confianza ≥ 40 % y lift > 1). Si todavía no hay suficientes pedidos, recomienda productos populares.
- **App Cliente → Seguimiento**: cuando el pedido está entregado, permite calificarlo con 1 a 5 estrellas y un comentario.
- **App Admin → Tablero**: muestra el promedio de calificaciones y la cantidad registrada.
- Migración aplicada: `crocanti-backend/sql/007_calificaciones.sql` (tabla `calificaciones`).

### Mapa, ruta y ETA (ML-03)
- La App Cliente muestra un mapa con la tienda y el punto de entrega, más el ETA estimado.
- La App Repartidor muestra el mismo mapa/ETA en el detalle del pedido y conserva el botón de mapa externo.
- El backend calcula el ETA con la distancia aproximada (Haversine), la carga de cocina y los repartidores disponibles.
- Migración aplicada: `crocanti-backend/sql/008_mapa_eta.sql` (coordenadas de tiendas).

#### Configurar tu clave de Google Maps
1. En Google Cloud Console habilita **Maps SDK for Android** y crea una API key.
2. Abre `CLIENTE/local.properties` y `REPARTIDOR/local.properties` y agrega:

   ```properties
   MAPS_API_KEY=TU_CLAVE_AQUI
   ```

3. Vuelve a compilar las apps:

   ```powershell
   $env:JAVA_HOME='C:\Users\USER\.jdks\jbr-17.0.14'
   cd CLIENTE;    .\gradlew.bat :app:assembleDebug
   cd ..\REPARTIDOR; .\gradlew.bat :app:assembleDebug
   ```

4. Mientras no haya clave, la app muestra un aviso en lugar del mapa; no se cae.
5. Restringe la clave a los package names `com.example.crocanti_chiken_s5.cliente` y `com.example.crocanti_chiken_s5.repartidor`, y al SHA-1 de tu keystore de depuración:

   ```powershell
   keytool -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android
   ```

### Notificaciones de estado
- CLIENTE y REPARTIDOR sincronizan cada **5 segundos** mientras la app está visible.
- Cuando cambia el estado de un pedido, se muestra una **notificación local**:
  - Cliente: pedido en preparación, listo, en camino, entregado o cancelado.
  - Repartidor: nuevo pedido asignado o cambio de estado.
- Android 13 o superior pedirá el permiso **Notificaciones** la primera vez; acéptalo.
- Las notificaciones funcionan con la app abierta o en primer plano. Para avisos con la app cerrada se necesitaría Firebase Cloud Messaging.

---

## Roles de la App Administrador

La app ADMIN adapta sus tarjetas y el backend valida los permisos:

| Rol | Usuario | Clave | Puede hacer |
| --- | --- | --- | --- |
| Dueño / administrador | `admin@crocanti.com` | `admin123` | Todo: productos, promociones, pedidos, producción, caja, crédito, tablero y sincronización. |
| Cajero | `cajero@crocanti.com` | `cajero123` | Ver pedidos, asignar repartidor y hacer el cierre de caja. |
| Cocina | `cocina@crocanti.com` | `cocina123` | Ver comandas, cambiar estados y consultar la producción sugerida. |

Para recrear estos usuarios demo en otra base de datos:

```powershell
cd crocanti-backend
npm run crear-roles
```

El backend responde **403** si un rol intenta una acción que no le corresponde, aunque conozca la URL.

---

## Cerrar sesión

| App | Dónde está el botón |
| --- | --- |
| ADMIN | Botón **"Cerrar Sesión"** al final del panel principal. |
| CLIENTE | **Mi Perfil** → botón **"Cerrar sesión"**. |
| REPARTIDOR | Arriba a la derecha, botón **"Salir"** (pide confirmación). |

Al cerrar sesión se borran el correo, el rol y el token JWT guardados en el dispositivo. Para volver a entrar hay que iniciar sesión de nuevo.

---

## Modelo ETA y Power BI

- El ETA ya no es solo una fórmula: `GET /api/pedidos/:id/eta` usa el modelo
  `eta_rf_v1` y devuelve un rango (`etaMinimo`–`etaMaximo`).
- Métricas del modelo: `GET /api/ml/eta/modelo`.
- Reentrenar: `npm run entrenar-eta`.
- Exportar pedidos reales para reentrenar: `npm run exportar-datos-eta`.
- Generar CSV para Power BI: `npm run exportar-powerbi`.
- La guía, relaciones y medidas DAX están en `powerbi/README.md` y
  `powerbi/medidas_dax.txt`.

El modelo actual se entrenó con datos sintéticos porque aún hay pocos pedidos
entregados; en la sustentación debes indicarlo.

---

## Verificar en Neon

En el **SQL Editor** de Neon:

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

---

## Si cambias de red o reinicias el emulador

Las tres apps usan `http://127.0.0.1:3000/`, así que la red de la PC ya no importa. Solo hay que mantener el puente de ADB:

```bat
adb reverse tcp:3000 tcp:3000
```

Hay que ejecutarlo cada vez que reinicies el emulador, reconectes el celular o reinicies ADB.

**¿Por qué no se usa la IP de la PC?** Porque el emulador es Android 17 (API 37) y las apps tienen `targetSdk = 37`. Android 17 bloquea las conexiones a IP de red local (`10.0.2.2`, `192.168.x.x`) si la app no tiene el permiso `ACCESS_LOCAL_NETWORK`. El loopback `127.0.0.1` no está afectado por esa restricción, y `adb reverse` lo redirige a la PC.

Si algún día necesitas probar **por Wi-Fi** en un celular físico, tendrías que:

1. Poner la IP local de la PC en las 3 clases Retrofit (`BASE_URL = "http://192.168.x.x:3000/"`).
2. Declarar y solicitar `ACCESS_LOCAL_NETWORK` (targetSdk 37+).
3. Usar una red que permita la comunicación entre dispositivos (la universidad normalmente la bloquea).

Y vuelve a compilar:

```powershell
$env:JAVA_HOME='C:\Users\USER\.jdks\jbr-17.0.14'
cd C:\Users\USER\Desktop\CONEXION_NEON\CLIENTE;    .\gradlew.bat :app:assembleDebug
cd ..\ADMIN;                                        .\gradlew.bat :app:assembleDebug
cd ..\REPARTIDOR;                                   .\gradlew.bat :app:assembleDebug
```

Los APK actualizados también quedaron copiados en `APKS/`.
