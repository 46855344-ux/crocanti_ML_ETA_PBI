# Guion de demo · 15 minutos

Objetivo: mostrar el flujo completo **CLIENTE → ADMIN → REPARTIDOR**, el modo
offline y la parte técnica, contra el backend de Render.

> Estado de la base para la demo: **17 pedidos reales**, sin pedidos
> simulados. Los 3 años de datos están en el Excel/CSV para Power BI.

---

## Antes de empezar (5 minutos antes)

- [ ] Abrir Render y esperar `200`:
      `https://crocanti-ml-eta-pbi-api-backend.onrender.com/api/health`
- [ ] Tener instalados los 3 APK de `APKS/` en el celular.
- [ ] Verificar que el celular tiene datos o Wi-Fi.
- [ ] Iniciar sesión una vez en cada app para confirmar las cuentas demo.
- [ ] Cerrar notificaciones y apps en segundo plano.
- [ ] Tener abiertas las capturas de respaldo en el celular o laptop.
- [ ] No mostrar contraseñas, tokens ni la URL de la base de datos.
- [ ] Tener Power BI Desktop abierto con el `.pbix` (si ya está construido).

---

## 0. Introducción (0–2 min)

Explicar en una frase:

> “Crocanti Chicken tiene tres apps Android, una API REST con JWT en Render,
> PostgreSQL en Neon y un módulo de ML/Power BI. El flujo principal es pedido
> online, cocina, reparto y entrega con evidencia.”

Mencionar los repos:

- CLIENTE: `WallpaCrocante_Cliente`
- ADMIN: `S8_ADMIN`
- REPARTIDOR: `REPARTIDOR_APP`
- API/ML: `crocanti_ML_ETA_PBI`

---

## 1. App CLIENTE (2–6 min)

1. Abrir CLIENTE.
2. Registrarse o iniciar sesión con una cuenta de cliente.
3. Mostrar catálogo, categorías y promociones.
4. Agregar productos al carrito y cambiar cantidades.
5. Elegir **DELIVERY** (dirección dentro de 5 km) o **RECOJO**.
6. Confirmar el pedido y mostrar el total.
7. Generar el **pago QR** y confirmar el abono.
8. Abrir **Seguimiento**: estado, ETA y mapa.

> Punto clave: el pedido se guarda primero en Room con un `uuidOperation`; si
> se corta la red, se reintenta con el mismo UUID y no se duplica.

---

## 2. App ADMIN · rol cocina (6–9 min)

1. Abrir ADMIN e iniciar sesión con el rol **cocina**.
2. Entrar a **Pedidos / Cocina**.
3. Mostrar el pedido recién creado en la columna **Recibido**.
4. Pasarlo a **En cocina** y luego a **Listo**.
5. Mostrar la alerta de tiempo de cocina.
6. Cerrar sesión y entrar con **cajero/dueño**.
7. Asignar un repartidor disponible y mostrar la agrupación de salidas.

### Demostración offline de producción (la más importante)

1. En ADMIN, entrar a **Producción** con el rol cocina.
2. Mostrar que carga la sugerencia ML-01 por franja.
3. Activar **modo avión**.
4. Volver a entrar o refrescar Producción: debe mostrarse la última copia
   guardada y el aviso “Sin conexión”.
5. Registrar `Preparé` y `Sobró` en una franja.
6. Desactivar el modo avión y refrescar.
7. Mostrar que la operación se envió y la producción se actualizó.

> Esto cubre “Empleado: producción sin señal”. La caché está en Room
> (`produccion_cache`) y la cola en `produccion_pendientes`.

---

## 3. App REPARTIDOR (9–12 min)

1. Abrir REPARTIDOR e iniciar sesión.
2. Activar turno y compartir ubicación.
3. Ver el pedido asignado.
4. Abrir la ruta en el mapa.
5. Marcar **EN_CAMINO**.
6. Marcar **ENTREGADO** y subir la foto de evidencia.
7. Confirmar el cobro (si corresponde).

---

## 4. Cierre del flujo (12–14 min)

1. Volver a CLIENTE y mostrar el pedido **ENTREGADO**.
2. Calificar con estrellas.
3. Mostrar el historial.
4. En ADMIN, mostrar el pedido cerrado y la caja del día.

---

## 5. Explicación técnica (14–15 min)

Cada integrante explica su parte en 2–3 minutos:

### Integrante 1 · CLIENTE

- MVVM: `ui/screens` → `viewmodel` → `repository` → Room/Retrofit.
- Offline-first: pedido en Room + `operaciones_pendientes` + `SyncWorker`.
- Idempotencia: mismo `uuidOperation` al reintentar.
- Pago QR y seguimiento.

### Integrante 2 · ADMIN

- Roles: dueño, cajero, cocina.
- CRUD de productos y promociones con cola offline.
- Producción offline: `produccion_cache`, `produccion_pendientes` y reintento.
- Foto de producto con Photo Picker.

### Integrante 3 · API REST

- Express + Neon PostgreSQL.
- JWT, bcrypt y middleware de roles.
- Reglas de estado y respuestas `409` para conflictos.
- `POST /api/sync` idempotente.
- Render + Postman (14 requests / 28 assertions).

### Integrante 4 · ML y Power BI

- 5 modelos: ETA, demanda, ventas, churn y crédito.
- Métricas: ETA MAE 4,70 min, churn AUC 0,859, crédito AUC 0,954.
- 3 años de datos simulados en Excel/CSV.
- Tablero: Resumen Ejecutivo, Productos, Delivery, ETA, Producción y Modelos ML.

---

## Plan de respaldo

Si falla la red o Render:

1. No reinicies la demo desde cero.
2. Muestra las capturas de `EVIDENCIAS.md` y `powerbi/capturas/`.
3. Muestra el video grabado de la demo.
4. Explica el código y los tests (`npm test`: 94 en verde).
5. Si el pedido no aparece, verifica que el celular esté contra Render y que
   hayas iniciado sesión con el rol correcto.

## Frases de cierre

- “La app funciona online y offline; el reintento conserva el mismo UUID.”
- “Los permisos se validan en el backend, no solo en la UI.”
- “El histórico de 3 años es sintético y está marcado para no mezclarse con la
  operación real.”
- “El tablero Power BI se alimenta de las vistas y CSV del backend.”
