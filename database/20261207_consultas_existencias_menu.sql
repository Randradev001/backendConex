/*
  Publica las tres consultas de existencias desde Seguridad SQL.
  No depende de nombres GX ni de opciones estaticas en React: ProgNomGX guarda
  la ruta web autorizada. Script idempotente para SQL Server 2016.
*/
IF DB_NAME() NOT IN (N'CONEX', N'CONEX_MIGRACION')
  THROW 51207, N'Este script debe ejecutarse en una base CONEX autorizada.', 1;

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @SistCod smallint=100, @ModCod smallint=10;

IF COL_LENGTH(N'dbo.PROGRAM',N'ProgNomGX')<100
  ALTER TABLE dbo.PROGRAM ALTER COLUMN ProgNomGX varchar(100) NULL;

DECLARE @Programas TABLE (
  ProgCod smallint NOT NULL PRIMARY KEY,
  Nombre varchar(35) NOT NULL,
  Ruta varchar(100) NOT NULL
);

INSERT @Programas (ProgCod,Nombre,Ruta) VALUES
  (11,'Cajas procesadas sin inspeccion','/consultas/cajas-procesadas'),
  (20,'Cajas inspeccionadas sin despacho','/consultas/cajas-inspeccionadas'),
  (21,'Existencia de pallets','/consultas/existencia-pallets');

BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM dbo.SISTEMAS WHERE SistCod=@SistCod)
  THROW 51208, N'No existe el sistema 100 de CONEX.', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.MODULOS WHERE SistCod=@SistCod AND Modcod=@ModCod)
  THROW 51209, N'No existe el modulo 100/10 de consultas.', 1;

INSERT dbo.PROGRAM (SistCod,Modcod,ProgCod,ProgDes,ProgFcrea,ProgTipo,ProgNomGX,ProgIDmenu,ProgTarget)
SELECT @SistCod,@ModCod,P.ProgCod,P.Nombre,CONVERT(date,GETDATE()),1,P.Ruta,'consultas-exist',NULL
FROM @Programas P
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.PROGRAM T
  WHERE T.SistCod=@SistCod AND T.Modcod=@ModCod AND T.ProgCod=P.ProgCod
);

UPDATE T
SET T.ProgDes=P.Nombre,
    T.ProgTipo=1,
    T.ProgNomGX=P.Ruta,
    T.ProgIDmenu='consultas-exist',
    T.ProgTarget=NULL
FROM dbo.PROGRAM T
JOIN @Programas P ON P.ProgCod=T.ProgCod
WHERE T.SistCod=@SistCod AND T.Modcod=@ModCod;

/* Solo reciben las consultas quienes ya pertenecen al modulo 100/10. */
DECLARE @Sujetos TABLE (
  GECODEMP smallint NOT NULL,
  Login char(10) NOT NULL,
  PRIMARY KEY (GECODEMP,Login)
);

INSERT @Sujetos (GECODEMP,Login)
SELECT DISTINCT A.GECODEMP,U.UsuLogin
FROM dbo.ASIG A
JOIN dbo.USUARIOS U
  ON RTRIM(REPLACE(A.AsigUsu,NCHAR(160),''))=RTRIM(REPLACE(U.UsuLogin,NCHAR(160),''))
WHERE A.SistCod=@SistCod AND A.AsigMod=@ModCod;

INSERT @Sujetos (GECODEMP,Login)
SELECT DISTINCT A.GECODEMP,U.UsuLogin
FROM dbo.ASIGPROG A
JOIN dbo.USUARIOS U
  ON RTRIM(REPLACE(A.UsuLogin,NCHAR(160),''))=RTRIM(REPLACE(U.UsuLogin,NCHAR(160),''))
WHERE A.SistCod=@SistCod AND A.Modcod=@ModCod
  AND NOT EXISTS (SELECT 1 FROM @Sujetos S WHERE S.GECODEMP=A.GECODEMP AND S.Login=U.UsuLogin);

INSERT dbo.ASIGSIST (GECODEMP,AsgSisLogin,SistCod)
SELECT S.GECODEMP,S.Login,@SistCod
FROM @Sujetos S
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.ASIGSIST A
  WHERE A.GECODEMP=S.GECODEMP AND A.AsgSisLogin=S.Login AND A.SistCod=@SistCod
);

INSERT dbo.ASIG (GECODEMP,AsigUsu,SistCod,AsigMod,AsigAsig)
SELECT S.GECODEMP,S.Login,@SistCod,@ModCod,'MIGRACION'
FROM @Sujetos S
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.ASIG A
  WHERE A.GECODEMP=S.GECODEMP AND A.AsigUsu=S.Login
    AND A.SistCod=@SistCod AND A.AsigMod=@ModCod
);

INSERT dbo.ASIGPROG (GECODEMP,UsuLogin,SistCod,Modcod,ProgCod,ProgUsuC)
SELECT S.GECODEMP,S.Login,@SistCod,@ModCod,P.ProgCod,'MIGRACION'
FROM @Sujetos S
CROSS JOIN @Programas P
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.ASIGPROG A
  WHERE A.GECODEMP=S.GECODEMP AND A.UsuLogin=S.Login
    AND A.SistCod=@SistCod AND A.Modcod=@ModCod AND A.ProgCod=P.ProgCod
);

COMMIT TRANSACTION;

SELECT P.SistCod,P.Modcod,P.ProgCod,RTRIM(P.ProgDes) Programa,
  RTRIM(P.ProgNomGX) Ruta,COUNT(A.UsuLogin) UsuariosAsignados
FROM dbo.PROGRAM P
LEFT JOIN dbo.ASIGPROG A ON A.SistCod=P.SistCod AND A.Modcod=P.Modcod AND A.ProgCod=P.ProgCod
WHERE P.SistCod=@SistCod AND P.Modcod=@ModCod AND P.ProgCod IN (11,20,21)
GROUP BY P.SistCod,P.Modcod,P.ProgCod,P.ProgDes,P.ProgNomGX
ORDER BY P.ProgCod;
