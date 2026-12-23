# Repaletizajes

## Objeto GeneXus y propósito

La pantalla corresponde al WorkPanel GX8 `Repaletizajes` (`wrepaletizajes`),
que consulta la cabecera de la transacción `Repaletizaje` y sus dos niveles
dependientes. El programa está registrado como `SistCod=100`, `ModCod=20`,
`ProgCod=2` y se protege con ese permiso.

## Operación contrastada con repaletizaje.xpz

El WorkPanel de fruta inspeccionada llama a `Rep01`, `RepBajar`, `RepSubir`,
`RepAgregar`, `DetFolio`, `FinRepa`, `AnulaRepa`, `RepaV2` y `ArchiRepa`.
Los procedimientos con sufijo `_RF` trabajan sobre folios procesados y el
WorkPanel de fruta inspeccionada no los invoca.

- **Alta.** Fecha y autorizador permiten iniciar la primera acción. `CreaRepa`
  asigna el correlativo interno REPINT. CONEX también admite guardar un borrador
  con varios folios de origen y registrar sus bajas en la misma transacción.
  El autorizador se busca en DESPAAUTO por empresa de sesión y DAVig=1.
- **Bajar.** El folio debe pertenecer a una inspección aprobada y estar sin
  despachar. El límite es Sol3CajasDes. La baja registra un movimiento negativo
  y deja cajas disponibles en PS_SALREP01. Un correlativo ya registrado en
  PS_SALREP02 para el operador y documento no vuelve a aportar cajas.
- **Subir.** La grilla editable corresponde a las reservas del operador,
  empresa, temporada y documento. Se relaciona cada combinación de atributos
  con el correlativo existente o se asigna uno nuevo. Una baja en el mismo
  folio bloquea la subida. La selección de cajas consume el saldo de la reserva.
- **Agregar.** El folio nuevo recibe cajas de esa misma reserva. El usuario
  indica el número visible de la solicitud aprobada (SolnumI) y se guarda
  la clave interna (SolNum). La operación rechaza un folio ya utilizado.
- **Altura y base.** Con EmpTReg=1, el operador selecciona valores de TIPALT y
  TIPBPA de su empresa. Con el indicador desactivado se usan los del folio de
  origen y se asigna cero a un folio nuevo.
- **Detalle.** La acción por folio muestra correlativos, fechas, atributos de
  la fruta y cantidades originales, repaletizadas y para despacho.
- **Quitar.** RepEliFol libera los movimientos pendientes del folio. Una reserva
  que ya tiene cajas ocupadas impide quitar el origen.
- **Finalizar.** FinRepa aplica cantidades por correlativo a SOLICITUDES3 y
  totales por folio a SOLICITUDES2. CONEX calcula `Sol2KilosDes` y
  `Sol3KilosDes` con `REP1CajasRep * (COALESCE(EnvPesoSag, EnvPeso) - EnvDestare)`,
  igual que el ingreso de tarjas; `EnvPeso` solo respalda un peso SAG nulo.
  Persiste el importe aplicado en `REP1KilosRep`, cambia a estado 1 y asigna
  el correlativo REPA. El XPZ original usaba `EnvPeso - EnvDestare`.
- **Ventana de pallet.** El XPZ también contiene `FinRepa_RF`, que suma el
  movimiento a `FOLIOSPROC1.FP2Cajas`, conserva la cantidad previa en
  `Fp2CajasO` y fija `FP2CajasRep` al crear un detalle nuevo. CONEX aplica
  esa forma al finalizar, en la misma transacción que `FinRepa`. Si el folio
  no existe en folios procesados y recibe cajas, crea su cabecera y detalle.
  La ventana de impresión usa `SOLICITUDES2/3` para presentar el saldo de
  folios procesados afectados por repaletizajes históricos que se finalizaron
  antes de esta sincronización.
  `database/20261218_repaletizaje_ventana_sync.sql` agrega
  `REPImpresionSync`. El backend comprueba su existencia antes de sincronizar
  `FOLIOSPROC1`; en una base sin esa migración finaliza sobre `SOLICITUDES2/3`
  y la ventana sigue mostrando el saldo vigente. Al anular solo se revierten
  en `FOLIOSPROC1` los cierres que CONEX marcó como sincronizados.
- **Anular.** Se bloquea la operación si un folio fue despachado. En un
  documento finalizado se revierten los saldos por folio y correlativo usando
  `REP1KilosRep`. Para cierres históricos sin kilos persistidos se usa el
  cálculo antiguo con `EnvPeso`. En un documento en proceso solo se liberan
  movimientos pendientes. La cabecera queda en
  estado 5 y se retiran sus niveles dependientes en la misma transacción.
- **Salidas.** RepaV2 distingue folio original y de salida, informa los totales
  y muestra el número visible de inspección. Agrupa los folios por especie,
  mostrando cada especie una vez por sección y sus totales en una página
  independiente. ArchiRepa usa el parámetro 20/30
  como código de planta. Emite una cabecera (planta de 4 dígitos y conteo de
  4), una línea por folio y el terminador `&&`. Cada línea contiene acción
  A/E/M, número visible de solicitud (5), folio (10), cajas (4), especie SAG
  (8), destino (3) y fecha de solicitud (AAAAMMDD).

Se conserva el permiso del programa 100/20/2 para consulta y operación.
El selector remoto de autorizador y los diálogos web siguen el diseño CONEX.

## Homologación del listado operacional (2026-10-21)

El listado usa el patrón operacional compartido: banner con temporada activa,
indicadores por estado, filtros reactivos con fechas abiertas, búsqueda general
en la tabla y exportaciones Excel/PDF del conjunto filtrado completo. Las
acciones históricas PDF y Archivo por fila se conservan sin cambios.
