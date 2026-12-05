# Conexiones para probar Crocanti Chicken

Guía práctica para levantar el sistema en **PC/emulador** o en **celular físico**, con la misma
base de datos **Neon PostgreSQL**.

> Las apps usan el backend de Render por defecto. Para las pruebas locales de esta
> guía se compilan con `-PbaseUrl=http://127.0.0.1:3000/`; en el celular,
> `adb reverse` convierte ese `127.0.0.1` en la PC. Por eso **no hay que cambiar
> código** al pasar de emulador a celular por USB o Wi-Fi con ADB.

---

## 1. Qué hay que levantar siempre

| Componente | Dónde corre | Qué hace |
| --- | --- | --- |
| `crocanti-backend` (Node.js) | PC, puerto `3000` | API REST, JWT y reglas de negocio |
| Neon PostgreSQL | Nube | Base de datos compartida por todos los dispositivos |
| App ADMIN | Emulador o celular | Dueño, cajero, cocina |
| App CLIENTE | Emulador o celular | Catálogo, pedidos, seguimiento |
| App REPARTIDOR | Emulador o celular | Entregas, turno, evidencia |

El backend es el **único** que habla con Neon. Las apps nunca se conectan directo a la base.

Verificar backend y Neon:

```powershell
Invoke-WebRequest http://127.0.0.1:3000/api/health
```

Debe responder `{"ok":true,"servicio":"crocanti-api"}`.

---

## 2. Modo A — PC con emulador (Android Studio)

1. Abre Android Studio y enciende el emulador (`Pixel_9`).
2. Verifica el dispositivo:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
```

3. Crea el puente:

```powershell
& $adb reverse tcp:3000 tcp:3000
& $adb reverse --list
```

4. Abre una carpeta (`CLIENTE`, `ADMIN` o `REPARTIDOR`) en Android Studio y pulsa **Run ▶**.

**Qué cambia respecto a otros modos:** nada en el código. Solo usas el emulador como dispositivo.

Scripts de apoyo:

- `INICIAR_LAPTOP.cmd` → backend + reverse + abre las 3 apps sin reinstalar.
- `LEVANTAR_PROYECTO.cmd` → backend + reverse + instala los 3 APK + abre las apps.
- `REPARAR_CONEXION.cmd` → solo reconstruye `adb reverse`.

---

## 3. Modo B — Celular físico por USB (recomendado para probar)

### Preparar el celular (una sola vez)

1. Ajustes → Información del teléfono → toca 7 veces **Número de compilación**.
2. Ajustes → Opciones de desarrollador → activa **Depuración USB**.
3. Conecta el cable USB y acepta **“Permitir depuración USB”** (marca “recordar”).
4. Si Windows no lo reconoce, instala el driver USB del fabricante y cambia el modo USB a
   **Transferencia de archivos (MTP)**.

### Levantar

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb reverse tcp:3000 tcp:3000
```

Con Android Studio: elige el celular en la lista de dispositivos y pulsa **Run ▶**.

O instala los APK ya compilados:

```powershell
cd C:\Users\USER\Desktop\CONEXION_NEON
& $adb install -r "APKS\Crocanti-Admin-debug.apk"
& $adb install -r "APKS\Crocanti-Cliente-debug.apk"
& $adb install -r "APKS\Crocanti-Repartidor-debug.apk"
```

Atajo: ejecuta **`CONECTAR_CELULAR_USB.cmd`**. Hace todo: backend, detección del celular,
`adb reverse`, instalación y apertura de las 3 apps.

**Qué cambia respecto a la PC:** solo el transporte (cable USB). La URL sigue siendo
`http://127.0.0.1:3000/` y no se toca código.

---

## 4. Modo C — Celular físico por Wi-Fi (ADB inalámbrico)

La PC y el celular deben estar en la **misma red Wi-Fi**. `adb reverse` también funciona sobre
Wi-Fi: el tráfico HTTP viaja por el canal ADB, no por la red local.

### Primera vez (Android 7–10 y muchos Android 11+)

1. Conecta el celular por USB.
2. Ejecuta:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb tcpip 5555
```

3. Desconecta el USB.
4. Conecta por Wi-Fi usando la IP del celular:

```powershell
& $adb connect 192.168.18.50:5555
& $adb -s 192.168.18.50:5555 reverse tcp:3000 tcp:3000
```

### Android 11+ con “Depuración inalámbrica”

1. Ajustes → Opciones de desarrollador → **Depuración inalámbrica**.
2. Pulsa **Emparejar dispositivo con código**.
3. En la PC:

```powershell
& $adb pair 192.168.18.50:PUERTO_DE_EMPAREJAMIENTO CODIGO
& $adb connect 192.168.18.50:PUERTO_DE_CONEXION
```

4. Luego crea el puente con el destino que apareció conectado:

```powershell
& $adb -s 192.168.18.50:PUERTO_DE_CONEXION reverse tcp:3000 tcp:3000
```

Atajo: **`CONECTAR_CELULAR_WIFI.cmd`** pide la IP (o `IP:PUERTO`), conecta, crea el puente,
instala y abre las apps.

**Qué cambia respecto a la PC:** solo el transporte. No se toca `BASE_URL`.

> Si el celular se reinicia, se desconecta del Wi-Fi o cambia de red, repite `adb connect` y
> `adb reverse`.

---

## 5. Modo D — Celular por red local directa (avanzado, requiere cambiar código)

Este modo **no usa ADB**. El celular llama directo a la IP de la PC:

```text
celular ──HTTP──> 192.168.18.27:3000 (PC) ──> Neon
```

Cambios necesarios en las 3 apps:

1. En `CLIENTE/.../RetrofitClient.kt`, `ADMIN/.../RetrofitAdmin.kt` y
   `REPARTIDOR/.../RetrofitRepartidor.kt`:

```kotlin
private const val BASE_URL = "http://192.168.18.27:3000/"
```

2. Declarar el permiso de red local (Android 17 / targetSdk 37 lo exige) y solicitarlo en
   tiempo de ejecución:

```xml
<uses-permission android:name="android.permission.ACCESS_LOCAL_NETWORK" />
```

3. Abrir el puerto 3000 en el Firewall de Windows (PowerShell como administrador):

```powershell
New-NetFirewallRule -DisplayName "Crocanti API 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
```

4. Recompilar e instalar las 3 apps.

**Limitaciones:** la IP de la PC cambia con la red, las redes universitarias suelen bloquear la
comunicación entre dispositivos y Android 17 exige el permiso de red local. **No se recomienda**
para la demo; usa USB o Wi-Fi ADB.

---

## 6. Modo E — Prueba remota por túnel (opcional)

Si quieres probar el celular con datos móviles o desde otra red:

```powershell
# Requiere cloudflared o ngrok instalado
cloudflared tunnel --url http://localhost:3000
```

Obtienes una URL HTTPS pública (por ejemplo `https://algo.trycloudflare.com`). Luego cambias
`BASE_URL` en las 3 apps por esa URL **con barra final** y recompilas:

```kotlin
private const val BASE_URL = "https://algo.trycloudflare.com/"
```

Ventajas: no necesitas ADB ni estar en la misma red. Desventajas: la URL cambia, el túnel debe
quedar abierto, la PC y el backend deben estar encendidos, y hay más latencia.

---

## 7. Comparación rápida

| | PC / emulador | Celular USB | Celular Wi-Fi ADB | Red local directa |
| --- | --- | --- | --- | --- |
| URL en la app | `127.0.0.1:3000` | `127.0.0.1:3000` | `127.0.0.1:3000` | IP de la PC |
| ¿Cambia código? | No | No | No | Sí (URL + permiso) |
| Necesita `adb reverse` | Sí | Sí | Sí | No |
| Necesita cable | No | Sí | Solo la primera vez | No |
| Requiere misma red | No | No | Sí | Sí |
| Recomendado para demo | Sí | **Sí** | Sí | No |

---

## 8. Varios celulares al mismo tiempo

Puedes probar CLIENTE, ADMIN y REPARTIDOR en tres celulares a la vez (o combinar emulador +
celular). Todos comparten el mismo backend y la misma base Neon.

1. Conecta cada celular por USB (con un hub) o por Wi-Fi ADB.
2. Lista los seriales:

```powershell
& $adb devices
```

3. Crea el puente **en cada dispositivo** (el reverse es por dispositivo):

```powershell
& $adb -s SERIAL_CELULAR_1 reverse tcp:3000 tcp:3000
& $adb -s SERIAL_CELULAR_2 reverse tcp:3000 tcp:3000
& $adb -s SERIAL_CELULAR_3 reverse tcp:3000 tcp:3000
```

4. Instala y abre en cada uno:

```powershell
& $adb -s SERIAL_CELULAR_1 install -r "APKS\Crocanti-Cliente-debug.apk"
& $adb -s SERIAL_CELULAR_1 shell am start -n com.example.crocanti_chiken_s5.cliente/com.example.crocanti_chiken_s5.MainActivity
```

Repite con el serial y el APK de cada rol.

> Cuando hay más de un dispositivo conectado, **todos** los comandos `adb` necesitan `-s SERIAL`.
> Android Studio también te obliga a elegir el dispositivo en la barra superior.

Flujo de prueba sugerido:

1. Celular CLIENTE: registra un pedido.
2. Celular ADMIN: recibe el pedido, lo pasa a cocina y asigna repartidor.
3. Celular REPARTIDOR: activa turno, marca `EN_CAMINO` y registra la entrega.
4. Celular CLIENTE: ve el seguimiento y califica.

---

## 9. Cómo pedirme que lo levante

| Lo que escribes | Lo que hago |
| --- | --- |
| **“Levanta el proyecto en la PC”** o **“en el emulador”** | Inicio backend, enciendo el AVD, creo `adb reverse` y abro las 3 apps |
| **“Levanta el proyecto en el celular por USB”** | Verifico el celular, backend, `adb reverse`, instalo los 3 APK y abro las apps |
| **“Levanta el proyecto en el celular por Wi-Fi, IP 192.168.18.50”** | Conecto por ADB inalámbrico, creo el reverse, instalo y abro |
| **“Solo repara la conexión del celular”** | Ejecuto solo `adb reverse` y verifico el backend |
| **“Reinstala las apps en el celular”** | Instalo los 3 APK sin tocar la base de datos |
| **“Abre solo CLIENTE”** (o ADMIN/REPARTIDOR) | Abro únicamente esa app |
| **“Compila y deja listo para que yo pulse Run”** | Compilo los APK, dejo el reverse listo y no abro nada |

Para el modo Wi-Fi dime también si ya emparejaste el celular; si es la primera vez, necesitas
conectarlo por USB una vez para ejecutar `adb tcpip 5555`.

---

## 10. Credenciales de prueba

| Rol | Correo | Clave |
| --- | --- | --- |
| Dueño | `admin@crocanti.com` | `admin123` |
| Cajero | `cajero@crocanti.com` | `cajero123` |
| Cocina | `cocina@crocanti.com` | `cocina123` |
| Cliente | `ronald@crocanti.com` | `123456` |
| Repartidor | `repartidor@crocanti.pe` | `repartidor123` |

Códigos de invitación: `CROCANTI-ADMIN` y `CROCANTI-REPARTIDOR`.

---

## 11. Problemas frecuentes

| Síntoma | Solución |
| --- | --- |
| `adb devices` no muestra nada | Otro cable/puerto, activar depuración USB, aceptar el aviso RSA, `adb kill-server` y `adb start-server` |
| Aparece `unauthorized` | Acepta el diálogo en el celular o revoca autorizaciones USB y reconecta |
| `more than one device/emulator` | Usa `-s SERIAL` o apaga el emulador |
| La app dice “Modo Offline” | Backend apagado, `adb reverse` perdido o sesión sin token; verifica health y reverse, y vuelve a iniciar sesión |
| El reverse desaparece | Se reinició el celular, el emulador o el servidor ADB; ejecuta `REPARAR_CONEXION.cmd` |
| Celular por Wi-Fi no conecta | Misma red, IP correcta, `adb tcpip 5555` o emparejamiento Android 11+ |
| Red local directa falla | Falta `ACCESS_LOCAL_NETWORK`, firewall o la red bloquea la comunicación entre dispositivos |
| La app no ve Neon | Es normal: solo el backend habla con Neon. Revisa el backend y `/api/health` |

---

## 12. Archivos útiles

| Archivo | Uso |
| --- | --- |
| `INICIAR_LAPTOP.cmd` | Arranque diario en PC/emulador |
| `LEVANTAR_PROYECTO.cmd` | Backend + instalación + apertura en un dispositivo |
| `REPARAR_CONEXION.cmd` | Reconstruir el puente `adb reverse` |
| `CONECTAR_CELULAR_USB.cmd` | Celular físico por USB |
| `CONECTAR_CELULAR_WIFI.cmd` | Celular físico por Wi-Fi ADB |
| `crocanti-backend/` | API y conexión a Neon |
| `APKS/` | APK debug de las tres apps |
