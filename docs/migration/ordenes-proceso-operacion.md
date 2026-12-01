# Operacion de ordenes de proceso

Fecha de revision: 2026-10-21.

Estado: alta y modificacion implementadas.

## Cambio de estado — 2026-11-24

La pantalla `/ordenes-proceso/cambio-estado` implementa el procedimiento GX8
`CamEstProc` bajo el programa `110/2/3`. Permite ingresar el N° de una orden,
consultar su estado actual en la temporada activa de la empresa autenticada,
seleccionar un nuevo estado (`0` Ingresada, `1` En proceso, `4` Cerrada, `5`
Cuadrada u `8` Anulada) y guardar el cambio.

El backend protege la consulta y la actualización únicamente con la asignación
del programa `110/2/3` al menú del usuario. La actualización se ejecuta en una
transacción serializable y modifica exclusivamente `ORDPROC.OrdpEstado`; no
actualiza fechas, usuario, totales, movimientos ni detalles de la orden. La
migración de catálogo es `database/20261124_ordenes_proceso_cambio_estado_menu.sql`;
la asignación de cada usuario debe quedar en `ASIGSIST`, `ASIG` y `ASIGPROG`.

Verificación de menú del 2026-11-24 en `CONEX` local: el programa `110/2/3`
estaba clasificado como `ProgTipo=0` (Sistema), aunque ya estaba asignado a
`ADMINFULL` y a sus usuarios. Se corrigió únicamente `ProgTipo` a `1` (Usuario).
`getAuthorizedMenu` confirmó la opción para `MANDRADE`, `AANDRADE` y `DANNY`,
empresa 1. La ruta guardada `/ordenes-proceso/cambio-estado` se conservó.

## Alcance

La pantalla `/ordenes-proceso/operacion` migra el WorkPanel GX8
`OrdenProcINS`. Selecciona saldos disponibles de recepciones manuales y crea
`ORDPROC`, su detalle `ORDPROC1` y el movimiento de salida asociado en
`MOVFRUT/MOVFRUT1`, siempre dentro de una transaccion serializable.

La empresa y el usuario provienen de la sesion. La operacion reutiliza el
programa `110/2/2`. Por decisión operacional, el acceso al programa habilita
el conjunto completo de acciones de la pantalla; no se exige `ProgOPCod`
adicional para crear, modificar, eliminar o cambiar el estado.

## Presentacion operacional

- Al editar, los botones `Guardar` permanecen habilitados después de quitar
  el último lote, una vez cargada la orden. `Datos del proceso` conserva la
  variedad aun sin lotes. El backend acepta explícitamente `lots: []`, elimina
  `ORDPROC1` y la salida `90/90` de `MOVFRUT/MOVFRUT1`, conserva productor y
  especie de cabecera y deja envases y kilos en cero dentro de la misma
  transacción. El alta continúa exigiendo al menos un lote. Una solicitud sin
  la lista `lots` se rechaza para evitar borrados por payload incompleto.
- El ADM `/maestros-gx/ordenes-proceso-adm` usa el patrón de listado
  operacional de CONEX: banner verde, temporada activa automática, rango inicial
  de los últimos 30 días, indicadores clicables, filtros en una línea y búsqueda
  con debounce integrada en la grilla. Excel, PDF y `Nueva orden` se ubican en
  el banner; se retiraron los botones manuales Buscar y Limpiar y el distintivo
  técnico de nivel GX.
- Los filtros de fecha permiten extremos abiertos y el backend aplica realmente
  fecha, especie, variedad, estado y búsqueda general sobre `ORDPROC`. La grilla
  presenta nombres de especie, variedad, productor y exportadora, además de los
  estados con sus etiquetas de negocio. Tarjetas, tabla y exportaciones se
  calculan desde el mismo conjunto filtrado.
- Cada lote destaca en verde la **Cantidad restante**, mostrando en tamaño
  principal envases y kilos disponibles antes de seleccionar.
- La columna `Acciones` calcula su ancho según las operaciones visibles en el
  conjunto cargado y usa botones compactos, evitando recortes cuando las
  órdenes finalizadas muestran informe, lecturas y cuadratura.
- La cantidad ya utilizada permanece separada para no confundir saldo con
  consumo historico.
- Despues de confirmar un alta, React presenta un dialogo con el numero de
  orden generado como dato principal y resume temporada, fecha, productor,
  variedad, exportadora, etiqueta, lotes, envases y kilos persistidos.
- La respuesta usada por el dialogo es la devuelta por Node despues del
  `COMMIT`; React no calcula ni anticipa el correlativo `Ordpnum`.
- El mismo resumen se descarga como PDF individual desde el dialogo de alta y
  desde las acciones del ADM. Node lo genera desde `ORDPROC/ORDPROC1`, con el
  numero de orden destacado, datos registrados, totales y lotes seleccionados.
- El alta persiste `ExpCod`; anteriormente se solicitaba la exportadora pero el
  `INSERT` inicial no incluia esa columna. Los registros historicos sin valor
  se presentan como no informados.
- El ADM conserva `ProdCod` y `ExpCod` como claves de `ORDPROC`, pero presenta
  `PRODUCTORES.ProdNom` y `EXPORT1.ExpNom` en la grilla y en sus exportaciones.
  Las acciones de cada fila usan iconos de tamano medio, centrados verticalmente
  respecto de la fila.
- El ADM ofrece acciones separadas para consultar el estado CAPCAJAS e iniciar
  o terminar el proceso. El icono CAPCAJAS permanece visible en cada fila y
  resume por color y texto si no hay lecturas, si la lectura está activa o si
  terminó, junto con la cantidad de cajas registrada. La
  confirmacion reutiliza el detalle persistido de la orden. Al iniciar registra
  fecha, usuario y hora de apertura; impide iniciar estados distintos de
  `Ingresada` y rechaza una segunda orden activa en la misma empresa y
  temporada. Terminar abre una confirmación con total de cajas, kilos, envases,
  calibres y primera/última lectura; registra la hora de término y deja la orden
  en estado 4 (`Cerrada`), igual que el cierre de `CAPCajas02`.
- La accion `Visualizar` abre un dialogo amplio de solo lectura. Presenta los
  25 campos persistidos de la cabecera en tarjetas de identificacion,
  configuracion, cantidades y auditoria; debajo conserva el `DataGrid` de
  detalle con lote, calidad, especie, variedad, productor, envases y kilos.
- La columna de acciones conserva siempre el icono de estado/consulta CAPCAJAS;
  los estados 0 y 1 agregan iniciar o terminar proceso. El icono abre a pantalla completa la consulta
  paginada de `CAP001`, con resumen, exportacion y ciclo por caja.
- La primera etapa operativa de `CuadraProc` permite cuadrar órdenes cerradas
  (estado 4) desde el mismo diálogo. Compara `ORDPROC` con las lecturas de
  `CAP001`, permite clasificar por especie y variedad cada diferencia como
  fruta comercial o desecho, recalcula kilos y envases en vivo y exige que la
  clasificación complete el saldo antes del cierre. El
  caso sin lecturas muestra una advertencia reforzada y requiere confirmación
  explícita. El backend vuelve a leer y bloquear la orden y sus lecturas dentro de una
  transacción serializable, actualiza los totales y el estado 5 en `ORDPROC` e
  inserta las líneas automáticas `1/50` en `FCOMERCIAL`. Las órdenes ya
  cuadradas se muestran solo en consulta. Desde esa consulta se pueden exportar
  PDF y Excel. La reapertura exige un motivo de 10 a 200 caracteres, registra
  los totales anteriores en `ORDPROC_CUADRATURA_AUDIT`, elimina exclusivamente
  los movimientos comerciales automáticos `1/50` y devuelve la orden al estado
  4. Esos movimientos también quedan protegidos contra edición o anulación en
  el módulo Fruta Comercial.
- `database/20261026_cuadratura_auditoria_2016.sql` crea de forma idempotente la
  bitácora de cierres y reaperturas y su índice por orden. Debe ejecutarse antes
  de desplegar esta versión en una base que todavía no la tenga.
- El 2026-10-26 se verificaron cierre y reapertura reales sobre SQL Server local
  usando la orden `2017-2018 / 169` dentro de transacciones forzadas a rollback;
  ambas rutas completaron y la orden permaneció en estado 4 sin cambios.
- Se recuperó la codificación del XPZ para el ADM: 5 corresponde a `Cuadrada`
  y 8 a `Anulada`. Las tarjetas y etiquetas del listado usan esos estados.
- Las órdenes finalizadas y cuadradas ofrecen una acción independiente
  `Informe de proceso`. El PDF reproduce `InfProceso01` del XPZ: identificación
  de empresa, proceso, productor, ubicación, horarios y lotes; detalle de
  `CAP001` con Envase, Categoría, Calibre, Cajas, `% Cajas` y Kilos; resumen
  con Ingresados, Exportación, Comercial, Desecho, Merma y `% Rendimiento`;
  y consolidado por categoría con cajas y porcentaje. Al final agrega dos páginas
  analíticas calculadas por el backend: barras de kilos por calibre con el porcentaje
  de cajas, torta de cajas por calibre, línea de kilos ingresados versus exportación,
  comercial, desecho y merma, indicador de rendimiento y tres conclusiones dinámicas
  sobre calibres líderes, aprovechamiento comercial y pérdidas. Los gráficos se
  generan también para procesos sin capturas, mostrando el estado sin datos. No
  reemplaza el comprobante de alta ni el reporte operativo de cuadratura.

## Regla de saldo

Node vuelve a consultar y bloquear el lote antes de guardar. Rechaza una
seleccion si envases o kilos superan el saldo disponible, aunque la pantalla
haya mostrado un valor anterior. El protagonismo visual del saldo no reemplaza
esta validacion transaccional.

## Verificacion 2026-10-21

- La consulta real del ADM en `CONEX_MIGRACION` devolvio para la orden 176
  `ProdNom=GUILLERMO DONOSO` y `ExpNom=RIO DUERO`, en lugar de los codigos 7 y
  6 mostrados anteriormente.
- El frontend compilo 6.033 modulos y el lint dirigido de
  `gxMaestroCrud.jsx` termino sin errores.
- La homologación del listado compiló el frontend completo y el conjunto de
  pruebas Node terminó correctamente. Se verificó además la sintaxis del
  controlador y el lint dirigido sin errores (persisten advertencias Prettier
  históricas en los archivos genéricos).

### Cierre de validación del listado (2026-10-21)

- Se eliminó el truncamiento de 500 filas del ADM; la temporada es obligatoria
  y el listado carga el conjunto filtrado completo para grilla, tarjetas y
  exportaciones. La paginación visual vuelve a la primera página al filtrar.
- Un rango invertido deja tabla y tarjetas vacías y bloquea exportación.
  Los reportes identifican explícitamente los límites de fecha abiertos.
- Verificación de solo lectura en la base configurada: 29 órdenes en temporada
  activa; hasta 31/08/2026: 27; desde 01/08/2026: 6; agosto: 4; estado 0: 5;
  búsqueda 175: 1. Se contrastaron los resultados con el conjunto completo.
- Safari: búsqueda automática 175, limpieza de ambas fechas, tarjeta Ingresadas
  y selector de columnas comprobados en la ruta real. No se alteraron órdenes.
- 174 pruebas Node aprobadas, incluyendo tres pruebas de regresión del listado;
  ESLint dirigido sin errores y build completo aprobado.
- Se conserva el exportador compartido: Excel es HTML con extensión .xls y PDF
  usa la impresión del navegador. Incluye todas las filas filtradas cargadas,
  pero no equivale a XLSX nativo ni reemplaza el comprobante PDF oficial.
