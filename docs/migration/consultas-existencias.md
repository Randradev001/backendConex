# Consultas de existencias operacionales

Fecha de revisión: 2026-12-07

Estado: implementado y verificado contra SQL Server local.

## Alcance

Se migraron tres consultas GX8 de solo lectura como listados operacionales independientes:

| Consulta | Objeto GX8 | Permiso | Ruta React |
|---|---|---|---|
| Cajas procesadas sin inspección | `InfoExp`, opción S/I | `100/10/11` (`winfoexp`) | `/consultas/cajas-procesadas` |
| Cajas inspeccionadas sin despacho | `ExisINS` | `100/10/20` (`wexisins`) | `/consultas/cajas-inspeccionadas` |
| Existencia de pallets | `ExisSAG` + `GenExis_SAG` | `100/10/21` (`wexissag`) | `/consultas/existencia-pallets` |

Las tres usan empresa de la sesión y la temporada activa. Fechas, especie, destino cuando corresponde y búsqueda se aplican en SQL. Los intervalos de fecha son abiertos y se validan solamente cuando ambos extremos están informados.

El menú se publica con `database/20261207_consultas_existencias_menu.sql`. `PROGRAM.ProgNomGX` guarda directamente cada ruta React y `ASIGSIST`, `ASIG` y `ASIGPROG` determinan su visibilidad; no existen entradas estáticas para estas consultas en `authorizedMenu.jsx`. El script asigna las tres opciones únicamente a usuarios que ya pertenecen al módulo histórico `100/10`.

## Reglas conservadas

### Procesados sin inspección

Lee `FOLIOSPROC`/`FOLIOSPROC1`, exige `FPDisponible=1` y `FP2Cajas>0`, y muestra folio, fecha, especie, variedad, calibre, cajas y kilos. Equivale a la rama `OPSI` de `InfoExp`.

### Inspeccionados sin despacho

Lee `SOLICITUDES1/2/3`, exige solicitud aprobada (`SolEstado=1`), folio no despachado (`Sol2Dispo=0`) y cantidades disponibles positivas (`Sol2CajasDes` y `Sol3CajasDes`). Incluye solicitud, folio, destino, especie, variedad, calibre, cajas y kilos disponibles.

### Existencia de pallets

Reconstruye el libro de movimientos de `GenExis_SAG`:

- inspecciones e interplanta como entradas;
- despachos SAG de origen como salidas;
- repaletizajes negativos como salida de cajas;
- anulaciones como salida de pallet y cajas.

El saldo por especie se calcula desde el comienzo de la temporada, aunque la tabla muestre un intervalo posterior, para no reiniciar artificialmente la existencia al limpiar o mover `Desde`.

## Exportaciones

Cada consulta genera XLSX real con ExcelJS y PDF real con PDFKit en backend. Ambos usan el mismo conjunto filtrado completo del listado, incluyen temporada, intervalo, cantidad de registros y excluyen acciones. React obtiene el PDF como `blob`, lo muestra en un diálogo con `iframe`, permite descargarlo y revoca la URL al cerrar.

## Verificación

- Consultas de solo lectura ejecutadas sobre empresa 1 y temporada activa local.
- Migración de menú aplicada en la base local: seis usuarios del módulo `100/10` quedaron asignados a las tres consultas.
- `processed`: 24 detalles encontrados en el contexto local.
- `inspected`: consulta válida, sin filas disponibles en la temporada activa local.
- `pallets`: 277 movimientos encontrados en el contexto local.
- Generación representativa de XLSX y PDF completada.
- 55 pruebas dirigidas aprobadas: 4 nuevas de consultas y 51 existentes de Folios Procesados e Inspecciones.
- ESLint dirigido del frontend sin errores ni advertencias en los archivos nuevos.
- El build Vite no pudo iniciarse porque el binario local `@rollup/rollup-darwin-arm64` tiene una firma macOS incompatible entre equipos; el fallo ocurre al cargar Rollup antes de compilar la aplicación.
