# Crocanti Chicken · Backend + CRM

API REST para el sistema **Crocanti Chicken**: pedidos, catálogo, pagos QR,
repartidores, caja, crédito, producción, ETA y analítica. Incluye un **CRM web**
servido por el mismo backend.

## Arquitectura

```text
CLIENTE ─┐
ADMIN ───┼──► API Express ──► Neon PostgreSQL
REPARTIDOR┘        │
                   ├── JWT + bcrypt + roles
                   ├── POST /api/sync (idempotencia por UUID)
                   ├── Banco Andino (QR)
                   ├── Object Storage (fotos)
                   └── /crm/ (CRM web)
```

Componentes:

- `app.js` → rutas, validaciones y transacciones.
- `seguridad.js` → bcrypt, JWT y middleware de roles.
- `sync.js` → motor de sincronización idempotente.
- `nucleo_banco.js` → simulación del Banco Andino para pagos QR.
- `almacenamiento.js` → S3 / respaldo local de evidencias.
- `ml/` → modelo ETA y producción sugerida.
- `crm/` → CRM web estático servido en `/crm/`.
- `sql/` → migraciones `001` a `013`.
- `test/` → pruebas con `node:test`.

### CRM web

El CRM usa la misma API y el mismo JWT:

- `/crm/` → login y aplicación.
- Dashboard, pedidos, cocina, clientes, productos, promociones,
  repartidores, caja, producción, crédito y reseñas.
- Sin CORS: se sirve desde el mismo origen que la API.

## Requisitos

- Node.js 18 o superior.
- Cuenta y base de datos en Neon PostgreSQL.
- Variables de entorno configuradas (ver `.env.example`).

## Cómo ejecutar

```powershell
git clone https://github.com/46855344-ux/crocanti_ML_ETA_PBI.git
cd crocanti_ML_ETA_PBI
npm.cmd install
Copy-Item .env.example .env
```

Edita `.env` con tus valores. **No subas `.env` al repositorio.**

Variables principales:

```dotenv
DATABASE_URL=postgresql://USUARIO:CLAVE@HOST/neondb?sslmode=require
PORT=3000
JWT_SECRET=UNA_CADENA_LARGA_Y_ALEATORIA
JWT_EXPIRA=30d
ADMIN_INVITE_CODE=TU_CODIGO_ADMIN
REPARTIDOR_INVITE_CODE=TU_CODIGO_REPARTIDOR
COMITE_CREDITO_TOKEN=TU_TOKEN_COMITE
```

Object Storage es opcional; si no se configura, las fotos se guardan en
`uploads/`.

### Base de datos

El backend **no crea tablas al arrancar**. Aplica los scripts de `sql/` en
orden en el SQL Editor de Neon, o con:

```powershell
npm.cmd run aplicar-sql -- sql/001_sync_neon.sql
# ... hasta sql/015_datos_simulados.sql
```

### Arranque

```powershell
npm.cmd start
```

- API: `http://localhost:3000`
- Health: `http://localhost:3000/api/health`
- CRM: `http://localhost:3000/crm/`

### Pruebas

```powershell
npm.cmd test
```

Resultado actual: **94 pruebas en verde** con `node:test`.

### Pruebas en Postman

La colección está en [`postman/`](postman/README.md):

- `Crocanti_API.postman_collection.json`
- `Crocanti_API.postman_environment.example.json`

Incluye health, login de dueño y cliente, catálogo, CRUD de producto temporal,
creación de pedido, cambio de estado, caja, producción, analítica y simulación
de crédito. No contiene credenciales reales.

### Histórico simulado de 3 años

Para demos y Power BI se puede generar y cargar un histórico sintético. Todos
los pedidos quedan con `origen_datos = 'SIMULADO'` y la API los oculta por
defecto (`GET /api/pedidos` devuelve solo `REAL`).

```powershell
npm.cmd run generar-historico
npm.cmd run cargar-historico                  # valida sin escribir
npm.cmd run cargar-historico -- --cargar
npm.cmd run verificar-historico
npm.cmd run cargar-historico -- --borrar 1
```

### Ciclo completo de venta

Para demostrar el flujo real de punta a punta contra Render:

```powershell
npm.cmd run simular-ciclo
```

El script registra un cliente, crea un pedido, lo pasa por cocina, asigna
repartidor, registra la entrega con foto, confirma el QR y califica. No usa
datos simulados: crea un pedido real y lo deja visible en ADMIN, caja,
analítica, Neon, Power BI y Colab.

### Base histórica separada (sin tocar Render)

Si no quieres desplegar el filtro en Render, deja la base operativa `neondb`
solo con pedidos reales y crea otra base para los 3 años:

1. En Neon SQL Editor:
   ```sql
   CREATE DATABASE crocanti_historico;
   ```
2. Copia la cadena de conexión de esa base y agrégala a `.env`:
   ```env
   DATABASE_URL_HISTORICO=postgresql://.../crocanti_historico?sslmode=require
   ```
3. Aplica el esquema:
   ```powershell
   npm.cmd run preparar-historico
   ```
4. Carga los 3 años en esa base:
   ```powershell
   npm.cmd run cargar-historico -- --cargar --historico
   ```
5. Conecta Power BI y Colab a `crocanti_historico`.
6. Render sigue usando `DATABASE_URL` (`neondb`) y no se toca.

La base histórica es una foto: los pedidos reales nuevos del ciclo completo
quedan en `neondb` y no aparecen automáticamente en `crocanti_historico`. Para
un tablero único, usa dos fuentes en Power BI o combina las consultas.

## Documentación de entrega

La documentación completa, el informe de Power BI y el Excel de 3 años están
en [`docs/`](docs/README.md).

## Endpoints principales

| Método | Ruta | Rol |
| --- | --- | --- |
| POST | `/api/auth/login` | público |
| POST | `/api/auth/register` | público / código de staff |
| GET | `/api/productos` | público |
| POST/PUT/DELETE | `/api/productos/:id` | dueño |
| GET | `/api/promociones` | público |
| POST/PUT/DELETE | `/api/promociones/:id` | dueño |
| POST | `/api/pedidos` | cliente / cajero / dueño |
| GET | `/api/pedidos` | cliente / admin / repartidor |
| PUT | `/api/pedidos/:id/estado` | cocina / dueño / repartidor |
| PUT | `/api/pedidos/:id/asignar` | cajero / dueño |
| POST | `/api/pagos/qr` | cajero / dueño / repartidor |
| GET | `/api/caja/cierre` | cajero / dueño |
| POST | `/api/caja/cerrar` | cajero / dueño |
| GET | `/api/analitica/tablero` | dueño |
| GET | `/api/produccion/sugerida` | cocina / dueño |
| GET | `/api/pedidos/:id/eta` | cliente / admin / repartidor |

Las rutas protegidas esperan:

```text
Authorization: Bearer <token>
```

## Capturas del CRM

Dashboard operativo:

![Dashboard del CRM](docs/capturas/crm_dashboard.jpg)

Caja y conciliación:

![Caja del CRM](docs/capturas/crm_caja.jpg)

Producción sugerida:

![Producción del CRM](docs/capturas/crm_produccion.jpg)

Vista del CRM en producción:

![CRM funcionando](docs/capturas/crm_funcionando.jpg)

## Estructura

```text
crocanti-backend/
├── app.js
├── seguridad.js
├── sync.js
├── nucleo_banco.js
├── almacenamiento.js
├── crm/                 # CRM web
├── ml/                  # ETA y producción
├── scripts/             # seed, exportaciones, utilidades
├── sql/                 # migraciones
└── test/                # pruebas
```

## Seguridad

- `.env`, `node_modules`, `uploads`, logs, keystores y claves no se versionan.
- Las contraseñas se almacenan con bcrypt.
- Los permisos se validan en el servidor.
- Los UUID de sincronización evitan duplicados.
- El CRM usa `sessionStorage` para el JWT y se sirve desde el mismo origen.

## Repositorios relacionados

- [CLIENTE](https://github.com/46855344-ux/WallpaCrocante_Cliente)
- [ADMIN](https://github.com/46855344-ux/S8_ADMIN)
- [REPARTIDOR](https://github.com/46855344-ux/REPARTIDOR_APP)
