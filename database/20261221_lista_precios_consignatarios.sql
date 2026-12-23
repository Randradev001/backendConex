SET XACT_ABORT ON;

IF OBJECT_ID(N'dbo.LISTPRECIOSCONSIG', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.LISTPRECIOSCONSIG (
    EmpCod smallint NOT NULL,
    ConsCod smallint NOT NULL,
    Especod smallint NOT NULL,
    Calibre char(10) NOT NULL,
    EnvCod smallint NOT NULL,
    MonCod smallint NOT NULL,
    LSPFecD date NOT NULL,
    LSPFecH date NOT NULL,
    LSPPrecioU money NOT NULL,
    LSPLoginC varchar(10) NOT NULL,
    LSPFecC datetime2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
    LSPLoginM varchar(10) NULL,
    LSPFecM datetime2(0) NULL,
    CONSTRAINT PK_LISTPRECIOSCONSIG PRIMARY KEY (EmpCod,ConsCod,Especod,Calibre,EnvCod,MonCod,LSPFecD,LSPFecH),
    CONSTRAINT CK_LISTPRECIOSCONSIG_Precio CHECK (LSPPrecioU>0 AND LSPFecD<=LSPFecH),
    CONSTRAINT FK_LISTPRECIOSCONSIG_CONSIG FOREIGN KEY (EmpCod,ConsCod) REFERENCES dbo.CONSIG(EmpCod,ConsCod)
  );
END;
