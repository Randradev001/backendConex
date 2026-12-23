IF OBJECT_ID(N'dbo.CONSIG', N'U') IS NULL
  THROW 51210, 'No existe el maestro CONSIG.', 1;

IF COL_LENGTH(N'dbo.CONSIG', N'ConsRazonSocial') IS NULL
  ALTER TABLE dbo.CONSIG ADD ConsRazonSocial nvarchar(100) NULL;
IF COL_LENGTH(N'dbo.CONSIG', N'ConsDireccionCompleta') IS NULL
  ALTER TABLE dbo.CONSIG ADD ConsDireccionCompleta nvarchar(500) NULL;
IF COL_LENGTH(N'dbo.CONSIG', N'ConsDireccion') IS NULL
  ALTER TABLE dbo.CONSIG ADD ConsDireccion nvarchar(70) NULL;
IF COL_LENGTH(N'dbo.CONSIG', N'ConsComuna') IS NULL
  ALTER TABLE dbo.CONSIG ADD ConsComuna nvarchar(20) NULL;
IF COL_LENGTH(N'dbo.CONSIG', N'ConsGiro') IS NULL
  ALTER TABLE dbo.CONSIG ADD ConsGiro nvarchar(40) NULL;
IF COL_LENGTH(N'dbo.CONSIG', N'ConsPaisRecep') IS NULL
  ALTER TABLE dbo.CONSIG ADD ConsPaisRecep smallint NULL;
