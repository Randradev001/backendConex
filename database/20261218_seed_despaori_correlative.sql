-- Initializa el correlativo DESPAORI tras migrar planillas SAG históricas.
-- Se ejecuta una vez por base; no consume un folio nuevo.
;WITH historical AS (
  SELECT EmpCod, MAX(DORNumf) lastNumber
  FROM dbo.DESORIGEN
  WHERE DorTipPlani=1 AND DORNumf IS NOT NULL
  GROUP BY EmpCod
)
UPDATE g SET GenCor10=h.lastNumber
FROM dbo.GenCor g
INNER JOIN historical h ON h.EmpCod=g.EmpCod
WHERE g.GenCod='DESPAORI' AND g.GenCor10<h.lastNumber;

;WITH historical AS (
  SELECT EmpCod, MAX(DORNumf) lastNumber
  FROM dbo.DESORIGEN
  WHERE DorTipPlani=1 AND DORNumf IS NOT NULL
  GROUP BY EmpCod
)
INSERT INTO dbo.GenCor (EmpCod,GenCod,GenCor10,GenCor5)
SELECT h.EmpCod,'DESPAORI',h.lastNumber,0
FROM historical h
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.GenCor g WHERE g.EmpCod=h.EmpCod AND g.GenCod='DESPAORI'
);
