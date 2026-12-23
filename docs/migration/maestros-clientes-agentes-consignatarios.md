# Migracion de Clientes, Agentes y Consignatarios

Estado: implementado y verificado para la etapa de migracion.

Implementacion principal:

- backend: `src/controllers/maestrosController.js` y
  `src/Router/maestros.routes.js`;
- frontend: `src/pages/maestros/gxMaestrosConfig.js`,
  `src/pages/maestros/gxMaestroCrud.jsx` y `src/api/maestrosApi.js`;
- menu: `src/menu-items/authorizedMenu.jsx` con programas 12, 13 y 14.

## Alcance

Primera ola posterior a los maestros ya cerrados. Los tres objetos son transacciones GeneXus 8 de nivel 1 y dependen de la empresa autenticada (`EmpCod`). No contienen tablas de segundo nivel.

| Maestro | Transaccion / WorkPanel GX8 | Tabla | Clave | Programa de seguridad |
| --- | --- | --- | --- | --- |
| Clientes | `Clientes` / `wclientes` | `CLIENTES` | `EmpCod`, `CliCod` | 100 / 1 / 12 |
| Agentes | `Agentes` / `wagentes` | `AGENTES` | `EmpCod`, `AgeCod` | 100 / 1 / 13 |
| Consignatarios | `Consig` / `wconsig` | `CONSIG` | `EmpCod`, `ConsCod` | 100 / 1 / 14 |

Fuentes revisadas: `GXW.xpz`, inventario GX8, reglas de las transacciones, navegación de los WorkPanels y esquema físico de `CONEX_MIGRACION`.

## Reglas Conservadas

- La empresa siempre proviene de `req.context.empCod`; cualquier `EmpCod` enviado por la pantalla se ignora.
- Los códigos son obligatorios, mayores que cero e inmutables al actualizar.
- El nombre es obligatorio en los tres maestros.
- `Agentes` exige RUT y dígito verificador. En `Clientes` y `Consig` son opcionales, pero deben informarse juntos.
- El dígito se valida con el algoritmo módulo 11 del procedimiento `Verirut`, incluyendo `K` y `0`.
- Los límites numéricos conservan los dominios GX8: cliente Numeric(5), agente/consignatario Numeric(3), RUT Numeric(9) y código MP Numeric(5).
- `wclientes` filtra opcionalmente por `CliNom`; `wagentes` y `wconsig` no tienen filtros específicos y usan búsqueda general.
- Los listados conservan las columnas GX8. Los campos adicionales de Clientes y `AgecodMP` permanecen en visualizar/crear/editar.
- Excel y PDF exportan las mismas columnas visibles y respetan filtros y búsqueda activos.

## Integridad Al Eliminar

La base original no declara llaves foráneas para estas relaciones. Antes de eliminar se comprueba uso en las tablas físicas encontradas:

- Clientes: `CAP001`, `DESCLI_FP`, `DESPCAJS`, `FACTURA`, `GUIASD`, `GUIASD_Back`, `LISTPRECIOS`, `PACKLIST`.
- Agentes: `DESORIGEN`, `PACKLIST`.
- Consignatarios: `DESORIGEN`, `PACKLIST`.

Si existe uso, la API responde `409` y no elimina el registro.

## Decisiones De Migracion

- No se crean hooks con reglas de negocio. React sólo consume el controlador de maestros.
- No se cambia el nombre de tablas ni atributos físicos.
- El permiso se evalúa por programa, conforme al modelo actual de roles. No se migran niveles separados de crear/modificar/eliminar.
- Los registros históricos con código cero pueden listarse, pero las nuevas altas respetan la regla GX8 que exige código mayor que cero.

## Datos de facturación del consignatario

El maestro conserva el nombre histórico de 30 caracteres y permite registrar la razón social del DTE, la dirección completa, la dirección para Púlsar de hasta 70 caracteres, la comuna o localidad, el giro y el código de país de Aduanas. APERP precarga los datos por empresa de origen y código de consignatario.

`database/20261222_consignatarios_datos_facturacion.sql` incorpora las columnas opcionales. `database/20261222_consignees_direcciones_empresa1.sql` carga los datos confirmados para la empresa 1. Actualiza OHENG (32), Guangzhou Yuexiu (69) y Shenzhen Wei Cheng (70), y registra Shenzhen Changhong (71) y Hui Feng (72). La carga valida los códigos y aliases antes de modificar el maestro.
