# Estado vigente de la migracion CONEX

## Consultas de existencias operacionales — 2026-12-07

`InfoExp`, `ExisINS` y `ExisSAG` están disponibles como tres listados de solo lectura en `/consultas/cajas-procesadas`, `/consultas/cajas-inspeccionadas` y `/consultas/existencia-pallets`, protegidos respectivamente por `100/10/11`, `100/10/20` y `100/10/21`. Conservan empresa de sesión, temporada activa y reglas GX para folios procesados sin inspección, inspeccionados sin despacho y movimientos de existencia SAG. Cada pantalla tiene filtros automáticos con intervalos abiertos, indicadores, paginación de servidor, búsqueda y exportaciones XLSX/PDF completas del backend. El PDF se previsualiza en modal y se descarga explícitamente. El menú proviene de `PROGRAM` y `ASIG*`: la migración `database/20261207_consultas_existencias_menu.sql` guarda rutas web directas en `ProgNomGX` y no requiere opciones fijas en React. Evidencia: [consultas-existencias.md](consultas-existencias.md).

## Packing List: Excel detalle — 2026-12-07

El datalist de Packing List ofrece Excel detalle por fila para los tipos 1 a 3. El XLSX se genera en backend con la misma fuente y contenido de `Packing01`: cabecera, datos logísticos y líneas de cajas ordenadas por pallet/folio. Cada folio queda separado por su fila `Total pallet` y el informe termina con el total general. La acción de tipo 4 permanece deshabilitada. Evidencia: [packing-list.md](packing-list.md).

## Informe de ingreso de recepciones — 2026-12-01

La lista y el comprobante individual muestran calidad vigente por lote cuando existe. El comprobante agrega gráficos de kilos brutos por lote, variedad y envase; el PDF individual se previsualiza en modal. El informe general imprimible consolida todas las recepciones que cumplen los filtros activos con tabla y los mismos tres gráficos.

## Menú de seguridad y descripción de módulos — 2026-11-30

El menú autorizado obtiene la descripción del módulo desde `MODULOS.ModDes`.
`ASIG` conserva solamente las claves de asignación vigentes y no requiere una
columna física `AsigDes`; la consulta dejó de referenciarla para ser compatible
con el esquema CONEX documentado y evitar el error SQL 207 durante el login.

## Despachos SAG: comuna y número impreso de inspección — 2026-11-27

Al asociar un folio de inspección a un despacho de origen, `DESORIGEN2.Dor2ComP`
guarda la descripción de `PRODUCTORES.ProdComuna` (resolviendo sus identificadores
numéricos del catálogo chileno) y `DESORIGEN1.Dor1Nsol` guarda
`SOLICITUDES1.SolnumI`, el número impreso. `SOLICITUDES2.SolNum` sigue siendo la
clave interna para consultar los detalles y actualizar la disponibilidad del
folio. Al quitar o anular se resuelve esa clave desde el folio y el número
guardado, aceptando también las filas antiguas que conservan el `SolNum` interno.
El PDF y el detalle muestran `SolnumI` para esas filas antiguas y convierten
las comunas numéricas a su descripción al leerlas. Los tipos USDA conservan su
uso de `Dor1Nsol` como `PUSNum`.

## Guardado de órdenes sin detalles — 2026-11-24

En `/ordenes-proceso/operacion`, editar una orden permite guardar tras retirar
todos sus lotes. Los botones se habilitan al cargar la cabecera y se bloquean
durante el guardado. El backend acepta `lots: []`, conserva productor y especie,
elimina los detalles y la salida `90/90` asociada, y deja envases y kilos en
cero transaccionalmente. Crear sigue exigiendo un lote y editar sigue limitado
al estado Ingresada. No se aceptan solicitudes sin una lista explícita de lotes.

Verificación: 285 pruebas backend aprobadas, ESLint dirigido sin errores y
build frontend aprobado. `node scripts/verify-orden-proceso-detalle-vacio.js
1 2017-2018 6` confirmó el guardado usando tablas temporales con la estructura
y una copia de la orden local; no se modificó la orden real.

## Actualización de roles — 2026-11-24

`Actualizar rol` (`ActuRol16`) reconstruye los permisos de todos los usuarios
registrados para ese rol en `URolesPorUser`, en cada empresa asignada con
`GECODEMP>0`. Elimina sus filas de `ASIGPROG1`, `ASIGPROG`, `ASIG` y `ASIGSIST`,
y carga únicamente los programas de la plantilla del rol (`GECODEMP=0`),
derivando sistemas y módulos y copiando sus acciones históricas compatibles.
Los accesos adicionales y los de otros roles también se reemplazan. Una
plantilla vacía deja al usuario sin permisos. La operación es serializable y
un fallo revierte los cambios de todos los usuarios.

`Guardar programas` conserva la edición de la plantilla como operación
separada; la aplicación ocurre con `Actualizar rol`. La reaplicación desde la
ficha de un usuario se limita a ese usuario en la empresa de sesión. React
informa el reemplazo en la confirmación y renueva el menú de sesión al terminar.
El menú continúa leyendo las asignaciones físicas del usuario, con
`ProgTipo=1`; los permisos `ProgTipo=0` también se copian, pero no se muestran.

Verificación: 279 pruebas backend aprobadas y cuatro escenarios SQL reales en
tablas temporales mediante `node scripts/verify-role-permissions.js`, incluyendo
aislamiento de usuarios/empresas, plantilla vacía y rollback total ante un fallo.
La verificación no modifica permisos reales. Build frontend aprobado y ESLint
dirigido sin errores; persisten los avisos de formato CRLF preexistentes.

## Cambio de estado de órdenes de proceso — 2026-11-24

El procedimiento GX8 `CamEstProc` está disponible como pantalla React en
`/ordenes-proceso/cambio-estado`, con menú `110/2/3`. Consulta el N° de orden
en la temporada activa, muestra el estado vigente y permite seleccionar el
nuevo valor de `ORDPROC.OrdpEstado`. La ruta backend usa exclusivamente la
asignación del programa al menú del usuario y la actualización serializable
modifica solo `OrdpEstado`. La migración del catálogo de programa es
`database/20261124_ordenes_proceso_cambio_estado_menu.sql`; la asignación debe
existir directamente para cada usuario en `ASIGSIST`, `ASIG` y `ASIGPROG`.

El catálogo local `CONEX` tenía `110/2/3` como `ProgTipo=0`; se corrigió a
`1` (Usuario). La consulta real del menú confirmó la opción para `MANDRADE`,
`AANDRADE` y `DANNY` en empresa 1. Los programas de tipo 0 siguen fuera del menú.

El menú de CONEX se arma desde las asignaciones directas completas del usuario
en `ASIGSIST`, `ASIG` y `ASIGPROG`; no toma programas desde roles.

## Impresión masiva por USB — 2026-12-17

En **Impresoras por línea → Impresión masiva**, el operador selecciona una
etiqueta vigente, la especie, la variedad, el calibre y la cantidad. El
formulario pide directamente los datos adicionales que usa el diseño y muestra
su vista previa al completarlos. También se puede abrir desde **Accesos
directos → Post producción**. Las etiquetas con código de caja usan
el correlativo `ETILIN` y los segmentos de máquina, línea y operario en cero. El
navegador envía hasta 25 etiquetas por lote a la Zebra USB configurada con
Browser Print y espera a que su cola quede libre. La pantalla muestra el
avance y permite detener el envío entre lotes. Se usa el programa existente
`100/6/12`. Ver [detalle](impresion-etiquetas-worker.md#impresión-masiva-por-usb).

## Etiquetas operacionales — 2026-11-24

En la impresión automática por línea, la fecha impresa se obtiene de `ORDPROC.OrdpFecha`, no de la
recepción. El diseñador versionado permite volver al layout predeterminado
recuperado del XPZ antes de guardar y ofrece un selector de datos dinámicos en
los textos. `Township` se vincula a `PRODUCTORES.ProdComuna` del productor de la
orden y `Province` a `PRODUCTORES.ProdProvincia`.
La fecha de proceso se guarda como fecha civil local, sin el retroceso de un día
que producía el parseo UTC. Productores permite buscar y asignar directamente
una comuna del catálogo `COMUNAS`.

## Runtime Node 24 — 2026-11-20

El backend fija Node 24.22.3, su imagen Docker usa Alpine 3.24 con instalación
reproducible y Puppeteer acepta una ruta de Chrome configurada para Windows.
Las 259 pruebas backend, el build frontend y la imagen Docker con Chromium
pasaron con Node 24. El despliegue productivo aún requiere verificar los servicios web/impresión en
el destino. Ver [migración Node 24](../deployment/node24-migration.md).

## Contexto operacional de temporada — 2026-11-20

Recepcion de fruta, ingreso manual, controles de calidad y dashboard de calidad
usan internamente la unica temporada activa de la empresa autenticada. Las
pantallas ya no muestran selector ni columna de temporada. El backend no confia
en `TempCod` del cliente para listar o crear y rechaza mutaciones historicas.
Crear o activar una temporada desactiva las anteriores dentro de la misma
transaccion, evitando multiples temporadas activas por empresa.

## Origen de campos de etiquetas — 2026-11-18

El diseñador incorpora la pestaña `Origen de campos`, con búsqueda por contenido,
tag o tabla, distinción de texto fijo/dinámico/mixto/gráfico y acceso al elemento
en Diseño. El backend describe las fuentes y reglas de los tags del worker,
incluidos comuna y provincia del productor de la orden activa; los textos fijos
como CSE y la ubicación de packing se identifican por su contenido guardado,
sin atribuirles una consulta a maestros. Se analiza el documento abierto con
cambios sin guardar y se valida la etiqueta/versión en la empresa de sesión,
bajo el permiso existente `110/1/1`. No consulta valores productivos ni reserva
correlativos. Ver [detalle](etiquetas-editor-zpl.md).

## Guías por pasos y edición de packing — 2026-11-13

El formulario central APERP usa cuatro pasos para BOD/COM y cinco para EXP,
con fechas nuevas de Chile, carga automática desde packing y revisión explícita
al reemplazar datos. La captura EXP incorpora los campos del documento de
ejemplo y distingue cajas, kilos, pallets y bultos. Guarda antecedentes y
trazabilidad en el complemento JSON y revalida el origen al guardar.
El packing permite editar participantes, puertos, viaje y sellos/termógrafos;
cabecera y extensión se actualizan transaccionalmente. No cambia menú,
autenticación, folios ni stock. Las pruebas aisladas y compilaciones pasan;
la precarga y el guardado/lectura se comprobaron en SQL local, y la
edición packing se ensayó con rollback. El envío internacional sigue pendiente
de homologación. Ver [guías](guias-origen-conex.md) y [packing](packing-list.md).

## Sucursal y punto de emisión en guías — 2026-11-12

El formulario de guía central abierto desde CONEX exige Sucursal y Punto de emisión de la empresa APERP homologada. APERP valida la relación activa en servidor y deriva el número local Púlsar; la precarga inicial conserva su automatismo y el borrador debe completarse antes de actualizarse o emitirse.

## Dashboard operacional (2026-11-04)

La opción `Dashboard` de Navigation abre la nueva ruta
`/dashboard/operacional`, sin reemplazar la portada anterior ni los dashboards
existentes. Consolida producción, variedades, despachos, recepción/calidad,
umbrales de 90%, plagas, facturación y stock de envases para la empresa de
sesión y temporada activa. Evidencia: [dashboard-operacional.md](dashboard-operacional.md).

## Acceso directo a Ingreso de Facturas APERP (2026-11-04)

La navegación principal de Conex incorpora `Ingreso Facturas`. El acceso usa
un ticket temporal, de un solo uso y con destino explícito `FACTURACION`;
APERP valida la homologación de empresa, el login activo y el permiso `15/10/5`
antes de crear una sesión propia y abrir `/facturacion/ingreso-documentos`.
La migración aditiva es `database/20261104_acceso_aperp_facturacion.sql`.

## Lista de Precios (2026-10-22)

La pantalla principal ahora lista consignatarios y cuenta calibres con y sin precio vigente por empresa, especie, envase, moneda y fecha. El detalle permite editar precios directamente en la grilla. **Carga masiva Excel** ofrece una plantilla `.xlsx` con dos ejemplos y **Precio masivo** aplica un mismo valor a las presentaciones que coinciden con los filtros. Ambas operaciones validan catálogos y vigencias y guardan en una transacción. La exportación en APERP utiliza `LISTPRECIOSCONSIG`. La lista histórica por cliente sigue disponible en el mismo módulo. [Contrato y migración](lista-precios.md#lista-por-consignatario)

La primera etapa del WorkPanel GX8 `Lprecio` está disponible en
`/facturacion/lista-precios` y `/backendDocker/lista-precios`, protegida por
`100/9/10`. Consulta `LISTPRECIOS` exclusivamente para la empresa de sesión y
presenta cliente, especie, calibre, envase, vigencia, moneda, precio e indicador
Todos. El rango inicial es de 30 días y usa solapamiento de vigencias; admite
intervalos abiertos. Indicadores, filtros, búsqueda, paginación y exportaciones
generales trabajan sobre el mismo conjunto del backend. Desde el 18/12/2026
la vigencia usa la fecha de Chile, la paginación cuenta todo el estado filtrado
y el precio unitario distingue dólar (`US$`) de peso (`$`). La pantalla no muestra
temporada. Agregar, Visualizar y Modificar reutilizan un formulario en diálogo;
la modificación bloquea la clave GX8. Anular reemplaza al borrado físico,
conserva la fila y registra usuario y fecha. El backend valida catálogos,
vigencia, precio positivo y duplicados, y protege Crea 1, Modifica 2 y Anula 3.
La estructura incompleta de los instaladores iniciales se corrigió y la
migración aditiva fue aplicada sobre `CONEX`. Evidencia: [lista-precios.md](lista-precios.md).

Los maestros `MaeForPag`, `MaeClauVenta`, `MaeModVenta` y `MaeViaTran`
alimentan el DTE 110 del formulario de APERP. Para restauraciones locales,
el [script de catálogos de exportación](../../database/20261218_catalogos_exportacion_local.sql)
incorpora códigos faltantes de los Anexos 51 de Aduanas y conserva los registros
existentes. Se verificaron 38 formas de pago, 9 cláusulas, 5 modalidades y
9 vías de transporte en `CONEX` local.

## Packing List (2026-10-20)

Los WorkPanels GX8 `PackingList`, `GenPack` y `DetPackList` tienen una primera
implementación integrada en `/procesos/packing-list`. Lee `PACKLIST`, genera
desde `DESORIGEN` o `DESCLI_FP` con correlativo transaccional y muestra folios
desde las tablas de detalle del origen. `GenPack` solicita solo tipo y documento
de origen; al generar abre la edición para completar cliente, fecha de zarpe y
datos operativos. Las acciones encabezan la grilla y el detalle abre a pantalla
completa con tarjetas para toda la cabecera GX8, nombres de catálogos y líneas.
El listado adoptó el banner operacional y cards responsivas con detalle; debajo
mantiene en una línea búsqueda, rango del último mes y tipo. Las fechas se
muestran `DD/MM/YYYY` y el rango se valida y filtra en backend.
`Generar guía` muestra la guía derivada para confirmación; al aceptar, el puente
autenticado carga nuevamente el packing en APERP, guarda un borrador único en
`ge.Guia`/`ge.GuiaLinea` y abre su edición. La ficha editable sigue el orden de
`PackList`, con los combos de despacho del XPZ, validación de RUT y DUS,
y peso bruto calculado en el alta. Desde el 27-11-2026 el listado y la consulta
ofrecen PDF detalle (`Packing01`) y PDF resumen (`Packing02`), migrados desde
`packing_list.xpz`: detalle por folio, cajas/pallets por especie y resumen por
especie/variedad/envase/categoría/calibre. La API genera PDFs completos desde
`DESORIGEN2`, con empresa de sesión y temporada activa, para tipos 1 a 3.
SQL histórico y paginación verificados; 434 cajas y 2 pallets en el packing 1.
La eliminación, Excel y los reportes específicos de clientes siguen pendientes.
Detalle y verificación: [packing-list.md](packing-list.md).

Ultima actualizacion documental: 2026-10-21.

Los listados de Repaletizaje, Anulaciones, Procesos USDA, Despachos US y Fruta
Comercial fueron homologados el 2026-10-21 al patrón operacional compartido:
banner, indicadores, filtros automáticos con intervalos abiertos, búsqueda en
backend, selector de columnas y exportaciones generales del conjunto filtrado
completo. Los PDF y archivos oficiales por fila conservan su flujo histórico.

La consulta Recepción de fruta fue homologada el 2026-10-23 al mismo patrón,
conservando sus vistas Resumen y Detalle, el selector de temporada histórica,
la paginación de servidor y las exportaciones XLSX/PDF reales del backend. Sus
cards, tabla y diálogos consultan el mismo conjunto filtrado.

Este es el documento de entrada para continuar el proyecto. Describe el estado
observado en el codigo y en `CONEX_MIGRACION`. Antes de trabajar, ejecutar
`git status --short`: esta fotografia puede incluir cambios aun no confirmados
en Git.

## Objetivo y alcance

Se migra CONEX desde GeneXus 8 a:

- React 19 + Vite + Material UI en el frontend;
- Node.js + Express en el backend;
- SQL Server conservando el modelo fisico GX8;
- una sola base operativa durante la validacion.

Rutas activas:

- backend: `C:\Proyectos2025\Conex\backend\backendConex`;
- frontend: `C:\Proyectos2025\Conex\Frontend\conex-frontend`.

No continuar cambios en `C:\Proyectos2025\AS`; fue una copia temporal y quedo
fuera del alcance por decision del usuario.

## Fuentes de verdad

- Exportacion GX8: `C:\Users\andre\Downloads\GXW.xpz`.
- Inventario consolidado: `C:\Proyectos2025\Conex\DocumentacionIA\Inventario_GX8_Conex.xlsx`.
- Inventario versionado: `docs/gx8/inventory/`.
- Exportacion de Seguridad reciente: `C:\paso\APERPSeguridad.xpz`.
- Codigo backend y frontend de las rutas activas.
- Esquema y datos de la base configurada en `SQLSERVER_DATABASE`.

No interpretar el nombre del codigo generado como nombre funcional. Usar el
nombre del objeto GX y documentar su descripcion de negocio.

## Decisiones cerradas

1. Se conserva una sola base SQL Server. Durante la validacion se usa
   `CONEX_MIGRACION`; el renombre final a `CONEX` sigue pendiente.
2. Se conservan nombres fisicos GX8. Solo se agregan columnas o tablas de forma
   aditiva mediante scripts versionados.
3. En negocio se usa `EmpCod`; en tablas de Seguridad se conserva `GECODEMP`.
   Ambos representan la misma empresa de la sesion.
4. El login obtiene la empresa desde `SEGUSUEMP` y `DEFEMP`. React no permite
   cambiar `EmpCod` dentro de un maestro.
5. Los niveles 2 se mantienen dentro de la pantalla cabecera-detalle del padre;
   no son maestros independientes en el menu.
6. `NivSeg` se conserva por compatibilidad. La autorizacion vigente usa
   `ASIGSIST`, `ASIG`, `ASIGPROG`, `ASIGPROG1` y roles.
7. `VA` se retiro. La finalidad de `VA2` se implementa en middleware backend.
8. Las reglas de consulta, validacion, calculo, escritura y autorizacion se
   implementan en Node. React solo presenta y consume la API.
9. El menu se arma desde `SISTEMAS -> MODULOS -> PROGRAM` y permisos efectivos.
10. La marca visual es CONEX-CO, Control de exportacion, con paleta verde. No
    volver a textos, colores o documentacion de Mantis.

En la administracion de Seguridad, los selectores de modulo, programa y accion
se filtran en cascada por sus claves padre. Los codigos de modulo son locales a
cada sistema; por ejemplo, `70/8` y `100/8` son registros distintos y validos.
La interfaz conserva esa clave compuesta y limpia las selecciones descendientes
cuando cambia sistema, modulo o programa.

## Diseñador visual de etiquetas ZPL

Implementado como CRUD visual que reutiliza el programa de Seguridad de
`CONFIGETI`, sin crear un programa independiente:

- React abre `/etiquetas/disenos` desde `wconfigeti`. Presenta una card verde
  por etiqueta con acciones para visualizar, editar, crear una versión, editar
  datos o eliminar. La edición usa `/etiquetas/disenos/:etiCod/:version`.
- El canvas usa React-Konva; Zustand/zundo mantiene el documento JSON y el
  historial; bwip-js representa Code 128 y QR durante la edición.
- Node expone `/backendDocker/etiquetas`, aislado en
  `src/modules/etiquetas/`, y exige el mismo permiso `110/1/1` de
  `wconfigeti`. `EmpCod` y login provienen exclusivamente de la sesión.
- `ETIQUETA` es la cabecera y `ETIQUETAVERSION` guarda cada diseño completo,
  JSON, ZPL y `ROWVERSION`. Una versión por etiqueta puede ser vigente.
- `ETIQUETA.TEtCod` referencia `TIPETI` por `EmpCod + TEtCod`. Crear o editar
  usa un select del catálogo de la empresa; `EtiTipo=VINASA` queda separado
  como formato técnico histórico y no como tipo de negocio.
- El core propio importa el subconjunto inicial, conserva rangos y comandos no
  modelados, genera ZPL backend y escapa variables dinámicas.
- Preview Labelary es una ayuda no productiva. El worker físico quedó
  implementado y deshabilitado por defecto; su activación con una Zebra real y
  la validación completa de puesta en marcha siguen pendientes.
- La migración agrupó los ejemplos `LAVINA16` y `POLCURA16` como dos cabeceras.
  Sus 24 filas `CONFIGETI` no se muestran ni editan en el flujo nuevo; solo se
  usan para rescatar el primer diseño histórico.
- En ambos ejemplos, `Rescatar desde GX8` recompone el layout de
  `Eti_CV_VINA2016` como un diseño de 799 por 400 puntos, 23 elementos y
  variables editables al crear una versión. Preview y canvas aplican una orientación visual de 180
  grados para mostrarlo en posición de lectura sin modificar las coordenadas ni
  rotaciones ZPL. Canvas y preview sustituyen la muestra genérica `CALIBRE` por
  un código real corto del catálogo, como `00LL`, evitando un recorte falso sin
  alterar los demás campos ni la geometría guardada. Para los textos `^FT`, el
  canvas convierte la línea base Zebra a la esquina superior usada por Konva y
  revierte esa conversión al mover o transformar un elemento. Las líneas y
  rectángulos `^GB` compensan además el extremo de rotación Zebra según su ancho
  y alto. La acción no persiste hasta pulsar Guardar.
- Evidencia detallada: [etiquetas-editor-zpl.md](etiquetas-editor-zpl.md).

## Base de datos

Estado operativo:

- `compose.database.yml` permite levantar SQL Server 2022 Developer con nivel
  de compatibilidad 130. En el primer inicio restaura el respaldo portable
  `database/docker/backup/CONEX.bak` como `CONEX` o, si no existe, ejecuta el
  instalador vacio. El respaldo real queda fuera de Git; el procedimiento de
  exportacion y traslado esta en `docs/deployment/database-docker.md`.
- `CONEX_MIGRACION` contiene el modelo original CONEX y la homologacion de
  Seguridad.
- El backend no consulta `BDCONEXCO` ni `CONEX_GX8_ANALISIS` en ejecucion.
- `database/20260728_CONEX_original_homologacion.sql` define el soporte aditivo
  de Seguridad para una copia original.
- `database/20260728_import_BDCONEXCO_security.sql` contiene la importacion
  compatible que se uso durante la consolidacion.
- `database/20260730_maestros_condiciones_origenes_destinos.sql` fue ejecutado
  y confirmo `DESTINOS.DestNMP` con largo 30.
- `database/20260815_instalador_conex_2016.sql` prepara una base `CONEX` vacia
  compatible con SQL Server 2016, crea las tablas operacionales usadas por la
  migracion actual y siembra la capa de Seguridad con usuario, rol, menu y
  permisos iniciales; no migra datos historicos GX8.
- `database/20260815_tablas_operacionales_faltantes_2016.sql` es el parche
  complementario para bases donde ya se ejecuto el instalador inicial: crea
  solo las tablas operacionales faltantes y omite las existentes.
- `ORDPROC` y `ORDPROC1` conservan su estructura GX8 completa. El primer ADM de
  Ordenes de Proceso usa el CRUD generico con grilla, filtros y autorizacion
  `110/2/2`; sus eliminaciones validan dependencias en `ORDPROC1`. El listado
  quedó homologado al patrón operacional: banner y acciones superiores,
  temporada activa automática, últimos 30 días, tarjetas con detalle, filtros
  reactivos con rangos abiertos y búsqueda integrada. El endpoint aplica fecha,
  especie, variedad, estado y texto sobre el mismo conjunto mostrado y exportado.
  Validado el 2026-10-21: sin truncamiento de 500 filas, temporada obligatoria,
  paginación reiniciada al filtrar y fechas abiertas verificadas contra SQL.
  Las exportaciones conservan HTML .xls e impresión del navegador.
- La operacion `OrdenProcesos/OrdenProcINS` se implemento en
  `/ordenes-proceso/operacion` como alta de ADM con permiso de programa `110/2/2`: consulta lotes disponibles,
  permite seleccionar el lote completo o cantidades parciales y genera la
  cabecera/detalle en una transaccion serializable, evitando sobreconsumo. El
  acceso a este programa habilita todas sus operaciones, sin exigir permisos
  adicionales de `ASIGPROG1`. La
  generacion solicita variedad, exportadora, fecha y etiqueta, y persiste la
  salida de proceso en `MOVFRUT/MOVFRUT1` usando `OriCod=90`, `MovTDoc=90`,
  `MovNGuia=Ordpnum`, `TMcod=2` y `TMSCod=1`, alineado con `PCreaLOTE` y
  `PCrea_Detalle_LOTE`. La cabecera conserva `OrdploginC/OrdpFecC` como datos
  de creación y deja la orden en estado 0. El ADM permite visualizar cabecera
  y detalle; editar reutiliza la pantalla operacional y actualiza cabecera,
  detalle y movimiento de salida dentro de una transacción serializable,
  conservando el mismo `Ordpnum` y validando saldo sin contar la propia orden.
  Cada lote destaca la cantidad restante en envases y kilos. Tras crear, un
  dialogo resume lo persistido y da protagonismo al `Ordpnum` generado por el
  backend. Ese resumen puede descargarse como PDF real desde el dialogo o las
  acciones del ADM. La visualizacion del ADM presenta los 25 campos de cabecera
  en tarjetas tematicas y conserva el `DataGrid` completo de lotes. El alta
  persiste la exportadora seleccionada en `ExpCod`;
  la grilla presenta los nombres `ProdNom` y `ExpNom` asociados a esas claves.
  El tema compartido de `DataGrid` centra verticalmente las acciones y normaliza
  sus iconos interactivos a tamano medio en los listados del sistema. La impresion resuelve
  `{{productor}}` desde el `ProdCod` persistido en la orden activa;
  ver `docs/migration/ordenes-proceso-operacion.md`.
- El ADM de ordenes de proceso incorpora un icono permanente con el estado y
  resumen CAPCAJAS, además de acciones confirmadas para iniciar o terminar una
  orden. El diálogo de término muestra cajas, kilos, envases, calibres y rango
  de lecturas; el backend registra los datos de apertura/cierre, deja la orden
  terminada en estado 4 y evita que
  dos ordenes queden activas simultaneamente para la misma empresa y temporada.
  En estados distintos de 0/1, el mismo espacio de accion muestra las lecturas
  CAPCAJAS en pantalla completa. La lectura de `CAP001` acepta `100/8/1` o
  `110/2/2`; altas, cierre, generacion y reclasificacion conservan solo
  `100/8/1`. Las órdenes cerradas y cuadradas incorporan una vista operativa de
  cuadratura: compara `ORDPROC` con las lecturas `CAP001`, permite distribuir
  cada diferencia por especie/variedad como fruta comercial o desecho y muestra
  en vivo kilos, envases y rendimiento. La confirmación replica `GrabaCuadratura` en una
  transacción serializable: vuelve a validar el estado y las lecturas, actualiza
  `ORDPROC` a estado 5 e inserta las líneas automáticas `1/50` en `FCOMERCIAL`.
  Una orden cuadrada queda solo en consulta y permite descargar PDF o Excel. La
  reapertura controlada exige motivo, elimina solo los movimientos automáticos,
  devuelve la orden al estado 4 y conserva los valores previos en
  `ORDPROC_CUADRATURA_AUDIT`. Fruta Comercial reconoce esas filas como origen
  Cuadratura y bloquea su modificación y anulación. La tabla de auditoría se
  instala con `database/20261026_cuadratura_auditoria_2016.sql`, ya aplicado en
  la base local `CONEX` el 2026-10-26.
  Como acción separada, los estados 4 y 5 permiten descargar el PDF
  `Informe de proceso`, homologado con `InfProceso01`: usa datos corporativos,
  cabecera y lotes de `ORDPROC/ORDPROC1`, ubicación del productor, detalle de
  `CAP001` con Envase, Categoría, Calibre, Cajas, `% Cajas` y Kilos; el resumen
  Ingresados, Exportación, Comercial, Desecho, Merma y `% Rendimiento`; y el
  consolidado por categoría con cajas y porcentaje. El mismo PDF incorpora al
  final gráficos dinámicos por calibre, balance de destinos, rendimiento y tres
  conclusiones automáticas calculadas en Node desde los datos del proceso.
  Este documento no sustituye el PDF operativo de
  cuadratura ni el comprobante de creación.
- `database/20260818_importar_usuarios_rut_real_login_2016.sql` importa desde
  `CONEX_MIGRACION` a `CONEX` solo usuarios activos con RUT/DV valido y empresa
  asignada; copia empresas, `SEGUSUEMP`, credenciales modernas si existen y
  permisos/roles relacionados para iniciar sesion.
- `database/20260818_generar_inserts_login_usuarios_rut_real.sql` genera lineas
  `INSERT ... VALUES (...)` literales para `DEFEMP`, `USUARIOS`, `SEGUSUEMP` y
  `SEGUSUCRED`, filtrando usuarios activos con RUT/DV real desde
  `CONEX_MIGRACION`.
- `database/20260818_generar_solo_inserts_login_usuarios_rut_real.sql` es la
  variante solicitada para servidor destino con tablas ya creadas: su resultado
  contiene solo sentencias `INSERT INTO ... VALUES (...)`.
- `database/20260901_control_lineas_tablero_2016.sql` agrega de forma repetible
  `LINEAS`, `LINCONFIG`, sus indices de consulta y el programa historico
  `100/6/11` cuando falten. Fue ejecutado sobre `CONEX_MIGRACION`.
- `database/20260907_control_lineas_cap001_compatibilidad.sql` corrige de forma
  aditiva instalaciones donde `CAP001` fue creada como tabla auxiliar parcial;
  agrega las columnas y el indice requeridos por el contador de cajas.
- `database/20261006_captura_cajas_compatibilidad_2016.sql` completa esas bases
  parciales con todas las columnas GX usadas por Captura de cajas y agrega
  `LINCONFIG.VarCod`, requerido al resolver lineas por especie y variedad.

## Folios Procesados e Ingreso de Tarjas

Implementado en `/procesos-sag/folios-procesados` y
`/backendDocker/ingreso-tarjas` con permiso único `100/2/9`. El menú abre el listado
`Folios Procesados`; Agregar, Visualizar y Modificar llaman a la pantalla
`Ingreso de Tarjas` en el modo correspondiente dentro de un componente `Dialog`;
las rutas directas se mantienen por compatibilidad. El listado conserva los filtros
GX por fecha, especie, estado y folio, muestra los campos y totales de ambas
grillas y usa el `DataGrid` compacto con paginación server-side. Ofrece
únicamente Agregar, Cargar Folios, Ventana de Impresión y Excel en la barra superior, más Visualizar,
Modificar y Anular Folio como iconos por cada folio en la columna Acciones al extremo
izquierdo.

El alta, la modificación y la carga masiva por Excel validan la temporada activa, orden opcional, lotes,
catálogos, duplicados y, cuando existe una fuente asociada, el saldo dentro de
una transacción serializable. La orden
no se muestra ni se solicita en `Ingreso de Tarjas`: React la obtiene del lote
seleccionado cuando existe asociación y deja editable el detalle cuando no la
hay. Envase se selecciona en la cabecera y variedad y categoría se capturan por
cada fila de detalle, filtradas por especie y envase respectivamente. El detalle
se presenta en una sola línea. La cabecera conserva Configuración del pallet
con Envase, Base de pallet y Tipo de altura; Destino permanece en la tabla por
compatibilidad histórica, pero no se muestra ni solicita. Dichos valores permanecen
seleccionados para el siguiente ingreso después de guardar. Las columnas
aditivas `DestCod`, `FPNCaja`, `FPServicio` y `TEtCod` se mantienen por
compatibilidad, aunque N° de Caja, Servicio y Etiqueta ya no se capturan en la
pantalla. La migración es
`database/20260930_ingreso_tarjas_cabecera_pallet_2016.sql`. `FP2NProc` admite
el valor `0` en el ingreso manual y en la carga Excel;
en ese caso no se exige una fuente de lote ni se aplica saldo. La especie de cada detalle se toma exclusivamente de la especie de la
cabecera. El saldo se controla solo cuando existe una fuente asociada. En altas
manuales, `FPFechaIng` toma la Fecha de cabecera y se guarda con hora `00:00:00`;
las integraciones que no la informan usan la fecha del servidor. Anular y modificar
se bloquean para folios automáticos o usados por inspección/despacho. Anular conserva
la cabecera y detalle, asigna `FPEstado=0` (Anulado), `FPDisponible=0` y
`Fp2Estado=0` en una transacción serializable. Su confirmación muestra bloques de
Folio y Fecha Ingreso. Los iconos Modificar y Anular Folio permanecen visibles,
pero se deshabilitan para folios automáticos, inspeccionados, despachados, no
disponibles o anulados; Visualizar continúa operativo. Excel se
genera en Node como `.xlsx` con todo el resultado filtrado. El script
`database/20260929_ingreso_tarjas_2016.sql` fue aplicado sobre `CONEX` el
2026-09-29 y registró `wfoliosprocesados`; esa opción antigua ya no autoriza la
ruta. El menú vigente resuelve `wGENFOLPALLET` y su asignación a usuarios o roles
queda bajo Seguridad. Evidencia: [ingreso-tarjas.md](ingreso-tarjas.md).
El filtro de folio del listado usa coincidencia parcial y la exportación Excel
reutiliza ese mismo criterio.
El detalle de `FOLIOSPROC1.FP2Kilos` se persiste como `money` (en lugar de
`smallmoney`) para evitar que cantidades válidas de cajas desborden el rango
del peso calculado; el backend envía el parámetro con `sql.Money` y la
migración es `database/20261001_ingreso_tarjas_fp2kilos_money_2016.sql`.
El armado de tarjas conserva la fórmula GX8 `cajas * (peso - destare)`, pero
el peso se resuelve desde `EnvPesoSag` con respaldo en `EnvPeso`: en el XPZ
histórico existía un solo `EnvPeso`, mientras que el modelo vigente separa el
peso SAG del peso operacional.
El listado incorpora la pantalla `Cargar Folios`, que recibe el formato `.xlsx`
legado de diez columnas con los mismos codigos internos de Ingreso de Tarjas, aplica un limite de 1 GB y
procesa cada folio en una transaccion independiente. Folios existentes se
rechazan, los folios repetidos en el archivo conservan solo la primera fila y
la respuesta muestra un reporte de linea, folio y error para cada rechazo; los
folios validos continuan cargandose. La carga conserva `FPOrigen=5`,
`FP2NProc=0`, estado completo y fecha de ingreso a medianoche. Evidencia:
pruebas de `readImportRows`, resolucion de catalogos y origen de carga en
`test/ingresoTarjas.service.test.js`.
Al seleccionar una cabecera se muestra el detalle en un segundo `DataGrid`,
filtrado por la empresa de sesión, la temporada activa y el folio seleccionado.
En escritorio ambos listados se distribuyen en columnas 60/40 y en pantallas
pequeñas se apilan. `Ventana de Impresión` se abre desde el botón del listado,
mantiene los filtros parciales y permite seleccionar varios folios. La etiqueta
usa el ZPL histórico de `Eti_VentanaP1`, adaptado a la Zebra GK420t (10 x 19,5
cm; 799 x 1558 puntos a 203 dpi). `Configurar impresora` permite guardar por
navegador uno de dos modos: Ethernet, con envío TCP 9100 a una impresora de
`ConfImpresoras`, o USB local, con selección de una Zebra y transferencia
WebUSB desde Chrome/Edge bajo HTTPS o localhost. En USB,
`POST /print-window/prepare` devuelve el ZPL sin imprimirlo en el servidor.
Ningún modo usa worker ni cola SQL; los errores de red, permiso o desconexión
USB se presentan en la pantalla.
`EnvPesoSag` se agrega a `ENVCAT` y
se inicializa desde `EnvPeso`; fue aplicado y verificado el 2026-09-30 sobre
los 15 envases de la base configurada, sin valores nulos. Los cuarteles se conservan en los detalles.
La migración correspondiente es `database/20260930_ventana_impresion_2016.sql`.

## Inspecciones

La primera fase del WorkPanel GX8 `Inspecciones` está disponible en
`/procesos-sag/inspecciones` y `/backendDocker/inspecciones`, protegida por el
permiso histórico `100/20/1`. Consulta la temporada activa y las solicitudes
`INS` de los últimos 60 días, ofrece los filtros GX y presenta sus totales de
solicitudes, cajas y pallets. Cinco cards de colores muestran el total y el
desglose por estado (En curso, Aprobadas, Rechazadas y Anuladas) según los
mismos filtros. Las cards son presionables con clic, Enter o Espacio y abren
un modal con el listado paginado del estado respectivo, conservando los demás
filtros activos. Agregar abre
un `Dialog` con la pantalla unificada; las rutas
`/procesos-sag/inspecciones/nueva` y `/procesos-sag/inspecciones/:solNum` se
mantienen para compatibilidad. Agregar crea una sola cabecera `SOLICITUDES1`
en estado En curso y cierra el diálogo mostrando en el listado Inspecciones el
mensaje de creación exitosa. Visualizar es solo consulta y Modificar permite
editar solicitudes en curso. Los folios pueden
prepararse antes de guardar mediante casillas de selección múltiple y se
vinculan con la cabecera en una sola transacción; después de guardar también se
puede agregar uno o varios folios desde el selector del detalle. Cada alta copia sus detalles a `SOLICITUDES2/3`,
incluye las cantidades del folio en `Sol2CajasDes/Sol2KilosDes` y
`Sol3CajasDes/Sol3KilosDes` para mantenerlo disponible para Despachos, recalcula
los totales y reserva el folio dentro de una transacción serializable.
La cabecera de la solicitud expone además, en modo lectura, los datos de
aprobación/rechazo (`SollogAP`, `SolFecAP`, `SollogRE`, `SolFecRE`) y las cajas
totales por rango (`solcajasRA`, `SolcajasRB`, `SolcajasRC`) desde
`SOLICITUDES1`. Ambos bloques se muestran solo en modos Visualizar o Modificar;
se ocultan al crear o eliminar la solicitud.
Los selectores de folios usan `EmpCod`, `TempCod`, `FPEspe`, `FPEstado=10` y
`FPDisponible=1`; en Inspecciones excluyen además los folios ya presentes en
`SOLICITUDES2`, incluso si una marca histórica de disponibilidad quedó
inconsistente. No agregan filtros de correlativos duplicados ajenos al flujo.
Las claves duplicadas de `SOLICITUDES3` se traducen a un mensaje funcional con
el folio y correlativo de detalle involucrados, en lugar de mostrar el error
técnico de SQL Server.
En el detalle de una solicitud en curso se puede quitar el folio seleccionado
con confirmación; en modo Modificar, agregar y quitar solo quedan pendientes
hasta pulsar Guardar. En ese momento la API elimina o inserta las filas de
`SOLICITUDES3/2`, libera o reserva `FOLIOSPROC.FPDisponible`, ajusta
`FPIns/Fp2Ins` y recalcula los totales. Se rechaza la operación si el folio
tiene movimientos o marcas de despacho, repaletizaje o anulación.
Antes de guardar, el detalle del folio seleccionado se muestra en modo lectura
desde `FOLIOSPROC1` y no modifica su disponibilidad.
Los banners de Inspecciones, Nueva solicitud, Detalle de solicitud e Ingreso de
Tarjas muestran el nombre de la empresa autenticada consultando `DEFEMP.EmpNom`.
Cada fila aprobada del listado ofrece Archivo: genera el `.INS` histórico sin
modificar datos, usando `PARAMGE1 20/30`, `ESPECIES.EspeSag`, solo detalles con
cajas y el terminador `&&`; permite elegir una carpeta en Chrome/Edge y aplica
la descarga estándar como respaldo. Todas las filas ofrecen PDF: el botón
genera un único PDF carta vertical que combina los campos de `Solicit01` y
`Solicit02` en ese orden, presenta el campo como `N° SOLICITUD INSPECCIÓN`, y abre una ventana flotante del visor del
navegador, mantiene los ceros de la solicitud y ubica la página abajo a la
derecha. `Solicit01CU` y `SolicitCU` no se usan en este flujo. En la tabla de
`DETALLE DEL LOTE POR PALLET`, cada folio con más de una línea incluye una fila
adicional de subtotal inmediatamente debajo, con sus totales de Kilos y Cajas;
los folios de una sola línea no agregan una fila adicional. Las filas del listado
usan una altura vertical compacta y las filas de subtotal conservan espacio para
sus dos líneas.
El detalle y el PDF resuelven los identificadores numéricos históricos de
`PRODUCTORES.ProdComuna` al nombre de comuna del catálogo chileno (por ejemplo,
`50` se presenta como `CODEGUA`).
La carátula compacta integra el bloque de campos reservados del SAG en la
primera página cuando el contenido lo permite y valida el espacio disponible
antes de dibujarlo, evitando páginas en blanco intermedias en el PDF. Dentro del bloque
  se muestran casillas para Aprobado, Rechazado y Objetado, además de líneas
  horizontales para completar certificados, inspector, firma, fecha y
  observaciones, manteniendo el layout de GeneXus. Observaciones conserva dos
  líneas de escritura: la primera junto a la etiqueta y la segunda desde el margen izquierdo. El resumen de totales se
  organiza en dos filas compactas, con las métricas principales separadas de los
  rangos y las reservas para mejorar la lectura. La tarjeta de datos de la
  solicitud reduce el espacio vertical entre sus dos filas sin cambiar los
  campos ni su orden.
La pantalla de alta y la antigua vista `Detalle Solicitudes` se unifican: la
ruta `/procesos-sag/inspecciones/nueva` crea solicitudes y
`/procesos-sag/inspecciones/:solNum` usa el mismo componente para visualizar o
modificar según el modo de navegación. El título cambia a **Nueva solicitud de
inspección**, **Visualizar solicitud de inspección** o **Modificar solicitud de
inspección**; ya no existe una pantalla de detalle independiente. La cabecera
se muestra como resumen en visualización y como formulario en modificación.
Visualizar es solo de consulta; Modificar habilita campos y acciones de folios
solo para solicitudes en curso.
Modificar queda habilitado para solicitudes en curso, actualiza la cabecera a
través de `PUT /solicitudes/:solNum` en una transacción serializable y no permite
cambiar la especie cuando ya tiene folios. El botón Eliminar solicita
confirmación y anula (estado 5) las solicitudes en curso; la misma transacción
elimina sus líneas de `SOLICITUDES3/2` y libera los folios asociados en
`FOLIOSPROC/FOLIOSPROC1`. Si un folio tiene movimientos o marcas de uso que
impiden liberarlo, la API rechaza la anulación para preservar la integridad de
los datos; las cantidades iniciales `Sol2CajasDes/Sol2KilosDes` no son una
marca de uso y no bloquean la liberación. La API no realiza borrado físico. El listado incorpora el botón visual
Cambiar Estado para solicitudes en curso; abre un modal pequeño basado en
`CambiaEstadoSol` y consume el endpoint `PATCH /solicitudes/:solNum/status`
con estado 1 o 2 al confirmar Aprobar o Rechazar, registra el usuario y la
fecha en `SollogAP/SolFecAP` o `SollogRE/SolFecRE`, actualiza los contadores y
rechaza transiciones desde estados cerrados. La misma pantalla conserva el
resumen por folio y las líneas de detalle, junto con las reglas de
agregar/quitar folios.
Evidencia y reglas en `docs/migration/inspecciones.md`.

## Anulaciones de folios inspeccionados

La migración de `Anulaciones`/`AnuINS` se incorporó en
`/procesos-sag/anulaciones` y `/backendDocker/anulaciones`, protegida por el
programa GX `100/20/4` (`wanulaciones`). El listado conserva los campos de
folio, fecha, causal, total de folios, observación, datos de creación y
autorizado; sus acciones son Agregar, Visualizar, Modificar, Eliminar, PDF y
Archivo. El alta integra cabecera y detalle de folios en una pantalla.
Desde el listado, Agregar, Visualizar y Modificar abren la pantalla de
anulación dentro de un `Dialog` de pantalla completa. Visualizar incorpora un
encabezado de consulta, indicador de solo lectura y un resumen de folio, fecha,
causa y folios asociados; las rutas directas se conservan por compatibilidad.

El detalle usa `SOLICITUDES2`: marcar una anulación registra `Sol2NumAnu` y
`Sol2Dispo`; `CanPE` controla la disponibilidad para reinspección. Eliminar
libera `Sol2Dispo` y limpia `Sol2NumAnu`; cuando `CanPE=1` también libera
`FOLIOSPROC.FPDisponible`, y luego elimina la cabecera `ANUINS` dentro de la
misma transacción.
Archivo genera el `.det` histórico y PDF genera el reporte `AnuFolios14` desde
Node en blanco y negro, conservando el orden, títulos y estructura del layout
XPZ. La estructura y seguridad se completan con
`database/20261013_anulaciones_inspeccion_2016.sql`; la observación fue
ampliada a 200 caracteres mediante
`database/20261014_anulaciones_observacion_200_2016.sql`. Evidencia y reglas:
`docs/migration/anulaciones.md`.
La revisión contra el XPZ confirmó la obligatoriedad de fecha, correlativo
automático, autorizador vigente y disponibilidad de folios; el detalle muestra
`SolnumI` como número de solicitud y conserva `SolNum` solo como clave interna.
El selector `Agregar folios` conserva los filtros y estados de `AgrFol_Anu` y
solo permite seleccionar filas disponibles.

## Repaletizajes

La primera entrega del WorkPanel GX8 `Repaletizajes` (`wrepaletizajes`) está
disponible en `/procesos-sag/repaletizajes` y `/backendDocker/repaletizajes`,
protegida por `100/20/2`. Consulta y opera sobre `REPALETIZAJE` y sus niveles
dependientes `REPALETIZAJE1` y `REPALETIZAJE2`. La pantalla conserva el rango
inicial GX de los últimos 30 días, permite ajustar las fechas y filtrar por
estado y números de repaletizaje. Dos tabs separan el listado de cabeceras del
listado de folios de la cabecera seleccionada; el segundo permanece vacío hasta
seleccionar una cabecera. `EmpCod` proviene exclusivamente de la sesión y la
temporada se resuelve en Node.
Desde el listado, `Agregar` abre Nuevo Repaletizaje dentro de un `Dialog`; la
ruta directa `/procesos-sag/repaletizajes/nuevo` se conserva por compatibilidad.
El selector de folios de la alta inicial excluye asociaciones persistidas en
`REPALETIZAJE1` de cabeceras activas; los niveles de un repaletizaje anulado
(`REPEstado=5`) se conservan para la visualización histórica, pero sus folios
vuelven a estar disponibles. También excluye los folios ya seleccionados en
el borrador; tras quitar y persistir un folio, la consulta de disponibilidad
vuelve a mostrarlo. Al agregar sobre una cabecera en proceso, el flujo XPZ
`RepAgregar` usa un folio de salida nuevo y consume cajas de `PS_SALREP01`;
la API rechaza folios existentes o asociados y registra `PS_SALREP02` junto a
`REPALETIZAJE1/2` con `REP0TipAct=1`.
La interfaz valida el folio nuevo al salir del campo mediante
`GET /new-folio-check/:folio` antes de permitir confirmar el modal.
En el tab de folios, Altura y Base se presentan con las descripciones de
`TIPALT` y `TIPBPA`, conservando sus códigos solo como claves de relación.
Los nombres de variedad, productor, envase y categoría se resuelven desde sus
tablas catálogo; las columnas `Sol3N*` documentadas en el inventario histórico
no existen en el esquema físico desplegado.

La segunda etapa agrega `Agregar`, `Visualizar`, `Modificar`, `Subir cajas`,
`Bajar cajas`, `Eliminar/Anular`, `PDF`, `Finalizar` y `Archivo`. La cabecera
se inserta solo en `Guardar`; las acciones de edición se restringen al estado
`0`; `Subir cajas` replica el flujo GX `RepSubir`/`GRepSube1_1`, consulta un
folio inspeccionado aprobado/no despachado aunque todavía no esté agregado,
muestra el detalle del folio seleccionado y superpone filas de `PS_SALREP01`
solo cuando sus atributos coinciden; cuando no hay detalle de origen puede
mostrar filas del pool aunque sus atributos aún no existan en el folio,
consolida filas repetidas por sus atributos y las relaciona como el subprograma `buscaCorr`,
aumenta la reserva por correlativo y crea o actualiza su movimiento positivo.
Cuando no existe una fila `PS_SALREP01` para la sesión, la grilla usa como
respaldo el saldo `SOLICITUDES3.Sol3CajasDes` del folio para no mostrar cero
cuando el selector ya informó cajas disponibles.
`Bajar cajas` replica el
flujo GX `RepBajar`/`GRepBaja2_2`, registra movimientos negativos solo sobre
cajas previamente repaletizadas y valida sus límites. `Finalizar` actualiza las
solicitudes de los folios de inspección dentro de una transacción; los folios
nuevos de `RepAgregar` también crean sus filas `SOLICITUDES2/3` con los
atributos capturados, igual que `FinRepa` del XPZ. `Eliminar/Anular` conserva la cabecera
con estado `5`, libera las reservas temporales sin modificar las solicitudes
(esas cantidades solo se aplican al finalizar) y mantiene sus filas de
`REPALETIZAJE1/2` para visualizar los folios y detalles anulados. PDF
queda en blanco y negro, carta vertical, siguiendo el orden
de `RepaV2`; Archivo permite seleccionar carpeta desde el navegador. Al abrir
`Bajar cajas`, la disponibilidad se ajusta con los movimientos
pendientes de `PS_SALREP02` del repaletizaje actual, igual que el cálculo
`Sol3CajasRep = PSRM_Cajas * -1` y `Sol3CajasDes -= Sol3CajasRep` del XPZ.
Las pantallas `Subir cajas` y `Bajar cajas`
conservan el listado al pasar del
selector de folio al campo de cantidad; el listado solo se reinicia al cambiar
o limpiar explícitamente el folio. Las
mutaciones exigen el permiso base `100/20/2`, sin una comprobación adicional
de `ProgOPCod` en `ASIGPROG1`; la autorización por acción `PVA` del XPZ no se
usa en esta pantalla. El PDF conserva las casillas de Aprobado/Rechazado del
layout GX8 y ubica Cajas que pierden Condición dentro del bloque de
observaciones; PAIS se resuelve desde los nombres únicos de `DESTINOS.DestNom`,
enlazados por el código `SOLICITUDES1.SolDest` asociado a los folios. Evidencia y reglas:
[repaletizaje.md](repaletizaje.md).

## Fruta Comercial (2026-10-21)

La primera generación del WorkPanel GX8 `FComercial` (`wFCOMERCIAL`) está
implementada en `/procesos-sag/fruta-comercial` y
`/backendDocker/fruta-comercial`, con autorización `100/2/6`. Conserva los
filtros del XPZ (rango de fecha, proceso, especie y movimiento), los totales
de entradas/salidas/saldo y el orden por fecha/proceso/especie. `Agregar`
abre un `Dialog` y la primera generación incluye `Crear`, `Visualizar`,
`Modificar` y `Anular`.

El listado operacional usa búsqueda con debounce, filtros compactos con fechas
abiertas, paginación de servidor y tarjetas navegables. Cada tarjeta abre las
filas de su indicador usando el conjunto filtrado completo; Excel y PDF también
solicitan `all=true`, por lo que no quedan limitados a la página visible.

La pantalla usa el banner de procesos solicitado y la confirmación de anular
usa el diseño de referencia con tarjetas de fecha, proceso y creador. El
backend genera `FCOProceso` mediante `TraeCor`/`GenCor` con código `FCOMERCI`,
fuerza `FCOOrigen=0` en altas manuales y mantiene solo lectura para filas con
origen histórico `NULL` o despacho `1`. No se agregó PDF porque el XPZ no
contiene un reporte para este objeto.

La definición y los límites de captura están en
[fruta-comercial.md](fruta-comercial.md). El código y las pruebas unitarias
están listos; queda aplicar `database/20261021_fruta_comercial_2016.sql` en el
ambiente objetivo y hacer la verificación integrada antes de marcar el objeto
como `READY`.

## Despachos SAG

La primera fase del WorkPanel GX8 `DespachosSAG` está disponible en
`/procesos-sag/despachos-sag` y `/backendDocker/despachos-sag`, protegida por
el permiso histórico `100/20/3`. Consulta la temporada activa y conserva los
filtros GX: rango de fecha de los últimos 30 días, estado (En Proceso,
Finalizado, Nula o Todos), número de planilla y número de guía. El listado
usa `DESORIGEN` con `DorTipPlani=1`, muestra los campos visibles del SubFile y
pagina en el servidor.

Cada fila ofrece Agregar, Visualizar, Modificar, Finalizar, Anular, PDF,
Archivo y MultiPuerto. MultiPuerto se abre sobre el listado, reutiliza o crea
`DATMP`, permite escritura libre en los campos de texto y usa el Combo Box del
XPZ para las ubicaciones, y genera el archivo
histórico `MP<CodigoSAG><DORNumf>.txt` con el formato de `ArchiMP`; no agrega
la condición `DorEstado` que no existe en el XPZ.
El formulario limita en el navegador y valida nuevamente en backend los largos
del XPZ: códigos de 4 dígitos, ubicaciones mediante el Combo Box con valores 1
a 6, textos de 30 o 50 caracteres según el atributo y fecha de tratamiento
seleccionable mediante `DateCalendar`, visible en formato `DD/MM/YYYY`.
Finalizar solo está disponible para `DorEstado=0`; valida los campos obligatorios y
la existencia de folios, cambia a `DorEstado=1` y bloquea posteriores cambios de
cabecera y folios. PDF combina la cabecera y todos los detalles
de `DESORIGEN1/2` en el orden de los reportes GX `PlaniDSAG` y `DPlaniSAG`,
en páginas tamaño Carta vertical. El anexo de detalle agrega una
fila verde de totales por folio solo cuando el folio se repite, con subtotales
de Kilos y Cajas.
Archivo está habilitado solo para despachos finalizados y conserva el formato
`.des` de `ArchiDES`: código de planta de `PARAMGE1 20/30`, destino normalizado,
fecha `YYYYMMDD`, total de folios, una línea por folio con cajas y código SAG
de especie, y terminador `&&`. La pantalla permite seleccionar carpeta en
Chrome/Edge y conserva una descarga estándar como respaldo.

La migración aditiva `database/20261006_despachos_sag_2016.sql` completa las
columnas descriptivas necesarias en `DESORIGEN/1/2` e incorpora índices de
consulta; fue aplicada sobre `CONEX` el 2026-10-06. La pantalla unificada
`Despacho` está disponible con títulos dinámicos por modo, bloques Accordion,
alta/modificación/visualización y anulación histórica a estado `Nula`.
Desde el listado, Agregar, Visualizar y Modificar se presentan en un `Dialog`
de pantalla completa; Visualizar añade encabezado de consulta, estado e
indicadores visuales manteniendo el contenido en solo lectura. Las rutas
directas de mantenimiento permanecen disponibles para compatibilidad.
Anular se confirma en un diálogo compacto sobre el listado con los campos N°
interno, N° de planilla SAG y fecha de despacho, sin abrir la pantalla de
mantenimiento.
El 2026-10-15 se detectó que la base local `CONEX` ya no contenía las columnas
aditivas de esa migración (entre ellas `DESORIGEN.DANombre`); se volvió a
ejecutar el script idempotente. Se verificaron el listado, los datos del
formulario y la lectura de un despacho existente contra SQL Server. Después de
restaurar o trasladar una base, confirmar esta migración antes de iniciar el
backend.
Cuando Guardar completa la operación, tanto en alta como en modificación, la
pantalla vuelve al listado Despachos SAG con el mensaje de confirmación. Si una
asociación de folio falla después de crear la cabecera, permanece en el despacho
creado para permitir corregir el detalle.
El selector del detalle de folios conserva las condiciones de los WorkPanels
GX8 `BajaFolDespa` y `BajaFolDesUS`: para origen exige `Sol2CajasDes > 0`,
`Sol2Dispo=0` y `SolEstado=1`; para USDA exige empresa, temporada, tipo,
especie exacta, `PUS1CajDes > 0`, `PUS1Dispo=1` y `PUSEstado=1`, sin destino
ni número de despacho en la condición del listado.
La asociación vuelve a validar esas mismas condiciones dentro de una
transacción antes de copiar los detalles;
los tipos 2 y 3 requieren que `PROCUSDA/PROCUSDA1/PROCUSDA2` estén instaladas
en la base operativa. Multipuerto sigue fuera de alcance.
Evidencia y reglas en `docs/migration/despachos-sag.md`.

## Despachos US

El WorkPanel GX8 `DespachosUS` está implementado en
`/procesos-sag/despachos-us` y `/backendDocker/despachos-us`, protegido por el
permiso histórico `100/20/11`. Incluye listado paginado y alta/consulta/
modificación/anulación para `DESORIGEN` con `DorTipPlani=2` (Fumigación) o `3`
(Muestreo), con filtros GX de fecha, estado, tipo de proceso, número de
planilla y número de guía. La empresa y la temporada provienen del contexto
autenticado; el orden es descendente por `DORNum`.

La columna `Acciones` ofrece Visualizar, Modificar, Anular, PDF y Finalizar.
El alta de Nuevo Despacho US se abre en un `Dialog` full screen desde el
listado; la ruta `/procesos-sag/despachos-us/nuevo` se conserva por
compatibilidad. Visualizar y
Modificar abren el formulario reutilizado de Despachos SAG dentro de un
diálogo, limitado a los tipos USDA 2 y 3. Eliminar reproduce `AnulaDespaUS`
como anulación lógica, libera `PROCUSDA1.PUS1Dispo` y conserva el historial.
Al entrar en Nuevo Despacho US, el foco inicial queda en el selector Tipo de
proceso.
En el diálogo Agregar Folio de USDA, Especie inicia en `Seleccione`; mientras
no se elija una especie no se consultan folios ni se habilita `Agregar
seleccionados`. El campo es escribible, filtra por código o nombre y al
ingresar un código exacto completa la especie del catálogo.
PDF genera desde Node una salida carta vertical de dos hojas: la primera se
basa en `PlaniDUS` y conserva el orden de los bloques 1 a 9 del XPZ, incluido
el grupo de consignatario del punto 5 y la distribución de los puntos 6 a 9;
la segunda reproduce `DPlaniUSDA` como Packing List, con detalle por folio,
Productor, Packing-IDP, totales y firmas. El backend resuelve los campos de
Packing e IDG desde `PRODUCTORES`. El backend reutiliza las transacciones comunes de `DESORIGEN`,
`DESORIGEN1/2` y `PROCUSDA*` bajo el permiso 100/20/11; no se requiere
migración estructural adicional de la base. Evidencia y límites:
[despachos-us.md](despachos-us.md).

## Procesos USDA

El WorkPanel GX8 `ProcesosUSDA` está implementado en
`/procesos-sag/procesos-usda` y `/backendDocker/procesos-usda`, protegida por
el permiso histórico `100/20/10`. Incluye el listado paginado de `PROCUSDA`,
los filtros de fecha, tipo de proceso, estado, especie y número de proceso, y
la acción `Estado` en un diálogo pequeño. Los filtros se presentan en una
sola línea y la empresa/temporada se resuelven desde la sesión y `TEMP01`.

El cambio de estado reproduce `EstadoUS.xpz`: actualiza `PUSEstado` y, al
rechazar (`2`), elimina los detalles `PROCUSDA1/PROCUSDA2` y libera los folios
en `FOLIOSPROC/FOLIOSPROC1` dentro de la misma transacción. También están
implementados el alta combinada con detalle, Visualizar y Modificar mediante
`Dialog`, y Anular. El alta de Nuevo proceso USDA también se abre mediante
`Dialog`; la ruta directa se conserva por compatibilidad. Por decisión
funcional, Anular usa `PUSEstado=3`, conserva
la cabecera y libera los folios y detalles en una transacción; el estado 3 no
forma parte del diálogo normal de Estado. El listado también ofrece PDF y
genera el reporte `DetalleUSDA` definido en `PDFUSDA.xpz`: conserva el orden y
los nombres del layout, consulta la cabecera `PROCUSDA`, sus folios y detalle
enriquecido desde los maestros, y entrega una salida moderna en Carta
vertical. El Report `ProcesosUSDA` general queda pendiente. Evidencia y límites en
[procesos-usda.md](procesos-usda.md).

El alta/consulta/modificación de `ProcUSDA_Cab` en este flujo acepta los tipos
`2 Fumigación` y `3 Muestreo`, con fecha obligatoria y número de proceso de
hasta 10 dígitos, igual que `DetProcUS` y `EstadoUS`. En el alta, Fecha Proceso
se inicializa por defecto con la fecha local de hoy.

## Captura de cajas

La primera entrega de `CAPCajas02` está implementada en
`/captura-cajas` y `/backendDocker/captura-cajas`. Conserva el código GX8 de 23
dígitos, valida la orden activa, calcula el peso neto por `ENVCAT`, inserta
`CAP001` en una transacción serializable, evita duplicados por la clave histórica
y cierra la orden en estado `4`. Incluye consulta paginada y resumen de cajas por
orden. La validación unitaria y la prueba funcional controlada se ejecutaron el
2026-09-21 sobre la orden local `2017-2018 / 174`: alta, rechazo de duplicado,
consulta, resumen y cierre en estado `4`.

`CAPCajas03` está incorporado como reclasificación transaccional de cajas
disponibles: preserva `CAPEnvO`, `CAPCatO` y `CAPCaliO`, valida los catálogos GX8
y recalcula los kilos netos. La caja de ensayo `999999` confirmó la carga de
catálogos y la preservación de sus valores originales el 2026-09-21.

`GenCajas` genera rangos de 1 a 1.000 cajas para órdenes activas en una sola
transacción; valida catálogos, origen técnico y duplicados antes de insertar
cualquier fila. La validación automática cubre el límite del rango.
La operación principal de Captura de cajas se presenta como página normal del
layout, no como diálogo. La orden queda identificada por `tempCod` y `ordpnum`
en la URL para admitir recarga, enlace directo y navegación Atrás/Adelante.
El 2026-09-28 se ejecutó además una simulación automática visible en navegador
sobre `2016-2017 / 146`. Cubrió filtros e indicadores, apertura de todos los
flujos, rechazo por largo y duplicado, selección para reclasificar y bloqueo de
un rango de 1.002 cajas, sin modificar cajas ni órdenes reales.
- `database/20260908_ordenes_proceso_estructura_gx8_2016.sql` reconstruye las
  tablas auxiliares vacias `ORDPROC/ORDPROC1` con su estructura GX8 completa.
  Se detiene sin cambios si encuentra datos en una estructura incompleta.
- `database/20260901_etiquetas_cabecera_versiones_2016.sql` fue ejecutado sobre
  `CONEX_MIGRACION`; creó `ETIQUETA` y `ETIQUETAVERSION`, y agrupó las 24 líneas
  de `CONFIGETI` en dos cabeceras sin crear versiones ni alterar el respaldo GX8.
- `database/20260907_etiqueta_tipo_fk_2016.sql` fue ejecutado y relacionó
  `ETIQUETA` con `TIPETI`. No asignó tipos a las tres etiquetas ya existentes;
  deberán seleccionarse explícitamente desde el CRUD.
- `database/20260909_impresion_worker_2016.sql` agrega de forma aditiva el
  soporte de trazabilidad de `OrdenImpresion` para el worker silencioso. Fue
  ejecutado sobre `CONEX_MIGRACION` el 2026-09-09; las diez órdenes históricas
  continúan pendientes y no se enviaron a impresión.

## Impresión silenciosa de etiquetas

El proceso independiente está aislado en `src/impresion-worker/` y se inicia
con `npm run start:printer`. Conserva el contrato comprobado en
`Export_Coneximprime.xpz`: `OPLCIMP` se interpreta como `LinID`, la impresora
se resuelve en `ConfImpresoras`, la configuración proviene de
`LINCONFIG.ConfID=1` y la etiqueta específica de `ETIXCAL` prevalece sobre
`ORDPROC.OrdpCodEti`.

El worker genera el correlativo `ETILIN`, compone el código GX, carga la versión
vigente del diseñador, persiste el ZPL final y lo envía por TCP. Solo entonces
marca `OPLCProc=1` y actualiza `OPLCFecha`. Queda deshabilitado por defecto y no
debe habilitarse mientras permanezca activo el trigger SQL `Imprime`. Ver
[impresion-etiquetas-worker.md](impresion-etiquetas-worker.md).

El worker completa todas las variables que puede producir el rescate `VINASA`,
respeta el formato de fecha de `CONFIGETI`, conserva el calibre histórico sin
ceros y bloquea el envío si queda un marcador sin resolver. `POLCURA16` versión
4 fue regenerada desde sus 12 filas GX8 y quedó vigente, con Code 128 de módulo
2, número humano visible y sin superposición con los textos regulatorios; una comprobación de la
orden activa 177 y la línea 1 generó el ZPL completo sin imprimir ni consumir el
correlativo `ETILIN`.

Desde el 2026-10-05, backend y worker pueden cargar perfiles aislados mediante
`CONEX_ENV_FILE`. Las plantillas `.env.backend.example` y
`.env.print-worker.example`, el diagnóstico `npm run print:config:check` y la
separación `PRINT_QUEUE_SOURCE`/`PRINT_CONTEXT_SOURCE` permiten probar
configuraciones sin mostrar secretos. La cola permanece siempre en
`OrdenImpresion` local porque allí inserta el PLC; `database` conserva la
resolución SQL actual. El contexto `api` ya implementa el flujo distribuido:
el worker reclama la fila local, solicita al backend web una preparación
idempotente por instalación y `OPLCID`, valida el SHA-256, guarda ZPL y metadatos
en el spool local, imprime por TCP dentro de la planta y confirma el resultado
en ambas bases. Una caída HTTP antes de preparar devuelve la fila local a
pendiente sin consumir otro correlativo. El backend autentica el agente con
token, identificador e instalación separados de la sesión React y nunca abre
TCP hacia la Zebra. La persistencia central se agrega mediante
`database/20261005_print_agent_remoto_2016.sql`, aplicada en
`CONEX_MIGRACION`; su despliegue en `CONEX` del servidor web y la prueba física
controlada continúan pendientes. Ver
`docs/migration/impresion-worker-remoto-estudio.md`.

El servidor web también debe conservar las estructuras GX8 `ConfImpresoras` y
`ETIXCAL`, que participan en la resolución de impresora y etiqueta por calibre.
Para instalaciones donde no fueron migradas se dispone de
`database/20261005_print_agent_contexto_web_2016.sql`; el script solo crea las
tablas ausentes y se detiene ante una estructura parcial incompatible.

La toma atomica de la cola fija `READ COMMITTED` antes de usar `READPAST`. Esto
evita el error SQL 650 cuando el pool entrega una conexion que habia quedado en
`SERIALIZABLE` despues de incrementar el correlativo `ETILIN`; `UPDLOCK` y la
actualizacion en una sola sentencia siguen impidiendo reclamos duplicados.

El diseñador versionado incluye una impresión directa con valores de muestra e
impresora seleccionada. El modal de edición de Control de líneas incluye una
simulación que crea una fila pendiente igual al PLC y exige guardar primero
cualquier cambio de configuración. La administracion de `ConfImpresoras` se
separo en el maestro `/procesos/impresoras-lineas`: lista todas las lineas de la
empresa y cada fila ofrece un lapiz para editar nombre e IPv4, con soporte para
direcciones compartidas. Control de lineas ya no presenta el boton
`Impresoras`. Las filas configuradas ofrecen un boton de impresion directa que
encola la linea en `OrdenImpresion`; el worker imprime la etiqueta operacional,
prioriza `ETIXCAL` para el calibre configurado y usa `ORDPROC.OrdpCodEti` como
respaldo. Requiere linea y orden activas, version vigente y consume `ETILIN`
como el flujo productivo. El menú dinámico del maestro se registra como
`100/6/12`,
`ProgNomGX=wconfimpresoras`, mediante
`database/20260909_impresoras_lineas_menu_2016.sql`, aplicado en
`CONEX_MIGRACION` el 2026-09-09. La asignación a usuarios o roles queda
explícitamente bajo Seguridad.

Las dos acciones HTTP de prueba directa se conservan solo para el perfil
integrado. Cuando `PRINT_AGENT_API_ENABLED=true`, el backend las rechaza para
garantizar que el servidor web no abra TCP hacia una Zebra ni escriba por error
en una `OrdenImpresion` central distinta de la cola local del PLC.

Los scripts con `BDCONEXCO` en el nombre son antecedentes de la etapa previa.
No ejecutarlos sobre la base actual sin estudiar su objetivo y precondiciones.

El corte final se describe en `conex-single-database-cutover.md` y requiere
pruebas completas, `verify:conex` y `DBCC CHECKDB` antes del renombre.

## Seguridad implementada

`PROGRAM.ProgNomGX` admite 100 caracteres tanto en el catálogo React/Node como
en SQL Server. La ampliación repetible está en
`database/20260929_program_prognomgx_100_2016.sql` y fue aplicada sobre `CONEX`
el 2026-09-29.

El dashboard de inicio fue reemplazado por una portada operacional sin cifras
simuladas. Sus tarjetas principales y atajos secundarios se derivan del menu
autorizado de la sesion, muestran solo rutas disponibles para el usuario y
conservan la autorizacion definitiva en los endpoints Node. Presenta usuario,
empresa y fecha local sin contadores intermedios. Ver
`docs/migration/dashboard-inicio.md`.

| Area | Estado | Implementacion |
|---|---|---|
| Login por RUT y clave | Operativo | `seguridad.service.js`, cookie HttpOnly y `SEGSESION` |
| Empresa de sesion | Operativo | `SEGUSUEMP`, `DEFEMP`, `req.context.empCod` |
| Menu dinamico | Operativo | `seguridadMenu.service.js` y `authorizedMenu.jsx` |
| Usuarios y catalogos | Implementado | CRUD protegido por administrador de Seguridad |
| Roles por usuario | Operativo | `URolesPorUser`; agregar y quitar conserva permisos directos |
| Plantilla de rol | Implementado | programas en `ASIGPROG` con `GECODEMP=0` |
| Actualizar rol | Implementado | reemplaza todos los permisos de sus usuarios con la plantilla del rol |
| Permisos directos | Implementado | editor por usuario, sistema, modulo y programa |
| Acciones directas | Conservadas | `ASIGPROG1`; pantalla avanzada disponible |
| Acciones dentro del rol | Pendiente | no se migran crear/modificar/eliminar en esta etapa |
| `NivSeg` | Compatible | se conserva, no reemplaza permisos explicitos |

La pantalla `Asignacion de accesos` selecciona una vez el usuario. Muestra una
pestana `Directos`, todas las pestanas de roles asignados y controles para
agregar o quitar roles. Administrar una pestana de rol modifica la plantilla.
`Actualizar rol` reemplaza los permisos físicos de todos sus usuarios con los
programas guardados, incluyendo sus accesos adicionales y los de otros roles.
Tras cualquiera de esas operaciones, React renueva la sesion autenticada para
reflejar inmediatamente el menu lateral y los atajos autorizados del dashboard.

La importacion historica no cargo automaticamente las plantillas de rol porque
los codigos de `PROGRAM` de las dos bases no son equivalentes. La homologacion
manual sigue pendiente. No atribuir permisos directos existentes a un rol sin
una tabla de correspondencia confirmada.

Ocultar una ruta en el menu no la protege. Las rutas asociadas a un programa
GX8, incluida la primera ola, ya comprueban ese programa en backend. Definicion
de Empresa conserva su tratamiento de raiz y Comunas es una consulta auxiliar
sin programa propio. La autorizacion por accion crear/modificar/eliminar sigue
fuera de esta etapa.

## Maestros implementados

El maestro de consignatarios mantiene los datos de facturación que precarga APERP. Se aplicaron las columnas y la carga de cinco consignatarios en CONEX local. [Maestro de consignatarios](maestros-clientes-agentes-consignatarios.md).

### Cabeceras visibles

| Pantalla | Tabla GX8 | Detalle en la misma pantalla | Programa | Ruta backend |
|---|---|---|---:|---|
| Definicion de Empresa | `DEFEMP` | - | excepcion raiz | `/maestros/empresas` |
| Temporadas | `TEMP01` | - | 18 | `/maestros/temporadas` |
| Especies | `ESPECIES` | `ESPECIES1`, `CALIBRES` | 3 y 4 | `/maestros/especies` |
| Envases | `ENVCAT` | `ENVCAT1` | 6 | `/maestros/envases` |
| Productores | `PRODUCTORES` | `PRODUCTORES1` | 5 | `/maestros/productores` |
| Condiciones de fruta | `CONDICION` | - | 7 | `/maestros/condiciones` |
| Origenes de ingreso | `ORIGEN` | - | 8 | `/maestros/origenes` |
| Destinos de exportacion | `DESTINOS` | - | 11 | `/maestros/destinos` |
| Clientes | `CLIENTES` | - | 12 | `/maestros/clientes` |
| Agentes | `AGENTES` | - | 13 | `/maestros/agentes` |
| Consignatarios | `CONSIG` | - | 14 | `/maestros/consignatarios` |
| Tipos de documento | `TIPDOC` | - | 1 | `/maestros/tipos-documento` |
| Tipos de movimiento | `TIPMOV` | `TIPMOV1` | 2 | `/maestros/tipos-movimiento` |
| Procedencias | `PROCEDENCIA` | - | 9 | `/maestros/procedencias` |
| Secciones | `SECCIONES` | - | 10 | `/maestros/secciones` |
| Exportadoras | `EXPORT1` | `EXPPROD` | 15 y 16 | `/maestros/exportadoras` |
| Despachadores autorizados | `DESPAAUTO` | - | 19 | `/maestros/despachadores-autorizados` |
| Puertos | `PUERTOS` | - | 20 | `/maestros/puertos` |
| Causales de anulacion | `CAUSAANUL` | - | 21 | `/maestros/causales-anulacion` |
| Tipos de etiqueta | `TIPETI` | - | 22 | `/maestros/tipos-etiqueta` |
| Tipos de base de pallet | `TIPBPAL` | - | 23 | `/maestros/tipos-base-pallet` |
| Tipos de altura | `TIPALT` | - | 24 | `/maestros/tipos-altura` |
| Parametros generales | `PARAMGEN` | `PARAMGE1` | 30 | `/maestros/parametros-generales` |
| Monedas | `MONEDAS` | `VALMEXT` | 31 y 32 | `/maestros/monedas` |

Todos usan el CRUD reutilizable de React y el controller declarativo de Node.
Las pantallas ofrecen listar, visualizar, insertar, actualizar, eliminar,
busqueda general y botones de exportacion. Los filtros especificos se agregan
solo cuando existen en el WorkPanel GX8.
El maestro de Envases permite consultar y modificar `EnvPesoSag` junto a
`EnvPeso`; la API conserva su precision `decimal(10,4)` para los procesos SAG.

### Estado de autorizacion

- Cada ruta asociada a un programa GX8 usa `requirePermission` o
  `requireAnyPermission`, ademas de la sesion autenticada. Empresa y Comunas
  mantienen las excepciones descritas arriba.
- Los detalles comparten pantalla con su cabecera, pero conservan el programa
  historico cuando existe: Exportadora/Productores (15/16) y Monedas/Valores
  (31/32).
- La empresa efectiva siempre proviene de `req.context.empCod`; un `EmpCod`
  enviado por React no cambia el contexto multiempresa.

### Catalogos de consulta

- Comunas permanece como consulta/lupa. No tiene un programa propio en
  `PROGRAM`, por lo que no se publico como CRUD independiente.
- Los catalogos con programa GX8 confirmado ya tienen CRUD. Comunas continua
  siendo una consulta auxiliar sin entrada propia en el menu.

### Exportaciones actuales

Los botones se reutilizan mediante `ListExportButtons`, pero tienen limitaciones
que una IA no debe ocultar:

- Excel genera HTML con extension `.xls`, no un archivo XLSX real.
- PDF abre una vista HTML y el dialogo de impresion; no descarga un PDF desde
  el servidor.
- Ambos exportan solamente las filas cargadas en React.

Se consideran operativos para validacion visual, no listos para produccion.
La solucion final debe exportar el resultado completo filtrado y generar XLSX y
PDF reales.

## Maestros pendientes

La lista activa de `PROGRAM` para el modulo Maestros quedo cubierta. No publicar
los siguientes catalogos hasta confirmar su llamada y comportamiento de
negocio:

1. Multipuerto (`DESTMP`).
2. Envases multipuerto (`ENVMP`).
3. Productos generales (`PRODGEN`).
4. Lineas de embalaje (`MAELINEAEMBALAJE`), cuya tabla no existe en la base
   configurada.

La tabla independiente `MAEmbalaje` fue creada y verificada en la base local
`CONEX` el 2026-10-22 únicamente como estructura SQL
(`database/20261022_maembalaje_2016.sql`); no tiene pantalla, API ni programa
de Seguridad. Su definición y límites pendientes de confirmar para un futuro
CRUD están documentados en [maembalaje.md](maembalaje.md). La migración
histórica `database/20261022_maestros_fam_gru_maeart_2016.sql` queda como
evidencia de la estructura local inicial; las tablas locales `Fam`, `Gru` y
`MaeArt` ya no deben mantenerse como tablas en `CONEX`: la migración
`database/20261022_vistas_maestros_aperp_2016.sql` las reemplazó por vistas de
solo lectura hacia `BDAPERP` y mapeó `GECODEMP` a `EmpCod` cuando el origen lo
contiene. La verificación devolvió 0 filas en `Fam`, 0 en `Gru` y 2 en
`MaeArt`; la segunda ejecución fue idempotente. La tabla `EmbvsMat` fue creada
con `database/20261023_embvsmat_2016.sql`, usando la clave
`(EmpCod, EmbCod, FamFam, GruGru, ArtNum)` y `EmbMatCant decimal(12,5)`. Solo
se agregó FK hacia `MAEmbalaje`, porque `Fam`, `Gru` y `MaeArt` son vistas
externas y no pueden ser referenciadas por una FK.

`GenCor` permanece como servicio transaccional, no CRUD comun. La importacion
Excel de valores de moneda tambien es un proceso especializado y no una
importacion generica del maestro.

## Control de lineas implementado

El WorkPanel `linconfig` se rediseño en `/procesos/control-lineas` como tablero
de monitoreo y edicion. La API `/control-lineas` une `LINEAS` con la
configuracion `LINCONFIG.ConfID=1` y sus catalogos. Usa exclusivamente
`req.context.empCod`, exige el permiso `100/6/11` y devuelve resumen y filtros
por `LinMaquina`.

React presenta tarjetas responsivas verdes o rojas según `LinEstado`, reloj,
estado de conexion y actualizacion automatica cada diez segundos. Una linea
inactiva conserva visibles sus datos configurados porque `LinEstado`,
`LinEstConf` y `ConfEstado` no representan lo mismo.

El encabezado incluye las cajas procesadas de la orden activa de la temporada
activa. La API localiza `TEMP01.TempActiva=1`, selecciona
`ORDPROC.OrdpEstado=1` y cuenta las filas de `CAP001` por
`EmpCod + TempCod + CAPNproc`. No filtra `CAPEst`, porque el cambio posterior a
paletizada o despachada no deja de representar una caja procesada. Sin orden
activa devuelve cero y `Sin proceso activo`.

Las cerezas se animan solo cuando `LinEstado=1`. Al pulsar una tarjeta se abre
un modal con selects dependientes para especie, calibre, envase y
categoria, mas un switch para `LinEstado`. El guardado conserva el permiso de
programa `100/6/11`, valida los catalogos por empresa y actualiza `LINEAS` y
`LINCONFIG.ConfID=1` en una transaccion. Variedad no forma parte del formulario
ni del contrato porque la tabla GX8 original no la almacena.

El boton `+` del filtro abre el alta de linea. El modal solicita maquina,
descripcion, ubicacion, PC, persona opcional, especie, calibre, envase,
categoria y estado. El backend absorbe `Autonumber` y `CreaCabeza`: genera el
siguiente `LinID` por empresa dentro de una transaccion serializable y crea
`LINEAS` junto con `LINCONFIG.ConfID=1`. `EmpCod` y el identificador no se
aceptan desde React.

La eliminacion y la impresion ZPL continúan pendientes. Ver
[configuracion-lineas-tablero.md](configuracion-lineas-tablero.md).

## Consultas de recepcion implementadas

Las consultas `CRecepFrut` y `RRecepFrut` estan implementadas como una unica
pantalla React con reporte; `CRecepciones` se incorporo como vista de resumen y
no como ruta independiente.

El alcance es de solo lectura sobre `MOVFRUT` y su nivel 2 `MOVFRUT1`; no
incluye aun la captura operativa de `Recepciones`/`MovFrut`. La fecha oficial
es `MOVFRUT.MovFecha`, incluso para el detalle. La ruta backend exige permiso
`100/15/1`, toma `EmpCod` de sesion y genera XLSX/PDF completos. Transacciones,
tablas, hallazgos y evidencia se documentan en
[recepcion-fruta-evaluacion.md](recepcion-fruta-evaluacion.md).

El ingreso manual del WorkPanel operativo `Recepciones` esta implementado en
`/recepciones/ingreso`: usa el programa `100/2/1`, acciones 1/2/3, empresa de
sesion, correlativo transaccional, fecha de cabecera y proteccion de lotes
consumidos. Origen usa un `Autocomplete` escribible en el filtro y en la
cabecera. El formulario usa buscadores de catalogo para documento y movimiento
`1/1`; sus resultados presentan la seleccion como icono a la izquierda, y
organiza cada lote en tres filas. El listado inicia filtrado desde la misma
fecha del mes anterior hasta la fecha local de hoy. Por decision funcional,
Grados y Brix no forman parte del formulario; cada lote captura kilos brutos
totales y calcula el peso estimado por envase dividiendo por su cantidad. Los
totales permanecen en `Mov1KilB` y `Mov1KilN`, y el resultado unitario se guarda
en `Mov1Peso`. Por decision funcional, el pesaje automatico y COM1 no se
contemplan. Ver
[recepciones-ingreso-evaluacion.md](recepciones-ingreso-evaluacion.md).
Cada registro de la bandeja y la vista individual permiten descargar un PDF
real generado en Node. El documento corresponde al reporte GX8 `GuiaIng1` e
incluye empresa, cabecera, descripciones de catalogos, observacion, totales y
todos los lotes; no depende de las filas cargadas en React.

El tablero operacional `/recepciones/lotes-tablero` muestra seis fechas, desde
cinco dias atras hasta hoy, y deja `Hoy` seleccionado inicialmente. Al elegir
una fecha reemplaza el area de trabajo con sus productores y lotes de
`MOVFRUT1`, usando como fecha oficial `MOVFRUT.MovFecha`. En fase 1 es de
consulta y reutiliza el permiso del ingreso `100/2/1`. La opcion separada fue
registrada en `PROGRAM` como `100/2/31`, con
`ProgNomGX=wtablerolotesrecep`, mediante
`database/20260811_recepciones_tablero_lotes_menu.sql`.

El control de calidad se abre desde la tarjeta de un lote en un dialogo de
pantalla completa. La cabecera de recepcion es fija y el lote se modela como
`field array` con danos, calibre, color, firmeza y observaciones. El maestro
`MAdanos` fue creado por empresa y especie mediante
`database/20260811_maestro_danos_recepcion.sql`; para cereza (`Especod=1`) se
cargaron los 16 defectos iniciales. El guardado operacional usa `CALRECEP` y
los detalles normalizados `CALRECEPDANO`, `CALRECEPCALIBRE`,
`CALRECEPCOLOR` y `CALRECEPPLAGA`, creados por
`database/20260811_control_calidad_recepcion_operacional.sql`. La ruta
`/recepciones/calidad` lista los controles y reutiliza el mismo formulario en
modos Ver y Editar. El mantenedor se registra como opcion independiente
`100/2/32`, `ProgNomGX=wctrlcalidadrecep`, con acciones crear, modificar
y anular, mediante `database/20260811_control_calidad_recepcion_menu.sql`.
Los programas 31 y 32 deben asignarse expresamente desde Seguridad a los
usuarios o roles correspondientes. El rango por defecto del tablero calcula
`Hoy` con la fecha local del servidor para no adelantarse un dia al cambiar la
fecha UTC.
El 2026-10-27 el mantenedor de calidad adopto la bandeja visual de Anticipos de
APERP: agrupa aplicaciones bajo una cabecera diaria, presenta tres tarjetas por
fila en escritorio, permite desplegar su resumen y filtra automaticamente por
mes y estado de revision. Al seleccionar una tarjeta abre un dialogo que carga
el detalle real y permite aprobar o rechazar con comentario obligatorio. Cada
decision se agrega al historial `CALRECEPREVISION`, aislado por empresa y
control, con usuario y fecha; la ultima decision alimenta tarjetas, indicadores
y exportacion. Solo los controles finalizados pueden revisarse. La migracion
aditiva e idempotente es
`database/20261027_revision_aplicaciones_calidad.sql` y fue aplicada sobre la
base local `CONEX`.
Las tarjetas del tablero consultan `CALRECEP` por la clave completa del lote:
un control vigente las marca como completadas en verde y la ausencia de control
las mantiene pendientes en rojo. Al seleccionar una tarjeta completada se abre
un modal exclusivo de lectura con el ultimo control vigente; una pendiente
continua abriendo el formulario de registro. El mantenedor incorpora filtro general,
fecha, estado y exportaciones Excel/PDF sobre las filas filtradas y cargadas.
El rango de fechas se inicializa desde un mes atras hasta la fecha local de hoy.
Las tarjetas completadas muestran porcentajes de Calidad, Exportacion y
Comercial. En el formulario, Comercial corresponde a la incidencia de danos
sobre la muestra y Exportacion al porcentaje restante; React los presenta como
solo lectura y Node los recalcula antes de persistir.
Calibre, pre calibre, color y firmeza representan cantidades de frutos. La suma
de calibre y pre calibre, y por separado la suma de los colores, debe coincidir
con el tamano de muestra; los porcentajes de distribucion son resultados
calculados y no valores capturados.
Las fotografias de danos se almacenan en `CALRECEPFOTO` como
`VARBINARY(MAX)`, fuera del JSON principal y vinculadas a `CALRECEP`. Se
admiten hasta 10 imagenes JPEG, PNG o WebP de 5 MB por control; el formulario
permite carga multiple y la vista de consulta presenta una galeria.
En dispositivos moviles, `Tomar foto` solicita la camara trasera mediante
`capture=environment`; `Elegir fotos` conserva el selector multiple de galeria.
Ambas alternativas se presentan desde un dialogo compacto de seleccion de
origen, independiente del formulario de pantalla completa.
El dashboard `/recepciones/calidad-dashboard` agrega por periodo y lote los
controles finalizados. Presenta indicadores preliminares normalizados,
segregacion premium, color, calibre, defectos, aprobacion, sanidad y porcentaje
de lotes con virus. Los graficos usan una paleta verde consistente; los
hallazgos de plagas, virus y dipteros se separan en tarjetas visuales y la
observacion general fue reemplazada por tarjetas de conclusiones rapidas.
Cada grafico presenta una conclusion contextual calculada y el cierre incluye
una conclusion general de negocio que combina rendimiento, condicion,
segregacion, defectos y riesgo sanitario.
El informe muestra además las observaciones de calidad por lote, con fecha,
productor, especie y variedad, y las conserva en la impresion/PDF.
El dashboard incluye evidencia fotografica agrupada por lote. Las imagenes se
descargan mediante la ruta autenticada, se esperan antes de abrir la impresion
y se incorporan al PDF del navegador con paginacion especifica para galerias.
Mantiene una conclusion deterministica e impresion optimizada mediante el
dialogo PDF del navegador.
Se publica en Consultas de Procesos como `100/15/15`,
`ProgNomGX=wdashcalidadrecep`; su endpoint usa el mismo permiso específico.
Los calibres del control se despliegan desde el detalle `CALIBRES` de la
especie del lote, filtrado por `EmpCod + Especod`, `calRecepcion=1` y ordenado
por el campo editable `CalOrden`, con `CalCod` como desempate interno. El CRUD
de calibres expone `CalOrden` como `Orden de muestra` y `calRecepcion` como el
selector `Indicador recepcion`. Las migraciones son
`database/20260811_calibres_indicador_recepcion.sql` y
`database/20260907_calibres_orden_muestra.sql`. El dashboard respeta
`CalOrden` en los graficos de distribucion de calibre y color por calibre.
`MAPlagas` parametriza por empresa y especie los hallazgos de tipo `PLAGA`,
`VIRUS` y `DIPTERO`, con orden y estado activo. Su CRUD se integra como detalle
de Especies y el formulario los despliega como seleccion multiple antes de
Observaciones. La migracion es
`database/20260811_maestro_plagas_recepcion.sql`. Para cereza se cargaron
ejemplos concretos mediante `database/20260811_maestro_plagas_ejemplos.sql`;
los nombres genericos de los tipos no se usan como hallazgos seleccionables.
`MAColores` parametriza por `EmpCod + Especod` los colores utilizados en el
control de recepcion, su orden, estado activo y si aportan a la clasificacion
premium. `CALRECEPCOLOR` conserva el codigo historico y agrega `Especod` para
referenciar el maestro. El formulario, la consulta y el dashboard consumen
esta configuracion dinamica. La migracion es
`database/20260812_maestro_colores_recepcion.sql` y el CRUD se presenta como
detalle de Especies.

## Archivos clave

### Backend

- `src/controllers/maestrosController.js`: contratos, campos, claves, filtros,
  busqueda y dependencias de eliminacion.
- `src/Router/maestros.routes.js`: endpoints y permisos por programa.
- `src/services/seguridad.service.js`: login, sesion y permisos efectivos.
- `src/services/seguridadMenu.service.js`: menu autorizado.
- `src/services/seguridadRoles.service.js`: roles y plantillas.
- `src/services/seguridadAsignaciones.service.js`: permisos directos.
- `src/middleware/securityAuthorization.js`: `requirePermission`.
- `database/`: migraciones SQL aditivas y repetibles.

### Frontend

- `src/pages/maestros/gxMaestrosConfig.js`: definicion visual de maestros.
- `src/pages/maestros/gxMaestroCrud.jsx`: CRUD generico y cabecera-detalle.
- `src/api/maestrosApi.js`: mapa de endpoints.
- `src/menu-items/authorizedMenu.jsx`: traduccion de `ProgNomGX` a rutas React.
- `src/routes/MainRoutes.jsx`: rutas protegidas por sesion.
- `src/contexts/AuthContext.jsx`: usuario, empresa y menu de sesion.
- `src/pages/seguridad/`: administracion de Seguridad.

`TEMP_SESSION_CONTEXT` aun existe como valor inicial de configuracion, pero
`gxMaestroCrud.jsx` reemplaza `EmpCod` en ejecucion con `company.empCod` desde
`AuthContext`. El backend sigue siendo la barrera definitiva y nunca acepta una
empresa de pantalla para un maestro multiempresa.

## Como migrar el siguiente maestro

1. Ejecutar `git status --short` en ambos repositorios y respetar cambios
   existentes.
2. Localizar Transaction, niveles, WorkPanel, Report y Procedures en el XPZ y
   el inventario.
3. Escribir la finalidad de negocio con nombre GX, no con nombre generado.
4. Confirmar claves, tipos, largos, reglas, filtros, columnas visibles y
   dependencias de eliminacion.
5. Clasificarlo como global, por empresa o raiz de empresa.
6. Consultar el esquema SQL real. Crear un script aditivo solo si falta una
   estructura confirmada por GX8.
7. Identificar `SistCod`, `Modcod`, `ProgCod` y ruta de `ProgNomGX`.
8. Documentar el objeto en `docs/migration/` antes del cambio funcional.
9. Completar contrato backend, rutas y `requirePermission`.
10. Completar configuracion React, API, ruta y menu dinamico.
11. Mantener nivel 2 dentro del modal de la cabecera.
12. Probar alta, listado, busqueda, actualizacion, eliminacion protegida,
    empresa de sesion y exportaciones. Limpiar datos temporales.
13. Ejecutar pruebas, lint dirigido y build.
14. Actualizar este archivo y `project-review-register.csv`.

## Evidencia verificada

En el tablero Control de lineas, 2026-09-01:

- La migracion SQL repetible se ejecuto sobre `CONEX_MIGRACION` y confirmo las
  dos tablas y el programa `100/6/11`.
- La consulta real devolvio 20 lineas, 15 activas y 5 inactivas, todas
  configuradas y distribuidas en 20 maquinas para `EmpCod=1`.
- La temporada activa real es `2017-2018`; no tiene una orden con
  `OrdpEstado=1`, por lo que el indicador devuelve cero y `Sin proceso activo`.
  El conteo se verifico por el indice existente
  `IND_CAPORDPROC (EmpCod, TempCod, CAPNproc)`.
- La extension de edicion usa cuatro catalogos filtrados, validacion relacional
  y escritura transaccional protegida por el programa.
- La suite backend aprobo 63 pruebas, el lint dirigido del frontend termino sin
  errores y Vite compilo 5.732 modulos.
- La revision visual automatizada quedo limitada por falta de una sesion
  autenticada en los navegadores disponibles; no se usaron credenciales.

En la estandarizacion de fechas del frontend, 2026-08-21:

- Los campos de fecha usan el DatePicker oficial de MUI X con adaptador Moment,
  calendario y formato visible `DD/MM/YYYY`; los formularios y la API conservan
  valores `YYYY-MM-DD`.
- Los filtros de recepciones mantienen el periodo inicial desde un mes atras
  hasta hoy, y una recepcion nueva toma la fecha local actual.
- Se verifico en navegador la apertura del calendario, el valor visible y el
  cambio de fecha; el build completo del frontend aprobo 5.716 modulos.

En los ajustes analiticos del dashboard de calidad, 2026-08-18:

- `Rendimiento proyectado` usa el historico ponderado de muestras del periodo
  y no cambia al seleccionar un lote. `Fruta exportacion` y `Fruta comercial`
  se calculan sobre la seleccion activa como muestra sin dano/con dano y su
  suma es siempre 100%.
- El selector buscable conserva todos los lotes finalizados del rango aunque
  exista un lote activo; seleccionar el lote 394 mantuvo disponibles 394, 395,
  397 y 404 para cambiar el filtro sin volver primero a "Todos".
- La segregacion de calidad se calcula sobre frutos de muestra: fruta con dano
  es la suma de danos y fruta sin dano es muestra menos dano, ambas expresadas
  como porcentaje. Para el lote 394 se verifico 79,4% sin dano y 20,6% con dano.
- Calibre y pre calibre se agregan como numero de frutos por calibre, sin
  normalizarlos nuevamente como porcentajes.
- La distribucion de color toma exclusivamente `CALRECEPCOLORCALIBRE` y presenta
  los frutos rojo claro y rojo oscuro bajo el calibre al que pertenecen.

En la compatibilidad productiva de Consulta recepcion de fruta, 2026-08-18:

- El resumen dejo de usar `STRING_AGG`, funcion no disponible en SQL Server
  2016. Los lotes y su estado de calidad se concatenan con `STUFF` y
  `FOR XML PATH`, conservando el mismo contrato para React.
- La consulta exacta del error productivo devolvio localmente seis recepciones
  y mantuvo `lotsText`, `lotQualityText` y el conteo de lotes pendientes.
- Se agrego una prueba que impide reintroducir funciones de agregacion JSON o
  `STRING_AGG` incompatibles con SQL Server 2016.

En la configuracion PWA, 2026-08-18:

- El manifiesto PWA usa la base configurada por ambiente: en produccion su
  `id`, `start_url` y `scope` son `/co/`, en lugar de la ruta legada `/free/`.
- La PWA queda en espanol, con identidad visual, actualizacion automatica del
  service worker, limpieza de caches antiguos y metadatos de instalacion iOS.
- Los recursos favicon y apple-touch-icon respetan la ruta base de Vite.

En las validaciones de control de calidad, 2026-08-15:

- Se aplico `database/20260815_color_recepcion_por_calibre.sql`; la captura
  nueva persiste color por calibre sin modificar `CALRECEPCOLOR` historica.
- Backend rechaza danos y firmeza sobre el tamano de muestra; calibre, pre
  calibre y las dos distribuciones de color deben sumar exactamente 100%.
  Exportacion/comercial no pueden superar 100%.
- React valida esas reglas en cada ingreso, marca campos/totales en rojo,
  informa la sección afectada y deshabilita Guardar mientras exista un error.
- La estructura historica `CALRECEPCOLOR` se conserva en base de datos por
  compatibilidad, pero no se presenta en ingreso, lectura ni dashboard porque
  no permite relacionar el color con un calibre. Esas vistas usan
  exclusivamente `CALRECEPCOLORCALIBRE`.
- Se aplico `database/20260815_control_calidad_porcentaje_calidad.sql`; el
  porcentaje de calidad se deriva de muestra menos incidencia de danos y queda
  persistido en `CALRECEP.CalRecPorCalidad`.
- El resumen y detalle de recepcion de fruta, y el listado de controles de
  calidad, presentan ese porcentaje dentro del chip de cada lote; los listados
  de fruta toman el ultimo control vigente y omiten el indicador cuando no hay
  control asociado.
- La suite backend aprobo 31 pruebas.

En la mejora de trazabilidad recepcion-calidad, 2026-08-14:

- El ingreso manual devuelve y presenta todos los lotes de cada cabecera sin
  consultas N+1.
- El detalle de Recepcion de fruta conserva una fila por `MOVFRUT1` y enlaza
  el ultimo `CALRECEP` no anulado usando la llave GX completa.
- El resumen agrupa visualmente sus lotes y muestra cuantos siguen pendientes;
  solo un control finalizado descuenta el lote del indicador.
- Una consulta real en SQL Server confirmo las guias `465465465` y `11124`
  con sus lotes, y los lotes `394` y `395` con controles finalizados.
- La suite backend aprobo 27 pruebas, ESLint dirigido termino sin errores y el
  frontend compilo correctamente con Vite.

En la ola de consultas de recepcion, 2026-08-04:

- `verify:recepcion-fruta` comprobo contra SQL Server resumen, detalle y
  exportaciones reales para la temporada activa.
- La fecha del detalle se obtuvo de `MOVFRUT.MovFecha`; la prueba automatizada
  impide volver a filtrar por `MOVFRUT1.Mov1Fecha`.
- La suite backend aprobo 11 pruebas y el frontend compilo 5.434 modulos.

En la ultima ola, 2026-08-02:

- Se completaron 13 pantallas de cabecera y cuatro relaciones de detalle.
- `npm run verify:pending-masters` comprobo alta, cambio y eliminacion real en
  SQL Server para todos los contratos nuevos y termino sin residuos.
- Las cascadas GX de `TIPMOV1` y `PARAMGE1` se verificaron al eliminar la
  cabecera dentro de una transaccion.
- La suite backend paso 8 pruebas y el frontend compilo correctamente con Vite.

En la ola anterior, 2026-07-30:

- `DESTINOS.DestNMP` fue agregado y verificado con largo 30.
- CRUD real de Condiciones, Origenes y Destinos paso alta, busqueda,
  modificacion y eliminacion sin dejar registros temporales.
- Origen ignoro una empresa enviada por pantalla y uso `EmpCod=1` de sesion.
- Backend: 5 pruebas automatizadas aprobadas.
- Frontend: build de Vite aprobado con 5425 modulos.
- ESLint dirigido termino sin errores; persisten advertencias de finales CRLF
  preexistentes en el repositorio.

La capa de Seguridad y los maestros anteriores tienen evidencia detallada en
sus documentos de modulo. No extender esta evidencia a objetos que no fueron
probados.

En la separacion del maestro de impresoras por linea, 2026-09-30:

- la consulta real devolvio las 21 lineas de la empresa 1, incluidas 20 sin
  configuracion y una con `ConfImpresoras`;
- lectura y escritura del maestro exigen el programa propio `100/6/12`, mientras
  el diseñador conserva su consulta de impresoras configuradas;
- la suite backend aprobo 81 pruebas, ESLint dirigido termino sin errores y el
  frontend compilo 6.033 modulos.

## Definicion de terminado

Un objeto queda `READY` solo cuando:

- nombre y finalidad GX estan confirmados;
- tabla, clave y niveles coinciden con GX8 y SQL Server;
- empresa proviene de sesion cuando corresponde;
- listado, filtros y formulario respetan el objeto antiguo;
- CRUD y dependencias fueron probados;
- ruta backend esta autorizada por programa;
- menu dinamico resuelve su `ProgNomGX`;
- exportaciones cumplen el alcance declarado;
- pruebas y evidencia quedaron documentadas;
- inventario y estado vigente fueron actualizados.

## Vistas de origen para guías centralizadas en APERP (2026-10-07)

Actualización 15-10-2026: se creó y aplicó en CONEX local el sistema `120 Procesos SAG`, módulo `1 Operacional`, con Folios Procesados, Inspecciones y Despachos SAG. Las rutas de Inspecciones y Despachos SAG conservan su política propia. Desde el 2026-11-24, `/procesos-sag/folios-procesados` dejó de aceptar el programa alternativo `120/1/1`.

Actualización 27-10-2026: se preparó `database/20261027_ingreso_tarjas_menu.sql` para agregar `120/1/4 Ingreso de Tarjas` como acceso directo. El SQL quedó como antecedente histórico y no fue ejecutado en producción desde este repositorio. Desde el 2026-11-24, la API y React no aceptan ese programa: todo Folios Procesados usa exclusivamente `100/2/9`.

Actualización 15-10-2026: se agregó en CONEX local el sistema `130 Guias electronicas`, módulo `1 Operacional`, programa `1 Guías de Despacho`. La migración `database/20261015_guias_electronicas_menu.sql` copia únicamente los permisos ya existentes para `wguiasd` (100/2/20 o 70/6/3), y el menú web prioriza la nueva agrupación. La ruta sigue abriendo la misma pantalla central de APERP; su administración electrónica permanece en el sistema de APERP y conserva permisos separados. En desarrollo, Conex usa `VITE_APERP_GUIDES_URL` para apuntar al frontend APERP cuando ambos corren en puertos distintos.

Actualización 13-10-2026: `wguiasd` conduce al módulo operativo `/co/guias/electronicas`. Conex emite un acceso de un solo uso para la empresa y usuario autenticados; APERP lo canjea por una sesión breve limitada a Guías. El listado combina el histórico Conex con los borradores centrales, y el formulario puede precargarse desde Packing List o despacho comercial antes de guardar en APERP. La empresa requiere homologación explícita en `ge.ConexEmpresaMap`; el navegador no la selecciona. La emisión electrónica continúa deshabilitada hasta validar el sandbox Púlsar DTE 52. Ver [guias-origen-conex.md](guias-origen-conex.md).

Actualización 25-11-2026: la grilla compartida de Guías muestra el código de sucursal de los borradores APERP y permite filtrar por los códigos presentes. El histórico Conex no aporta sucursal en su vista de origen y muestra ese campo vacío.

Se crearon y verificaron cuatro vistas `integracion.vGuia*Origen` y `integracion.vPackingCabeceraOrigen` en la base local CONEX. Exponen cabecera, detalle histórico, cliente y cabecera de packing para lectura futura desde APERP; no generan guías ni cambian estados de migración GX. La base APERP local pudo consultar la vista de cabeceras entre bases. El detalle físico de packing sigue sin identificar. Evidencia y límites: [guias-origen-conex.md](guias-origen-conex.md).

La integración productiva de Guías requiere que `VITE_APERP_GUIDES_URL` apunte al frontend APERP realmente publicado, que APERP vea la base CONEX mediante `CONEX_DATABASE`, que el principal SQL tenga permisos mínimos sobre `integracion.GuiaAcceso` y las vistas de precarga, y que exista la homologación legal activa en `ge.ConexEmpresaMap`. El valor relativo `/nuevo/...` solo es válido cuando APERP está publicado por el mismo proxy y host de Conex. La configuración detallada y las pruebas de diagnóstico están en [guias-origen-conex.md](guias-origen-conex.md).

## Guías: modalidad por empresa y separación de origen (2026-10-29)

Implementado localmente el parámetro `PARAMGE1` 60/15 (1 XML, 2 API), leído por
empresa de sesión y transmitido a APERP mediante el ticket de integración.
Empresa CONEX 1 configurada con valor 2; no se cambian parámetros existentes.
Aplicada migración `20261029_guias_modalidad_60_15.sql`; pruebas 2/2 correctas.
APERP restringe guías al origen/empresa autorizados y ofrece modalidad XML por
separado. Sin emisión real ni despliegue productivo. Detalle actualizado en
[guias-origen-conex.md](guias-origen-conex.md). No se cambia a validado el estado
de los objetos GeneXus: pendiente comparación con guía real Psoto.

## Dashboard de producción en línea (2026-11-24)

Implementado localmente `/dashboard/produccion` y
`GET /backendDocker/dashboard-produccion`, ambos protegidos por el programa
`100/15/20`. La empresa proviene exclusivamente de la sesión. La consulta toma
la orden no cuadrada más reciente de la temporada activa, priorizando la orden
en proceso, y actualiza la pantalla cada 30 segundos.

El tablero presenta kilos ingresados y procesados, cajas leídas, variedades,
distribución por calibre y calidad de los lotes ponderada por
`ORDPROC1.Ordp1Kilos`. Exportación se estima como kilos `CAP001` sobre kilos
ingresados y Comercial como su diferencia contra 100. Los pallets se calculan
con redondeo inferior usando `PARAMGE1 70/1` de la empresa. El parámetro ausente
o no positivo produce un error de configuración explícito y nunca usa un valor
fijo. La migración `database/20261124_dashboard_produccion.sql` completa
`ProgNomGX=wdashproduccion` sin conceder permisos automáticamente. Detalle en
[dashboard-produccion.md](dashboard-produccion.md).

La visibilidad del acceso se resuelve directamente por la asignación efectiva
del programa `100/15/20`. React no depende de `ProgNomGX`, `ProgIDmenu` ni de
acciones adicionales para publicar `/dashboard/produccion`, y el constructor
del menú backend no descarta este programa por `ProgTipo`.
