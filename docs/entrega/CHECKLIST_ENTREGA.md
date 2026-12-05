# Checklist de entrega · Semana 16

Estado al **04/12/2026**. Rúbrica: **20 puntos + 2 opcionales**.

---

## 1. Veredicto

**14/20 asegurados.** Demo y explicación dependen del ensayo; el opcional está
casi completo. El código y los datos ya están listos; lo que queda es evidencia
visual y práctica.

| Criterio | Pts | Estado | Detalle |
| --- | ---: | --- | --- |
| App Cliente | 4 | ✅ | Flujo completo, MVVM, Room, Retrofit, QR y seguimiento. APK compilado. |
| App Admin / Empleado | 4 | ✅ | Roles, CRUD, bandeja, foto y producción offline con Room + cola. APK compilado. |
| API REST | 4 | ✅ | JWT, roles, estados, 94 pruebas, Render `200` y Postman 14/28/0. |
| GitHub | 2 | ✅ | 4 repos con README, commits y push; sin claves. |
| Demo | 3 | ⚠️ | Ciclo completo probado contra Render. Falta ensayar en celular. |
| Explicación técnica | 3 | ⚠️ | Guion en `GUION_DEMO.md`; falta practicarlo. |
| Opcional ML + Power BI | +2 | ✅/⚠️ | 3 años en la rama `historico`; Power BI y Colab ya conectados y comparados. Falta guardar `.pbix` y capturas. |

---

## 2. Lo que ya está listo

### Datos

- **Rama operativa (`main`, `neondb`, Render):** 18 pedidos reales.
- **Rama histórica (`historico`, `neondb`):** 37.440 pedidos
  (37.422 simulados + 18 reales), 98.186 líneas, 37.435 pagos, 98.155 eventos,
  37.434 ETA y 1 simulación (id 3).
- **Idempotencia comprobada:** la carga se ejecutó dos veces y no cambió ningún
  conteo; duplicados en `uuid_operation` y detalle = 0.
- **Aislamiento:** Render y las apps siguen en `main`; la rama histórica no
  afecta la operación.

### Ciclo completo real

- Pedido **#74884**, estado **ENTREGADO_PAGADO**, total **S/ 23,00**.
- Cliente nuevo → cocina → repartidor → evidencia → QR → calificación.
- Caja y analítica del día: 1 pedido, S/ 23,00.

### Apps Android

- Las tres compilan con:

```powershell
.\COMPILAR_DEMO.cmd
```

- APK actualizados en `APKS/` y `APKS/Crocanti-Apps.zip`.
- Tests Android:
  - CLIENTE: en verde.
  - ADMIN: en verde.
  - REPARTIDOR: en verde.
- Guía de ensayo: `DEMO_ANDROID_STUDIO.md`.

---

## 3. Lo que falta

### 3.1 Power BI y Colab

Ahora deben apuntar a la rama histórica. Host:

```text
ep-odd-frog-b4k9k52z-pooler.c-6.us-east-2.aws.neon.tech
```

- Base: `neondb`
- Usuario y contraseña: los mismos
- SSL: `require`

En Power BI: **Transformar datos → Configuración de origen de datos → Cambiar
origen** y actualizar. En Colab, cambiar el `host` y volver a ejecutar.

### 3.2 Evidencia de Power BI

- Guardar `E:\PowerBI\crocanti_operaciones.pbix`.
- Guardar las 6 capturas en `E:\PowerBI\capturas\`.
- Copiar a la carpeta del proyecto:

```powershell
Copy-Item E:\PowerBI\crocanti_operaciones.pbix C:\Users\USER\Desktop\CONEXION_NEON\powerbi\ -Force
Copy-Item E:\PowerBI\capturas\*.png C:\Users\USER\Desktop\CONEXION_NEON\powerbi\capturas\ -Force
```

- Agregar las capturas a `EVIDENCIAS.md`.

### 3.3 Ensayo de la demo

1. Abrir las tres apps en Android Studio o instalar los APK.
2. Seguir `GUION_DEMO.md`.
3. Probar producción sin señal en ADMIN.
4. Tener capturas/video de respaldo.
5. Subir todo a Drive.

---

## 4. Checklist final

- [x] Filtro `origen_datos` en el código y en GitHub.
- [x] Rama `historico` creada y cargada con 3 años.
- [x] Idempotencia verificada (dos cargas, cero duplicados).
- [x] Base operativa intacta con 18 pedidos reales.
- [x] Producción offline con Room y cola.
- [x] Rol cocina habilitado para Producción.
- [x] Ciclo completo probado contra Render.
- [x] Las tres apps compilan.
- [x] Tests Android en verde.
- [x] `COMPILAR_DEMO.cmd` y `DEMO_ANDROID_STUDIO.md`.
- [x] Power BI/Colab apuntando a la rama `historico` y comparados.
- [ ] `.pbix` guardado y copiado al proyecto.
- [ ] 6 capturas en `powerbi/capturas/`.
- [ ] Capturas agregadas a `EVIDENCIAS.md`.
- [ ] Demo ensayada en celular/emulador.
- [ ] Archivos subidos a Drive.

---

## 5. Pronóstico

Con el `.pbix`, las capturas y un ensayo completo, el proyecto puede llegar a
**20/20 + el opcional**. Los dos puntos que todavía pueden fallar son la
explicación técnica y la demostración en vivo.
