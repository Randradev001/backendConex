# Lista de Precios

## Lista por consignatario

El listado principal en `/facturacion/lista-precios` toma los consignatarios de `CONSIG` para la empresa autenticada. Para cada uno cuenta los calibres por especie con y sin precio a la fecha consultada. Con un envase filtrado, la cobertura corresponde a ese envase. Con todos los envases, un calibre cuenta como valorizado cuando tiene al menos un envase con precio vigente en la moneda seleccionada.

Al abrir un consignatario, la grilla del diálogo muestra cada combinación de especie, calibre y envase. El usuario escribe el valor unitario en la fila. Los precios nuevos usan las fechas indicadas y las ediciones conservan la vigencia existente.

**Carga masiva Excel** descarga un `.xlsx` con las hojas `Precios` y `Ejemplos`, con dos filas ilustrativas en la segunda. La importación lee `Precios`, valida catálogos, precio y vigencia por fila y aplica el lote en una transacción. Una misma presentación y vigencia actualiza el precio. Un solapamiento de vigencias distintas impide guardar el lote. Se admiten hasta 1.000 filas y 2 MB por planilla.

**Precio masivo** muestra cuántas presentaciones y consignatarios coinciden con los filtros activos, incluidas todas las páginas. Aplica el mismo monto y moneda a los precios existentes y a las presentaciones sin precio. Las vigencias existentes se conservan. Las fechas del diálogo se aplican a los precios nuevos. Comparte las validaciones y el guardado transaccional de la carga Excel.

`database/20261221_lista_precios_consignatarios.sql` crea `LISTPRECIOSCONSIG`. Su clave usa `EmpCod + ConsCod + Especod + Calibre + EnvCod + MonCod + LSPFecD + LSPFecH`. APERP consulta esa tabla para la valorización de exportación y guarda el consignatario aplicado en la trazabilidad. La lista histórica por cliente continúa disponible desde el encabezado. Los precios históricos permanecen asociados a sus clientes originales.

## Alcance

El WorkPanel GX8 `Lprecio` lista y mantiene la Transaction `ListPrecios`,
descrita como `Lista de Precios` dentro de Factura. La primera etapa web publica
el listado operacional en `/facturacion/lista-precios`, protegido por el
programa histórico `100/9/10` (`wLPRECIO`).

La tabla propietaria es `LISTPRECIOS`. Su clave GX8 está compuesta por
`EmpCod + CliCod + Especod + Calibre + EnvCod + LSPFecD + LSPFecH + MonCod`.
`EmpCod` siempre proviene de la sesión autenticada. El listado resuelve los
nombres desde `CLIENTES`, `ESPECIES`, `ENVCAT` y `MONEDAS`; `CALIBRES` conserva
la relación de especie y calibre para la futura transacción.

Los límites del formulario conservan los atributos GX8: `CliCod` admite cinco
dígitos, `Especod` y `EnvCod` tres, `MonCod` dos y `Calibre` diez caracteres.
`LSPPrecioU` mantiene precisión total de 13 posiciones y ahora admite hasta
cuatro decimales, por lo que su máximo validado es `999999999.9999`.

## Comportamiento de la primera etapa

- El rango inicial conserva los últimos 30 días del WorkPanel GX8. El rango y
  la vigencia de los indicadores toman la fecha de `America/Santiago`.
- Las fechas se aplican por solapamiento de vigencia: un precio se incluye
  cuando `LSPFecH >= Desde` y `LSPFecD <= Hasta`.
- Cada extremo puede limpiarse para formar un intervalo abierto.
- Cliente, especie, envase, moneda y búsqueda general se aplican en backend.
- Indicadores, grilla, diálogos de indicadores y exportaciones usan el mismo
  conjunto filtrado. Los indicadores muestran total, vigentes hoy, vigentes
  que vencen dentro de 30 días, vencidos y anulados. El total paginado cuenta
  todos los registros que cumplen el estado seleccionado.
- El precio unitario se identifica con `US$` para dólar (`MonCod=1`) y con `$`
  para peso chileno (`MonCod=0`).
- La pantalla no usa ni muestra temporada porque `LISTPRECIOS` no tiene
  `TempCod`.
- `CliCod=0` se presenta como `General`.
- `LSPIndTodos` se conserva como `Sí/No`; su efecto adicional de negocio queda
  pendiente de confirmar y no se inventa en React ni Node.
- Agregar, Visualizar y Modificar reutilizan un único formulario en `Dialog`.
  En modificación la clave compuesta queda bloqueada y solo cambian precio e
  indicador Todos.
- Anular reemplaza a Eliminar: conserva la fila, registra usuario y fecha, la
  muestra con estado Anulado y bloquea modificaciones posteriores.

Excel y PDF son las ayudas generales del listado: Excel continúa siendo HTML
con extensión `.xls` y PDF usa el diálogo de impresión del navegador. Ambos
recuperan el conjunto filtrado completo, no solo la página visible.

## Transacción y autorización

El backend valida cliente general o de empresa, especie, calibre perteneciente
a la especie, envase, moneda, precio positivo con hasta cuatro decimales, orden
de fechas y duplicidad de la clave completa. Las acciones vigentes de `PROGRAM1` son Crea 1, Modifica 2 y
Anula 3. Esta correspondencia prevalece sobre la inversión 2/3 observada en el
evento del XPZ, porque coincide con las asignaciones administradas actualmente.

La anulación usa las columnas aditivas `LSPAnulado`, `LSPLoginA` y `LSPFecA`.
Creación y modificación registran sus propios usuario y fecha. No se cambia la
clave GX8 ni se elimina información histórica.

## Base de datos y compatibilidad

La base verificada contiene la estructura GX8 completa y 20 registros de la
empresa 1. Los instaladores de 2026-08-15 tenían una definición auxiliar de
solo tres columnas. `database/20261022_lista_precios_compatibilidad_2016.sql`
completa instalaciones parciales sin borrar datos y agrega el índice de empresa
y vigencia. Los instaladores base también quedaron corregidos para instalaciones
nuevas.

## Evidencia 2026-10-22

- Consulta real sin rango: 20 registros; 20 vencidos y ninguno vigente.
- Solapamiento 15/11/2017 a 20/11/2017: 9 registros.
- Intervalo abierto desde 15/11/2017: 9 registros.
- Intervalo abierto hasta 25/11/2013: 11 registros.
- Seis pruebas unitarias validan rango inicial, intervalos abiertos, rango
  invertido, estados, normalización de la transacción y sus validaciones.
- Una prueba CRUD real agregó, modificó y anuló un precio temporal, verificó
  precio, estado y usuario de anulación, y eliminó exclusivamente ese registro
  de prueba al finalizar.
- El lint dirigido del frontend terminó sin errores.

## Evidencia local 2026-12-18

- La consulta abierta encontró 21 precios históricos vencidos. Con páginas de
  cinco filas filtradas por estado, el total se mantuvo en 21.
- Se cargaron ocho precios de prueba de US$ 2,50 para la empresa 1, el cliente
  115, cerezas y envase 3. Su vigencia es el 18/12/2026 y quedaron registrados
  con `TEST4955` en la copia local.
- La prefactura de exportación de la guía 4955 en APERP local valorizó 7.680
  cajas en US$ 19.200 y $19.445.760 CLP. Al preparar juntas las guías 4955,
  4954 y 4951, APERP consolidó 23.040 cajas en ocho líneas con un total de
  US$ 57.600 y $58.337.280 CLP. Ambas consultas usaron un dólar de $1.012,70
  CLP del 18/12/2026. Las tres guías quedaron disponibles en Por facturar.

## Precios de ejemplo locales del 21/12/2026 al 31/12/2026

- Se cargaron 27 precios de US$ 2,50 por caja en `CONEX.dbo.LISTPRECIOS`, empresa 1, con el usuario de auditoría `TESTPREFA`. La carga cubre los clientes 89, 115 y 116 y conserva los 29 precios anteriores.
- La valorización real de APERP local confirmó 18 guías de exportación pendientes. Para los calibres históricos se usó el código registrado en cada guía, pues es el que compara APERP en la búsqueda de precios.
