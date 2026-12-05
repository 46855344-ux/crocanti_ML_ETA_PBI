# Documentación de entrega · Crocanti Chicken

Este directorio reúne la documentación y los artefactos que no viven dentro
del código de la API.

## Repositorios

| Componente | Repositorio |
| --- | --- |
| App CLIENTE | `WallpaCrocante_Cliente` |
| App ADMIN | `S8_ADMIN` |
| App REPARTIDOR | `REPARTIDOR_APP` |
| API + ML + Power BI | `crocanti_ML_ETA_PBI` |

## Contenido

### `entrega/`

- `README_PROYECTO.md` — visión general del sistema.
- `DOCUMENTO_TECNICO.md` — arquitectura, tablas, endpoints y operación.
- `EVIDENCIAS.md` — capturas y pruebas del flujo offline.
- `CHECKLIST_ENTREGA.md` — estado contra la rúbrica de la Semana 16.
- `GUION_DEMO.md` — guion de la demo de 15 minutos.
- `DEMO_ANDROID_STUDIO.md` — cómo abrir y compilar las tres apps.
- `README_CAMBIOS.md` — historial de cambios.
- `CONEXIONES_PRUEBA.md` y `SINCRONIZACION_MANUAL.md` — pruebas manuales.

### `powerbi/`

- `README.md`, `PASO_A_PASO.md`, `EMPIEZA_AQUI.md` — guía del tablero.
- `medidas_dax.txt` — medidas listas para copiar.
- `tema_crocanti.json` — tema visual.
- `carga_csv.pq` y `carga_csv_consultas.txt` — carga rápida de CSV.
- `crocanti_operaciones.pbix` — informe de Power BI.
- `datos/Crocanti_Historico_3Anios.xlsx` — 3 años de datos sintéticos.
- `datos/simulacion_metadata.json` — semilla y conteos.

## Notas

- Los documentos son una copia de la raíz del proyecto; algunos enlaces
  relativos a `CLIENTE/`, `ADMIN/`, `REPARTIDOR/` o `powerbi/` apuntan al
  proyecto completo, no a este repositorio.
- No se incluyen `.env`, `local.properties`, keystores ni claves.
- Las contraseñas demo y los códigos de invitación no se publican en este
  repositorio; se comparten por el canal privado del equipo.
- El `.pbix` y el Excel contienen datos sintéticos, no información personal.
- Las capturas de Power BI están en `docs/powerbi/capturas/`: 6 PNG generados
  desde el PDF. Falta `03_delivery.png` porque esa página no está en el PDF.
- Los datos de 3 años son sintéticos y están marcados con
  `origen_datos = 'SIMULADO'` en la rama `historico` de Neon.
