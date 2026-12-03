# Pruebas Postman · Crocanti Chicken API

Colección para probar la API REST publicada en Render:

```text
https://crocanti-ml-eta-pbi-api-backend.onrender.com
```

## Archivos

- `Crocanti_API.postman_collection.json` → colección de requests y tests.
- `Crocanti_API.postman_environment.example.json` → plantilla de variables, sin credenciales.

## 1. Importar en Postman

1. Abre Postman.
2. **Import** → selecciona los dos archivos `.json`.
3. Elige el environment **Crocanti API - Plantilla**.

## 2. Completar variables

Edita el environment y llena:

| Variable | Uso |
|---|---|
| `baseUrl` | Ya viene con la URL de Render |
| `correoAdmin` / `claveAdmin` | Cuenta de dueño o administrador |
| `correoCliente` / `claveCliente` | Cuenta de cliente |

Las demás variables (`token`, `tokenAdmin`, `pedidoId`, `productoId`, `productoTestId`, `clienteCorreo`) se llenan solas al ejecutar.

> No exportes ni subas el environment con las claves reales. El archivo incluido es solo una plantilla.

## 3. Orden de ejecución

La colección está ordenada para ejecutarse de arriba a abajo:

1. **00 · Salud** → comprueba que Render responde.
2. **01 · Autenticación** → guarda `token` y `tokenAdmin`.
3. **02 · Catálogo** → lista productos, crea, edita y elimina un producto temporal.
4. **03 · Pedido** → crea un pedido, lo consulta y lo pasa a `EN_COCINA`.
5. **04 · Operación** → caja, producción, analítica y simulación de crédito.

## 4. Ejecutar

Pulsa **Run** en la colección y luego **Run Crocanti Chicken API**.

El **Collection Runner** debe terminar sin fallos. Si Render estaba dormido, el primer request puede tardar; configura el timeout en **60 segundos**.

## 5. Tests incluidos

- Health `200` y `ok: true`.
- Login de administrador y cliente.
- Guardado automático de JWT.
- Catálogo con productos.
- CRUD de producto temporal y limpieza.
- Creación de pedido `201`.
- Consulta del pedido.
- Cambio de estado a `EN_COCINA`.
- Caja, producción, analítica y cuota de crédito.

> La colección crea un pedido de prueba y lo deja en `EN_COCINA`; el producto temporal se elimina al final. Si no quieres conservar el pedido, cancélalo desde la app CLIENTE mientras siga en cocina.

### Resultado de la validación

Ejecutada con Newman contra Render:

```text
14 requests
28 assertions
0 fallos
```

## 6. Evidencias para la entrega

Toma capturas de:

- Login con `200` y token.
- Catálogo con `200`.
- Pedido creado con `201`.
- Cambio de estado con `200`.
- Runner con todas las pruebas en verde.

Guárdalas en `docs/capturas/postman/` o en la carpeta de entrega.

## 7. Seguridad

- No guardes correos/claves reales en la colección.
- No subas un environment exportado con credenciales.
- El JWT se guarda en variables de Postman, no en el repositorio.
- La colección solo usa datos de prueba.

## 8. Opcional: Newman

Si tienes Node.js:

```powershell
npx newman run Crocanti_API.postman_collection.json `
  -e Crocanti_API.postman_environment.json
```

El environment de Newman debe ser tu copia local con credenciales; no lo subas.
