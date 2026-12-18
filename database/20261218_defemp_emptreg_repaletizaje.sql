-- Indicador de datos de exportadora utilizado por el formulario de repaletizaje.
IF COL_LENGTH(N'dbo.DEFEMP', N'EmpTReg') IS NULL
BEGIN
  ALTER TABLE dbo.DEFEMP ADD EmpTReg smallint NULL;
END;
