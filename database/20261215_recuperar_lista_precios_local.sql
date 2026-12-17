SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'CONEX' OR DB_ID('CONEX_ANTES_20261215') IS NULL
  THROW 50001, 'Ejecutar en CONEX local con la copia anterior disponible.', 1;

BEGIN TRANSACTION;

INSERT dbo.LISTPRECIOS
  (EmpCod,CliCod,Especod,Calibre,EnvCod,LSPFecD,LSPFecH,MonCod,LSPPrecioU,LSPIndTodos,
   LSPAnulado,LSPLoginC,LSPFecC,LSPLoginM,LSPFecM,LSPLoginA,LSPFecA)
SELECT o.EmpCod,o.CliCod,o.Especod,o.Calibre,o.EnvCod,o.LSPFecD,o.LSPFecH,o.MonCod,o.LSPPrecioU,o.LSPIndTodos,
       o.LSPAnulado,o.LSPLoginC,o.LSPFecC,o.LSPLoginM,o.LSPFecM,o.LSPLoginA,o.LSPFecA
FROM CONEX_ANTES_20261215.dbo.LISTPRECIOS o
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.LISTPRECIOS n WITH (UPDLOCK,HOLDLOCK)
  WHERE n.EmpCod=o.EmpCod AND n.CliCod=o.CliCod AND n.Especod=o.Especod
    AND n.Calibre=o.Calibre COLLATE DATABASE_DEFAULT AND n.EnvCod=o.EnvCod AND n.MonCod=o.MonCod
    AND n.LSPFecD=o.LSPFecD AND n.LSPFecH=o.LSPFecH
);
DECLARE @Copiados int=@@ROWCOUNT;

COMMIT;

DECLARE @FechaFactura date='20261215';
SELECT @Copiados Copiados,COUNT(*) Total,@FechaFactura FechaEvaluada,
  SUM(CASE WHEN LSPAnulado=0 AND LSPPrecioU>0 AND MonCod=1
        AND LSPFecD<=@FechaFactura AND LSPFecH>=@FechaFactura THEN 1 ELSE 0 END) VigentesUSD
FROM dbo.LISTPRECIOS;
