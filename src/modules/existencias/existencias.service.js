const { getPool, sql } = require('../../conectorMysql/conectorSqlServer');

const permissions = Object.freeze({
  processed: { sistema: 100, modulo: 10, programa: 11 },
  inspected: { sistema: 100, modulo: 10, programa: 20 },
  pallets: { sistema: 100, modulo: 10, programa: 21 }
});

class ExistenciasError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const text = (value) => String(value ?? '').trim();
const positiveInteger = (value, fallback, max = 100) => {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) throw new ExistenciasError(400, 'INVALID_PAGINATION', 'La paginación solicitada no es válida.');
  return parsed;
};
const optionalInteger = (value, label) => {
  if (value === undefined || value === null || value === '' || Number(value) === 0) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new ExistenciasError(400, 'INVALID_FILTER', `${label} no es válido.`);
  return parsed;
};
const optionalDate = (value, label) => {
  const normalized = text(value);
  if (!normalized) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized) || Number.isNaN(Date.parse(`${normalized}T00:00:00Z`))) {
    throw new ExistenciasError(400, 'INVALID_DATE', `${label} debe tener formato YYYY-MM-DD.`);
  }
  return normalized;
};
const parseFilters = (query = {}, { all = false } = {}) => {
  const from = optionalDate(query.from, 'Desde');
  const to = optionalDate(query.to, 'Hasta');
  if (from && to && from > to) throw new ExistenciasError(400, 'INVALID_RANGE', 'La fecha Desde no puede ser posterior a Hasta.');
  return {
    from,
    to,
    species: optionalInteger(query.species, 'La especie'),
    destination: optionalInteger(query.destination, 'El destino'),
    search: text(query.search).slice(0, 100),
    page: all ? 1 : positiveInteger(query.page, 1, 1000000),
    pageSize: all ? 1000000 : positiveInteger(query.pageSize, 25, 200)
  };
};

const activeSeason = async (request, empCod) => {
  const result = await request.input('EmpCod', sql.SmallInt, empCod).query(`
    SELECT TOP 1 RTRIM(TempCod) tempCod
    FROM TEMP01
    WHERE EmpCod=@EmpCod AND TempActiva=1
    ORDER BY TempFecAbre DESC,TempCod DESC;`);
  if (!result.recordset[0]) throw new ExistenciasError(409, 'ACTIVE_SEASON_REQUIRED', 'No existe una temporada activa para la empresa.');
  return result.recordset[0].tempCod;
};

const bind = (request, empCod, tempCod, filters) => request
  .input('EmpCod', sql.SmallInt, empCod)
  .input('TempCod', sql.Char(9), tempCod)
  .input('From', sql.Date, filters.from)
  .input('To', sql.Date, filters.to)
  .input('Species', sql.SmallInt, filters.species)
  .input('Destination', sql.SmallInt, filters.destination)
  .input('Search', sql.NVarChar(100), filters.search || null)
  .input('Offset', sql.Int, (filters.page - 1) * filters.pageSize)
  .input('PageSize', sql.Int, filters.pageSize);

const listProcessed = async (empCod, query = {}, dependencies = {}) => {
  const pool = await (dependencies.poolProvider || getPool)();
  const tempCod = await activeSeason(pool.request(), empCod);
  const filters = parseFilters(query, dependencies);
  const result = await bind(pool.request(), empCod, tempCod, filters).query(`
    WITH base AS (
      SELECT RTRIM(h.FPFolio) folio,CONVERT(char(10),d.FP2Fecha,23) processDate,
        d.fp2especod speciesCode,RTRIM(COALESCE(e.EspeNom,'')) speciesName,
        d.fp2varcod varietyCode,RTRIM(COALESCE(v.VarNom,'')) varietyName,
        RTRIM(COALESCE(d.Calibre,'')) caliber,CONVERT(bigint,COALESCE(d.FP2Cajas,0)) boxes,
        CONVERT(decimal(18,2),COALESCE(d.FP2Kilos,0)) kilos
      FROM FOLIOSPROC h
      JOIN FOLIOSPROC1 d ON d.EmpCod=h.EmpCod AND d.TempCod=h.TempCod AND d.FPFolio=h.FPFolio
      LEFT JOIN ESPECIES e ON e.EmpCod=d.EmpCod AND e.Especod=d.fp2especod
      LEFT JOIN ESPECIES1 v ON v.EmpCod=d.EmpCod AND v.Especod=d.fp2especod AND v.VarCod=d.fp2varcod
      WHERE h.EmpCod=@EmpCod AND h.TempCod=@TempCod AND COALESCE(h.FPDisponible,0)=1 AND COALESCE(d.FP2Cajas,0)>0
        AND (@From IS NULL OR d.FP2Fecha>=@From) AND (@To IS NULL OR d.FP2Fecha<DATEADD(day,1,@To))
        AND (@Species IS NULL OR d.fp2especod=@Species)
        AND (@Search IS NULL OR h.FPFolio LIKE '%'+@Search+'%' OR e.EspeNom LIKE '%'+@Search+'%' OR v.VarNom LIKE '%'+@Search+'%' OR d.Calibre LIKE '%'+@Search+'%')
    ) SELECT * INTO #base FROM base;
    WITH numbered AS (SELECT *,ROW_NUMBER() OVER(ORDER BY processDate DESC,folio,caliber) rn FROM #base)
    SELECT * FROM numbered WHERE rn>@Offset AND rn<=@Offset+@PageSize ORDER BY rn;
    SELECT COUNT_BIG(*) total,COUNT(DISTINCT folio) folios,COALESCE(SUM(boxes),0) boxes,COALESCE(SUM(kilos),0) kilos,COUNT(DISTINCT caliber) calibers FROM #base;`);
  return { tempCod, rows: result.recordsets[0], summary: result.recordsets[1][0], total: Number(result.recordsets[1][0]?.total || 0), page: filters.page, pageSize: filters.pageSize };
};

const listInspected = async (empCod, query = {}, dependencies = {}) => {
  const pool = await (dependencies.poolProvider || getPool)();
  const tempCod = await activeSeason(pool.request(), empCod);
  const filters = parseFilters(query, dependencies);
  const result = await bind(pool.request(), empCod, tempCod, filters).query(`
    WITH base AS (
      SELECT s.SolNum requestId,COALESCE(h.SolnumI,s.SolNum) requestNumber,RTRIM(s.Sol2Folio) folio,
        CONVERT(char(10),d.sol3fecha,23) processDate,s.Sol2Espe speciesCode,RTRIM(COALESCE(e.EspeNom,'')) speciesName,
        d.Sol3Var varietyCode,RTRIM(COALESCE(v.VarNom,'')) varietyName,RTRIM(COALESCE(d.Sol3Cal,'')) caliber,
        CONVERT(bigint,COALESCE(d.Sol3CajasDes,0)) boxes,CONVERT(decimal(18,2),COALESCE(d.Sol3KilosDes,0)) kilos,
        h.SolDest destinationCode,RTRIM(COALESCE(dest.DestNom,'')) destinationName
      FROM SOLICITUDES2 s
      JOIN SOLICITUDES1 h ON h.EmpCod=s.EmpCod AND h.TempCod=s.TempCod AND h.SolNum=s.SolNum
      JOIN SOLICITUDES3 d ON d.EmpCod=s.EmpCod AND d.TempCod=s.TempCod AND d.SolNum=s.SolNum AND d.Sol2Folio=s.Sol2Folio
      LEFT JOIN ESPECIES e ON e.EmpCod=s.EmpCod AND e.Especod=s.Sol2Espe
      LEFT JOIN ESPECIES1 v ON v.EmpCod=d.EmpCod AND v.Especod=d.Sol3espe AND v.VarCod=d.Sol3Var
      LEFT JOIN DESTINOS dest ON dest.DestCod=h.SolDest
      WHERE s.EmpCod=@EmpCod AND s.TempCod=@TempCod AND COALESCE(s.Sol2Dispo,0)=0 AND COALESCE(s.Sol2CajasDes,0)>0
        AND COALESCE(d.Sol3CajasDes,0)>0 AND h.SolEstado=1
        AND (@From IS NULL OR d.sol3fecha>=@From) AND (@To IS NULL OR d.sol3fecha<DATEADD(day,1,@To))
        AND (@Species IS NULL OR s.Sol2Espe=@Species) AND (@Destination IS NULL OR h.SolDest=@Destination)
        AND (@Search IS NULL OR s.Sol2Folio LIKE '%'+@Search+'%' OR e.EspeNom LIKE '%'+@Search+'%' OR v.VarNom LIKE '%'+@Search+'%' OR d.Sol3Cal LIKE '%'+@Search+'%')
    ) SELECT * INTO #base FROM base;
    WITH numbered AS (SELECT *,ROW_NUMBER() OVER(ORDER BY processDate DESC,requestNumber,folio,caliber) rn FROM #base)
    SELECT * FROM numbered WHERE rn>@Offset AND rn<=@Offset+@PageSize ORDER BY rn;
    SELECT COUNT_BIG(*) total,COUNT(DISTINCT folio) folios,COUNT(DISTINCT requestId) requests,COALESCE(SUM(boxes),0) boxes,COALESCE(SUM(kilos),0) kilos FROM #base;`);
  return { tempCod, rows: result.recordsets[0], summary: result.recordsets[1][0], total: Number(result.recordsets[1][0]?.total || 0), page: filters.page, pageSize: filters.pageSize };
};

const listPallets = async (empCod, query = {}, dependencies = {}) => {
  const pool = await (dependencies.poolProvider || getPool)();
  const tempCod = await activeSeason(pool.request(), empCod);
  const filters = parseFilters(query, dependencies);
  const result = await bind(pool.request(), empCod, tempCod, filters).query(`
    WITH movements AS (
      SELECT h.Solfecha movementDate,s.Sol2Espe speciesCode,RTRIM(COALESCE(e.EspeNom,'')) speciesName,
        CASE WHEN h.SolTipo='INT' THEN N'Interplanta' ELSE N'Inspección' END movementType,
        CONVERT(varchar(20),COALESCE(h.SolnumI,h.SolNum)) documentNumber,1 palletsIn,CONVERT(bigint,s.Sol2Cajas) boxesIn,0 palletsOut,CONVERT(bigint,0) boxesOut
      FROM SOLICITUDES1 h JOIN SOLICITUDES2 s ON s.EmpCod=h.EmpCod AND s.TempCod=h.TempCod AND s.SolNum=h.SolNum
      LEFT JOIN ESPECIES e ON e.EmpCod=s.EmpCod AND e.Especod=s.Sol2Espe
      WHERE h.EmpCod=@EmpCod AND h.TempCod=@TempCod AND h.SolEstado=1 AND COALESCE(s.Sol2Cajas,0)>0
      UNION ALL
      SELECT h.DorFecha,d.dor1espe,RTRIM(COALESCE(d.Dor1Nespe,e.EspeNom,'')),N'Despacho',CONVERT(varchar(20),h.DORNumf),0,0,1,CONVERT(bigint,d.Dor1Cajas)
      FROM DESORIGEN h JOIN DESORIGEN1 d ON d.EmpCod=h.EmpCod AND d.TempCod=h.TempCod AND d.DorTipPlani=h.DorTipPlani AND d.DORNum=h.DORNum
      LEFT JOIN ESPECIES e ON e.EmpCod=d.EmpCod AND e.Especod=d.dor1espe
      WHERE h.EmpCod=@EmpCod AND h.TempCod=@TempCod AND h.DorTipPlani=1 AND h.DorEstado=1
      UNION ALL
      SELECT h.REPFecha,d.REp0Espe,RTRIM(COALESCE(e.EspeNom,'')),N'Repaletizaje',CONVERT(varchar(20),h.REPNumF),0,0,0,CONVERT(bigint,-SUM(d.REp0CajasR))
      FROM REPALETIZAJE h JOIN REPALETIZAJE1 d ON d.EmpCod=h.EmpCod AND d.TempCod=h.TempCod AND d.REPNum=h.REPNum
      LEFT JOIN ESPECIES e ON e.EmpCod=d.EmpCod AND e.Especod=d.REp0Espe
      WHERE h.EmpCod=@EmpCod AND h.TempCod=@TempCod AND h.REPEstado=1
      GROUP BY h.REPFecha,d.REp0Espe,e.EspeNom,h.REPNumF HAVING SUM(d.REp0CajasR)<0
      UNION ALL
      SELECT a.ANUFecha,s.Sol2Espe,RTRIM(COALESCE(e.EspeNom,'')),N'Anulación',CONVERT(varchar(20),a.ANUFolio),0,0,1,CONVERT(bigint,s.Sol2Cajas)
      FROM ANUINS a JOIN SOLICITUDES2 s ON s.EmpCod=a.EmpCod AND s.TempCod=a.TempCod AND s.Sol2NumAnu=a.ANUFolio
      LEFT JOIN ESPECIES e ON e.EmpCod=s.EmpCod AND e.Especod=s.Sol2Espe
      WHERE a.EmpCod=@EmpCod AND a.TempCod=@TempCod AND COALESCE(s.Sol2Cajas,0)>0
    ), selected AS (
      SELECT *,SUM(palletsIn-palletsOut) OVER(PARTITION BY speciesCode ORDER BY movementDate,movementType,documentNumber ROWS UNBOUNDED PRECEDING) palletsBalance,
        SUM(boxesIn-boxesOut) OVER(PARTITION BY speciesCode ORDER BY movementDate,movementType,documentNumber ROWS UNBOUNDED PRECEDING) boxesBalance
      FROM movements WHERE (@Species IS NULL OR speciesCode=@Species)
    ), base AS (
      SELECT CONVERT(char(10),movementDate,23) movementDate,speciesCode,speciesName,movementType,documentNumber,palletsIn,boxesIn,palletsOut,boxesOut,palletsBalance,boxesBalance
      FROM selected WHERE (@From IS NULL OR movementDate>=@From) AND (@To IS NULL OR movementDate<DATEADD(day,1,@To))
        AND (@Search IS NULL OR speciesName LIKE '%'+@Search+'%' OR movementType LIKE '%'+@Search+'%' OR documentNumber LIKE '%'+@Search+'%')
    ) SELECT * INTO #base FROM base;
    WITH numbered AS (SELECT *,ROW_NUMBER() OVER(ORDER BY movementDate DESC,speciesName,documentNumber) rn FROM #base)
    SELECT * FROM numbered WHERE rn>@Offset AND rn<=@Offset+@PageSize ORDER BY rn;
    SELECT COUNT_BIG(*) total,COALESCE(SUM(palletsIn),0) palletsIn,COALESCE(SUM(boxesIn),0) boxesIn,COALESCE(SUM(palletsOut),0) palletsOut,COALESCE(SUM(boxesOut),0) boxesOut,
      COALESCE(SUM(palletsIn-palletsOut),0) palletMovement,COALESCE(SUM(boxesIn-boxesOut),0) boxMovement FROM #base;`);
  return { tempCod, rows: result.recordsets[0], summary: result.recordsets[1][0], total: Number(result.recordsets[1][0]?.total || 0), page: filters.page, pageSize: filters.pageSize };
};

const getCatalogs = async (empCod, dependencies = {}) => {
  const pool = await (dependencies.poolProvider || getPool)();
  const tempCod = await activeSeason(pool.request(), empCod);
  const result = await pool.request().input('EmpCod', sql.SmallInt, empCod).query(`
    SELECT Especod value,RTRIM(EspeNom) label FROM ESPECIES WHERE EmpCod=@EmpCod ORDER BY EspeNom;
    SELECT DestCod value,RTRIM(DestNom) label FROM DESTINOS ORDER BY DestNom;`);
  return { tempCod, species: result.recordsets[0], destinations: result.recordsets[1] };
};

module.exports = { permissions, ExistenciasError, parseFilters, listProcessed, listInspected, listPallets, getCatalogs };
