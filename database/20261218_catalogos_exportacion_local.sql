SET NOCOUNT ON;
SET XACT_ABORT ON;

-- Catálogos de Aduanas del Compendio de Normas Aduaneras, Anexos 51-13, 51-21, 51-22 y 51-26.
-- https://www.aduana.cl/compendio-de-normas-anexo-51-b/aduana/2009-11-19/163937.html
IF DB_NAME() <> N'CONEX'
  THROW 50001, 'Ejecutar en la base CONEX local.', 1;

IF OBJECT_ID(N'dbo.MaeForPag', N'U') IS NULL OR OBJECT_ID(N'dbo.MaeClauVenta', N'U') IS NULL
   OR OBJECT_ID(N'dbo.MaeModVenta', N'U') IS NULL OR OBJECT_ID(N'dbo.MaeViaTran', N'U') IS NULL
  THROW 50002, 'Faltan las tablas GX de exportación. Aplique primero el instalador de tablas faltantes.', 1;

BEGIN TRANSACTION;

INSERT dbo.MaeForPag (ForPaCod, ForPaDesc, ForPaSigla)
SELECT source.Codigo, source.Descripcion, source.Sigla
FROM (VALUES
  (1, N'Cobranza hasta 1 año', N'COB1'),
  (2, N'Cobranza más de 1 año', N'COBRANZA'),
  (11, N'Acreditivo hasta 1 año', N'ACRED'),
  (12, N'Crédito de bancos y Org. financieros más de 1 año', N'CBOF'),
  (21, N'Sin pago', N'S/PAGO'),
  (32, N'Pago anticipado a la fecha de embarque', N'ANTICIPO'),
  (50, N'5 %con Pago anticipado a la fecha de embarque y 95 % con cobranza a más de 1 año', N'ANT/COB'),
  (51, N'10 %con Pago anticipado a la fecha de embarque y 90 % con cobranza a más de 1 año', N'ANT/COB'),
  (52, N'15 %con Pago anticipado a la fecha de embarque y 85 % con cobranza a más de 1 año', N'ANT/COB'),
  (53, N'20 %con Pago anticipado a la fecha de embarque y 80 % con cobranza a más de 1 año', N'ANT/COB'),
  (54, N'25 %con Pago anticipado a la fecha de embarque y 75 % con cobranza a más de 1 año', N'ANT/COB'),
  (55, N'30 %con Pago anticipado a la fecha de embarque y 70 % con cobranza a más de 1 año', N'ANT/COB'),
  (56, N'35 %con Pago anticipado a la fecha de embarque y 65 % con cobranza a más de 1 año', N'ANT/COB'),
  (57, N'40 %con Pago anticipado a la fecha de embarque y 60 % con cobranza a más de 1 año', N'ANT/COB'),
  (58, N'45 %con Pago anticipado a la fecha de embarque y 55 % con cobranza a más de 1 año', N'ANT/COB'),
  (59, N'50 % o más con Pago anticipado a la fecha de embarque y 50 % o menos con cobranza a más de 1 año', N'ANT/COB'),
  (60, N'5 %con Pago anticipado a la fecha de embarque y 95 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (61, N'10 %con Pago anticipado a la fecha de embarque y 90 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (62, N'15 %con Pago anticipado a la fecha de embarque y 85 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (63, N'20 %con Pago anticipado a la fecha de embarque y 80 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (64, N'25 %con Pago anticipado a la fecha de embarque y 75 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (65, N'30 %con Pago anticipado a la fecha de embarque y 70 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (66, N'35 %con Pago anticipado a la fecha de embarque y 65 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (67, N'40 %con Pago anticipado a la fecha de embarque y 60 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (68, N'45 %con Pago anticipado a la fecha de embarque y 55 % con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (69, N'50 % o más con Pago anticipado a la fecha de embarque y 50 % o menos con créditos de Bancos y Org. Financieros a más de 1 año', N'ANT/CRED'),
  (70, N'10 %con Pago anticipado a la fecha de embarque y 90 % con cobranza hasta 1 año', N'ANT/COB'),
  (71, N'20 %con Pago anticipado a la fecha de embarque y 80 % con cobranza hasta 1 año', N'ANT/COB'),
  (72, N'30 %con Pago anticipado a la fecha de embarque y 70 % con cobranza hasta 1 año', N'ANT/COB'),
  (73, N'40 %con Pago anticipado a la fecha de embarque y 60 % con cobranza hasta 1 año', N'ANT/COB'),
  (74, N'50 %con Pago anticipado a la fecha de embarque y 50 % con cobranza hasta 1 año', N'ANT/COB'),
  (75, N'Más del 50 %con Pago anticipado a la fecha de embarque y menos del 50 % con cobranza hasta 1 año', N'ANT/COB'),
  (80, N'10 % Sin pago y 90 % con cobranza hasta 1 año', N'S/PAGO/COB'),
  (81, N'20 % Sin pago y 80 % con cobranza hasta 1 año', N'S/PAGO/COB'),
  (82, N'30 % Sin pago y 70 % con cobranza hasta 1 año', N'S/PAGO/COB'),
  (83, N'40 % Sin pago y 60 % con cobranza hasta 1 año', N'S/PAGO/COB'),
  (84, N'50 % Sin pago y 50 % con cobranza hasta 1 año', N'S/PAGO/COB'),
  (85, N'Más del 50 % Sin pago y menos del 50 % con cobranza hasta 1 año', N'S/PAGO/COB')
) AS source (Codigo, Descripcion, Sigla)
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.MaeForPag target WITH (UPDLOCK,HOLDLOCK)
  WHERE target.ForPaCod=source.Codigo
);

INSERT dbo.MaeClauVenta (MaeClauCod, MaeClauDesc, MaeClauSigla)
SELECT source.Codigo, source.Descripcion, source.Sigla
FROM (VALUES
  (1, N'COSTOS, SEGURO Y FLETE', N'CIF'),
  (2, N'COSTOS Y FLETE', N'CFR'),
  (3, N'EN FÁBRICA', N'EXW'),
  (4, N'FRANCO AL COSTADO DEL BUQUE', N'FAS'),
  (5, N'FRANCO A BORDO', N'FOB'),
  (6, N'SIN CLÁUSULA DE COMPRAVENTA', N'S/CL'),
  (7, N'FRANCO TRANSPORTISTA', N'FCA'),
  (8, N'Transporte pagado o entrega acordada (CPT, CIP, DPU o DAP)', N'OTRA'),
  (9, N'ENTREGADAS DERECHOS PAGADOS', N'DDP')
) AS source (Codigo, Descripcion, Sigla)
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.MaeClauVenta target WITH (UPDLOCK,HOLDLOCK)
  WHERE target.MaeClauCod=source.Codigo
);

INSERT dbo.MaeModVenta (ModVenCod, ModVenDesc, ModVenSigla)
SELECT source.Codigo, source.Descripcion, source.Sigla
FROM (VALUES
  (1, N'A FIRME', N'FIRME'),
  (2, N'BAJO CONDICION', N'BAJO COND.'),
  (3, N'EN CONSIGNACION LIBRE', N'CONS-LIBRE'),
  (4, N'EN CONSIGNACION CON UN MINIMO A FIRME', N'COND-M.F.'),
  (9, N'SIN PAGO', N'SIN PAGO')
) AS source (Codigo, Descripcion, Sigla)
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.MaeModVenta target WITH (UPDLOCK,HOLDLOCK)
  WHERE target.ModVenCod=source.Codigo
);

INSERT dbo.MaeViaTran (MaeViaCod, MaeViaDesc)
SELECT source.Codigo, source.Descripcion
FROM (VALUES
  (1, N'MARÍTIMA, FLUVIAL Y LACUSTRE'),
  (4, N'AÉREO'),
  (5, N'POSTAL'),
  (6, N'FERROVIARIO'),
  (7, N'CARRETERO / TERRESTRE'),
  (8, N'OLEODUCTOS, GASODUCTOS'),
  (9, N'TENDIDO ELÉCTRICO (Aéreo, Subterráneo)'),
  (10, N'OTRA'),
  (11, N'COURIER/AEREO')
) AS source (Codigo, Descripcion)
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.MaeViaTran target WITH (UPDLOCK,HOLDLOCK)
  WHERE target.MaeViaCod=source.Codigo
);

COMMIT TRANSACTION;

SELECT N'Forma de pago de exportación' AS Maestro, COUNT(*) AS Opciones FROM dbo.MaeForPag WHERE ForPaCod>0
UNION ALL SELECT N'Cláusula de venta', COUNT(*) FROM dbo.MaeClauVenta WHERE MaeClauCod>0
UNION ALL SELECT N'Modalidad de venta', COUNT(*) FROM dbo.MaeModVenta WHERE ModVenCod>0
UNION ALL SELECT N'Vía de transporte', COUNT(*) FROM dbo.MaeViaTran WHERE MaeViaCod>0;
