# Demo en Android Studio · 3 apps

El demo se compone de tres proyectos independientes:

| Rol | Proyecto | APK |
| --- | --- | --- |
| Cliente | `CLIENTE/` | `APKS/Crocanti-Cliente-debug.apk` |
| Admin / Empleado | `ADMIN/` | `APKS/Crocanti-Admin-debug.apk` |
| Repartidor | `REPARTIDOR/` | `APKS/Crocanti-Repartidor-debug.apk` |

Las tres apps apuntan a Render:

```text
https://crocanti-ml-eta-pbi-api-backend.onrender.com/
```

No necesitan `adb reverse` para el demo contra Render.

---

## 1. Compilar las tres de una vez

Desde la raíz:

```powershell
.\COMPILAR_DEMO.cmd
```

Si todo sale bien:

```text
APKS/Crocanti-Cliente-debug.apk
APKS/Crocanti-Admin-debug.apk
APKS/Crocanti-Repartidor-debug.apk
APKS/Crocanti-Apps.zip
```

También puedes compilar desde Android Studio, proyecto por proyecto:

```powershell
cd CLIENTE
.\gradlew.bat :app:assembleDebug

cd ..\ADMIN
.\gradlew.bat :app:assembleDebug

cd ..\REPARTIDOR
.\gradlew.bat :app:assembleDebug
```

---

## 2. Abrir en Android Studio

Abre cada carpeta como un proyecto distinto:

1. **File → Open** → `CLIENTE`
2. **File → Open** → `ADMIN`
3. **File → Open** → `REPARTIDOR`

Android Studio puede tener una ventana por proyecto. Espera el **Gradle Sync**.

Configuración recomendada:

- **Gradle JDK:** 21 (`C:\Users\USER\.jdks\openjdk-21.0.2`).
- **SDK:** 37.
- **Dispositivo:** emulador `Pixel_9` o celular por USB con depuración activada.

Si Gradle se queja del JDK:

**File → Settings → Build, Execution, Deployment → Build Tools → Gradle →
Gradle JDK → 21**.

---

## 3. Instalar los APK

Con un emulador o celular conectado:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb install -r APKS\Crocanti-Cliente-debug.apk
& $adb install -r APKS\Crocanti-Admin-debug.apk
& $adb install -r APKS\Crocanti-Repartidor-debug.apk
```

Si `adb devices` sale vacío, abre el **Device Manager** de Android Studio y
arranca el `Pixel_9`, o conecta el celular por USB.

---

## 4. Cuentas para el demo

| Rol | Correo | Clave |
| --- | --- | --- |
| Administrador / Dueño | `admin@crocanti.com` | `admin123` |
| Cajero | `cajero@crocanti.com` | `cajero123` |
| Cocina / Empleado | `cocina@crocanti.com` | `cocina123` |
| Repartidor | `repartidor@crocanti.pe` | `repartidor123` |
| Cliente | `ronald@crocanti.com` | `123456` |

O registra un cliente nuevo desde la app.

> No muestres las claves en pantalla durante la demo. Son cuentas de
> demostración; cámbialas antes de publicar.

---

## 5. Orden del demo (15 min)

### 5.1 CLIENTE

1. Registro o login.
2. Catálogo y promociones.
3. Carrito y cantidades.
4. Delivery dentro de 5 km o recojo.
5. Confirmar pedido.
6. Pago QR y seguimiento.

### 5.2 ADMIN · cocina

1. Login como `cocina@crocanti.com`.
2. **Pedidos / Cocina**.
3. El pedido aparece en **Recibido**.
4. Pasar a **En cocina** y luego a **Listo**.

### 5.3 ADMIN · cajero/dueño

1. Login como cajero o dueño.
2. Asignar un repartidor disponible.
3. Mostrar la agrupación de salidas.

### 5.4 REPARTIDOR

1. Login.
2. Activar turno y ubicación.
3. Ver el pedido asignado.
4. Marcar **EN_CAMINO**.
5. Subir foto de evidencia.
6. Marcar **ENTREGADO**.
7. Confirmar el QR si corresponde.

### 5.5 Cierre

1. CLIENTE: pedido entregado y calificación.
2. ADMIN: caja del día y analítica.
3. Power BI: resumen de 3 años (rama `historico`).

---

## 6. Demostración offline de producción

Es el punto que pide la rúbrica de “Empleado: producción sin señal”.

1. En ADMIN, login como `cocina`.
2. Entrar a **Producción**.
3. Verificar que carga la sugerencia ML-01.
4. Activar **modo avión**.
5. Refrescar: debe aparecer la última copia y el aviso “Sin conexión”.
6. Registrar `Preparé` y `Sobró`.
7. Desactivar el modo avión y refrescar.
8. Verificar que la operación se envió y la producción se actualizó.

---

## 7. Si algo falla

| Problema | Solución |
| --- | --- |
| Gradle no compila | Revisa Gradle JDK 21 y SDK 37. |
| Login falla | Verifica internet y `https://crocanti-ml-eta-pbi-api-backend.onrender.com/api/health`. |
| El pedido no aparece en ADMIN | Debe crearse contra Render y con el mismo backend; refresca la bandeja. |
| La bandeja ADMIN va lenta | La base operativa tiene 18 pedidos reales; los 3 años están en la rama `historico`. |
| Producción no muestra el módulo | Inicia como `cocina` o `dueño`; la ruta se habilitó para ambos. |
| No hay mapa | La `MAPS_API_KEY` es opcional; sin ella se muestra un aviso. |
| El QR no confirma | El pago debe existir en `pagos`; usa el flujo normal del demo. |
| El celular no conecta | Para Render no hace falta `adb reverse`; solo internet. |

---

## 8. Atajo si el CLIENTE falla

Puedes crear un pedido completo por API y luego refrescar ADMIN:

```powershell
cd crocanti-backend
npm.cmd run simular-ciclo
```

Ese script crea un cliente, un pedido, lo pasa por cocina, asigna repartidor,
registra la entrega, confirma el QR y califica. Es el mismo flujo del demo.

---

## 9. Antes de presentar

- [ ] Render responde `200`.
- [ ] Las tres apps están instaladas.
- [ ] Las cuentas demo funcionan.
- [ ] El pedido de prueba se ve en ADMIN.
- [ ] Producción offline se probó en modo avión.
- [ ] Power BI/Colab apuntan a la rama `historico`.
- [ ] Capturas de respaldo disponibles.
- [ ] `GUION_DEMO.md` leído por el equipo.
