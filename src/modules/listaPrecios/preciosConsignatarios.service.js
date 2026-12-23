const { getPool, sql } = require('../../conectorMysql/conectorSqlServer');
const { ListaPreciosError, parseDate, parseInteger, parsePrice } = require('./listaPrecios.service');

const MAX_ROWS = 1000;
const chileDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' });
const today = () => chileDate.format(new Date());
const fail = (message, status = 400, rows = []) => Object.assign(new ListaPreciosError(status, 'CONSIGNEE_PRICES', message), { rows });
const requiredCode = (value, label, max = 999) => parseInteger(value, label, { optional: false, min: 1, max });

const filterRequest = (executor, empCod, query) => executor.request()
  .input('emp', sql.SmallInt, empCod)
  .input('date', sql.Date, parseDate(query.date || today(), 'Fecha de consulta'))
  .input('species', sql.SmallInt, parseInteger(query.species, 'Especie', { min: 1, max: 999 }))
  .input('package', sql.SmallInt, parseInteger(query.packageCode, 'Envase', { min: 1, max: 999 }))
  .input('currency', sql.SmallInt, parseInteger(query.currency ?? 1, 'Moneda', { optional: false, max: 99 }));

const scopeRequest = (executor, empCod, query) => filterRequest(executor, empCod, query)
  .input('search', sql.NVarChar(100), String(query.search ?? '').trim().slice(0, 100));

const consigneeScope = `c.EmpCod=@emp AND c.ConsCod>0
  AND (@search='' OR CHARINDEX(@search,RTRIM(c.ConsNom))>0 OR CHARINDEX(@search,CONVERT(varchar(10),c.ConsCod))>0)`;

const eligibleCalibers = `SELECT c.Especod, c.Calibre, RTRIM(e.EspeNom) speciesName, MIN(c.CalOrden) caliberOrder
  FROM dbo.CALIBRES c JOIN dbo.ESPECIES e ON e.EmpCod=c.EmpCod AND e.Especod=c.Especod
  WHERE c.EmpCod=@emp AND c.Especod>0 AND NULLIF(RTRIM(c.Calibre),'') IS NOT NULL AND (@species IS NULL OR c.Especod=@species)
  GROUP BY c.Especod,c.Calibre,e.EspeNom`;

async function listConsignees(empCod, query = {}, executor = null) {
  const db = executor || await getPool();
  const { recordset } = await scopeRequest(db, empCod, query)
    .query(`WITH Calibers AS (${eligibleCalibers}), Coverage AS (
      SELECT p.ConsCod,p.Especod,p.Calibre
      FROM dbo.LISTPRECIOSCONSIG p JOIN Calibers c ON c.Especod=p.Especod AND c.Calibre=p.Calibre
      WHERE p.EmpCod=@emp AND p.MonCod=@currency AND (@package IS NULL OR p.EnvCod=@package) AND @date BETWEEN p.LSPFecD AND p.LSPFecH
      GROUP BY p.ConsCod,p.Especod,p.Calibre
    ), Totals AS (SELECT ConsCod,COUNT(*) withPrice FROM Coverage GROUP BY ConsCod)
    SELECT c.ConsCod consigneeCode,RTRIM(c.ConsNom) consigneeName,COALESCE(t.withPrice,0) withPrice,
      (SELECT COUNT(*) FROM Calibers)-COALESCE(t.withPrice,0) withoutPrice
    FROM dbo.CONSIG c LEFT JOIN Totals t ON t.ConsCod=c.ConsCod
    WHERE ${consigneeScope}
    ORDER BY c.ConsNom,c.ConsCod OPTION (MAXDOP 1)`);
  return recordset;
}

async function listPresentations(empCod, consigneeCode, query = {}, executor = null) {
  const db = executor || await getPool();
  const { recordsets } = await filterRequest(db, empCod, query)
    .input('consignee', sql.SmallInt, requiredCode(consigneeCode, 'Consignatario'))
    .query(`SELECT ConsCod code FROM dbo.CONSIG WHERE EmpCod=@emp AND ConsCod=@consignee;
    WITH Calibers AS (${eligibleCalibers})
    SELECT c.Especod speciesCode,c.speciesName,RTRIM(c.Calibre) caliber,e.EnvCod packageCode,RTRIM(e.EnvNom) packageName,
      @currency currencyCode,CASE WHEN p.matches=1 THEN p.price END price,CONVERT(char(10),p.startDate,23) validFrom,
      CONVERT(char(10),p.endDate,23) validTo,CONVERT(bit,CASE WHEN p.matches>1 THEN 1 ELSE 0 END) conflict
    FROM Calibers c CROSS JOIN dbo.ENVCAT e
    OUTER APPLY (SELECT COUNT(*) matches,MAX(LSPPrecioU) price,MIN(LSPFecD) startDate,MAX(LSPFecH) endDate
      FROM dbo.LISTPRECIOSCONSIG p WHERE p.EmpCod=@emp AND p.ConsCod=@consignee AND p.Especod=c.Especod
      AND p.Calibre=c.Calibre AND p.EnvCod=e.EnvCod AND p.MonCod=@currency AND @date BETWEEN p.LSPFecD AND p.LSPFecH) p
    WHERE e.EmpCod=@emp AND e.EnvCod>0 AND (@package IS NULL OR e.EnvCod=@package)
    ORDER BY c.speciesName,c.caliberOrder,c.Calibre,e.EnvNom,e.EnvCod OPTION (MAXDOP 1)`);
  if (!recordsets[0].length) throw fail('El consignatario no existe en esta empresa.', 404);
  return recordsets[1];
}

async function getCatalogs(empCod, executor = null) {
  const db = executor || await getPool();
  const { recordsets: [species, packages, currencies] } = await db.request().input('emp', sql.SmallInt, empCod).query(`
    SELECT Especod code,RTRIM(EspeNom) name FROM dbo.ESPECIES WHERE EmpCod=@emp AND Especod>0 ORDER BY EspeNom,Especod;
    SELECT EnvCod code,RTRIM(EnvNom) name FROM dbo.ENVCAT WHERE EmpCod=@emp AND EnvCod>0 ORDER BY EnvNom,EnvCod;
    SELECT MonCod code,RTRIM(MonDes) name FROM dbo.MONEDAS WHERE MonCod BETWEEN 0 AND 99 ORDER BY MonCod;`);
  return { species, packages, currencies };
}

async function getExamples(empCod, executor = null) {
  const db = executor || await getPool();
  const { recordset } = await db.request().input('emp', sql.SmallInt, empCod).query(`SELECT
    c.ConsCod consigneeCode,a.Especod speciesCode,RTRIM(a.Calibre) caliber,e.EnvCod packageCode,m.MonCod currencyCode
    FROM (SELECT TOP(1) ConsCod FROM dbo.CONSIG WHERE EmpCod=@emp AND ConsCod>0 ORDER BY ConsCod) c
    CROSS JOIN (SELECT TOP(2) Especod,Calibre,CalOrden FROM dbo.CALIBRES
      WHERE EmpCod=@emp AND Especod>0 AND Calibre<>'' ORDER BY Especod,CalOrden,Calibre) a
    CROSS JOIN (SELECT TOP(1) EnvCod FROM dbo.ENVCAT WHERE EmpCod=@emp AND EnvCod>0 ORDER BY EnvCod) e
    CROSS JOIN (SELECT TOP(1) MonCod FROM dbo.MONEDAS WHERE MonCod BETWEEN 0 AND 99
      ORDER BY CASE WHEN MonCod=1 THEN 0 ELSE 1 END,MonCod) m
    ORDER BY a.Especod,a.CalOrden,a.Calibre`);
  return recordset;
}

function parsePrices(input) {
  if (!Array.isArray(input) || !input.length || input.length > MAX_ROWS)
    throw fail(`Ingrese entre 1 y ${MAX_ROWS} filas de precios.`);
  const errors = [];
  const parsed = [];
  input.forEach((row, index) => {
    const line = Number.isSafeInteger(row?.line) && row.line > 0 && row.line <= 1048576 ? row.line : index + 1;
    try {
      const caliber = String(row?.caliber ?? '').trim().toUpperCase();
      if (!caliber || caliber.length > 10 || /[\u0000-\u001F]/.test(caliber)) throw fail('Ingrese un calibre de hasta 10 caracteres.');
      const validFrom = parseDate(row.validFrom, 'Fecha desde');
      const validTo = parseDate(row.validTo, 'Fecha hasta');
      if (validFrom > validTo) throw fail('La fecha desde debe ser anterior o igual a la fecha hasta.');
      parsed.push({
        line,
        consignee: requiredCode(row.consigneeCode, 'Consignatario'),
        species: requiredCode(row.speciesCode, 'Especie'),
        caliber,
        package: requiredCode(row.packageCode, 'Envase'),
        currency: parseInteger(row.currencyCode, 'Moneda', { optional: false, max: 99 }),
        validFrom,
        validTo,
        price: parsePrice(row.price)
      });
    } catch (error) {
      if (!(error instanceof ListaPreciosError)) throw error;
      errors.push({ line, message: error.message });
    }
  });
  if (errors.length) throw fail('Revise los datos de las filas indicadas.', 400, errors);
  return parsed;
}

const xmlAttribute = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const samePresentation = (left, right) => `${left}.ConsCod=${right}.ConsCod AND ${left}.Especod=${right}.Especod AND ${left}.Calibre=${right}.Calibre AND ${left}.EnvCod=${right}.EnvCod AND ${left}.MonCod=${right}.MonCod`;
const samePeriod = (left, right) => `${left}.LSPFecD=${right}.LSPFecD AND ${left}.LSPFecH=${right}.LSPFecH`;
const overlaps = (left, right) => `${left}.LSPFecD<=${right}.LSPFecH AND ${left}.LSPFecH>=${right}.LSPFecD`;

const massPresentations = `FROM dbo.CONSIG c CROSS JOIN Calibers a CROSS JOIN dbo.ENVCAT e
  OUTER APPLY (SELECT TOP(1) p.LSPFecD,p.LSPFecH FROM dbo.LISTPRECIOSCONSIG p WHERE p.EmpCod=@emp AND p.ConsCod=c.ConsCod
    AND p.Especod=a.Especod AND p.Calibre=a.Calibre AND p.EnvCod=e.EnvCod AND p.MonCod=@currency
    AND @date BETWEEN p.LSPFecD AND p.LSPFecH ORDER BY p.LSPFecD,p.LSPFecH) currentPrice`;
const massWhere = `${consigneeScope} AND e.EmpCod=@emp AND e.EnvCod>0 AND (@package IS NULL OR e.EnvCod=@package)`;

async function massScope(empCod, filters = {}, executor = null) {
  const db = executor || await getPool();
  const { recordset } = await scopeRequest(db, empCod, filters).query(`WITH Calibers AS (${eligibleCalibers})
    SELECT COUNT(*) presentations,COUNT(DISTINCT c.ConsCod) consignees,COUNT(currentPrice.LSPFecD) existing
    ${massPresentations} WHERE ${massWhere} OPTION (MAXDOP 1)`);
  return recordset[0];
}

async function writePrices(login, requestFor, inputSql, executor) {
  const db = executor || await getPool();
  const tx = db.transaction();
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const { recordsets: [issues, stats] } = await requestFor(tx)
      .input('login', sql.VarChar(10), String(login || '').trim().slice(0, 10))
      .query(`SET NOCOUNT ON;
        DECLARE @lock int, @resource nvarchar(255)=CONCAT(N'ListaPreciosConsig:',@emp);
        EXEC @lock=sys.sp_getapplock @Resource=@resource,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
        IF @lock<0 THROW 51130,N'No se pudo reservar la lista de precios.',1;
        ${inputSql}
        CREATE INDEX IX_PricePresentation ON #Prices(ConsCod,Especod,Calibre,EnvCod,MonCod);
        SELECT r.line,r.ConsCod consigneeCode,r.Especod speciesCode,RTRIM(r.Calibre) caliber,r.EnvCod packageCode,checks.message INTO #Issues FROM #Prices r
        CROSS APPLY (VALUES(CASE
          WHEN NOT EXISTS(SELECT 1 FROM dbo.CONSIG c WHERE c.EmpCod=@emp AND c.ConsCod=r.ConsCod) THEN N'Consignatario inexistente en la empresa.'
          WHEN NOT EXISTS(SELECT 1 FROM dbo.CALIBRES c JOIN dbo.ESPECIES e ON e.EmpCod=c.EmpCod AND e.Especod=c.Especod
            WHERE c.EmpCod=@emp AND c.Especod=r.Especod AND c.Calibre=r.Calibre) THEN N'Calibre inexistente para la especie.'
          WHEN NOT EXISTS(SELECT 1 FROM dbo.ENVCAT c WHERE c.EmpCod=@emp AND c.EnvCod=r.EnvCod) THEN N'Envase inexistente en la empresa.'
          WHEN NOT EXISTS(SELECT 1 FROM dbo.MONEDAS c WHERE c.MonCod=r.MonCod) THEN N'Moneda inexistente.'
          WHEN EXISTS(SELECT 1 FROM #Prices q WHERE q.rowId<>r.rowId AND ${samePresentation('q', 'r')} AND ${overlaps('q', 'r')})
            THEN N'Vigencia duplicada o superpuesta en la carga.'
          WHEN EXISTS(SELECT 1 FROM dbo.LISTPRECIOSCONSIG p WITH(UPDLOCK,HOLDLOCK)
            WHERE p.EmpCod=@emp AND ${samePresentation('p', 'r')} AND ${overlaps('p', 'r')} AND NOT(${samePeriod('p', 'r')}))
            THEN N'La vigencia se superpone con otro precio existente.'
        END)) checks(message) WHERE checks.message IS NOT NULL OPTION (MAXDOP 1);
        SELECT TOP(1000) line,consigneeCode,speciesCode,caliber,packageCode,message FROM #Issues ORDER BY line,consigneeCode,speciesCode,caliber,packageCode;
        IF EXISTS(SELECT 1 FROM #Issues) RETURN;
        DECLARE @updated int,@created int;
        UPDATE p SET LSPPrecioU=r.LSPPrecioU,LSPLoginM=@login,LSPFecM=SYSUTCDATETIME()
        FROM dbo.LISTPRECIOSCONSIG p JOIN #Prices r ON ${samePresentation('p', 'r')} AND ${samePeriod('p', 'r')}
        WHERE p.EmpCod=@emp AND p.LSPPrecioU<>r.LSPPrecioU OPTION (MAXDOP 1);
        SET @updated=@@ROWCOUNT;
        INSERT dbo.LISTPRECIOSCONSIG(EmpCod,ConsCod,Especod,Calibre,EnvCod,MonCod,LSPFecD,LSPFecH,LSPPrecioU,LSPLoginC)
        SELECT @emp,ConsCod,Especod,Calibre,EnvCod,MonCod,LSPFecD,LSPFecH,LSPPrecioU,@login FROM #Prices r
        WHERE NOT EXISTS(SELECT 1 FROM dbo.LISTPRECIOSCONSIG p WITH(UPDLOCK,HOLDLOCK)
          WHERE p.EmpCod=@emp AND ${samePresentation('p', 'r')} AND ${samePeriod('p', 'r')}) OPTION (MAXDOP 1);
        SET @created=@@ROWCOUNT;
        SELECT @created created,@updated updated,COUNT(*)-@created-@updated unchanged FROM #Prices;`);
    if (issues.length) throw fail('Revise las filas indicadas. No se guardaron precios.', 409, issues);
    await tx.commit();
    return stats[0];
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}

async function savePrices(empCod, login, input, executor = null) {
  const rows = parsePrices(input);
  const body = `<prices>${rows.map((row) => `<price ${Object.entries(row).map(([key, value]) => `${key}="${xmlAttribute(value)}"`).join(' ')}/>`).join('')}</prices>`;
  return writePrices(login, (tx) => tx.request().input('emp', sql.SmallInt, empCod).input('rows', sql.NVarChar(sql.MAX), body), `
    DECLARE @xml xml=CONVERT(xml,@rows);
    SELECT IDENTITY(int,1,1) rowId,x.r.value('@line','int') line,x.r.value('@consignee','smallint') ConsCod,
      x.r.value('@species','smallint') Especod,CONVERT(char(10),x.r.value('@caliber','varchar(10)')) COLLATE DATABASE_DEFAULT Calibre,
      x.r.value('@package','smallint') EnvCod,x.r.value('@currency','smallint') MonCod,
      x.r.value('@validFrom','date') LSPFecD,x.r.value('@validTo','date') LSPFecH,x.r.value('@price','money') LSPPrecioU
    INTO #Prices FROM @xml.nodes('/prices/price') x(r);`, executor);
}

async function applyMassPrice(empCod, login, input = {}, executor = null) {
  const { filters, price, validFrom, validTo } = input || {};
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) throw fail('No se recibió el alcance del precio masivo.');
  const from = parseDate(validFrom, 'Fecha desde');
  const to = parseDate(validTo, 'Fecha hasta');
  if (from > to) throw fail('La fecha desde debe ser anterior o igual a la fecha hasta.');
  const value = parsePrice(price);
  return writePrices(login, (tx) => scopeRequest(tx, empCod, filters)
    .input('newPrice', sql.Money, value).input('from', sql.Date, from).input('to', sql.Date, to), `
    WITH Calibers AS (${eligibleCalibers})
    SELECT IDENTITY(int,1,1) rowId,0 line,c.ConsCod,a.Especod,a.Calibre,e.EnvCod,@currency MonCod,
      COALESCE(currentPrice.LSPFecD,@from) LSPFecD,COALESCE(currentPrice.LSPFecH,@to) LSPFecH,@newPrice LSPPrecioU
    INTO #Prices ${massPresentations} WHERE ${massWhere} OPTION (MAXDOP 1);`, executor);
}

module.exports = { MAX_ROWS, today, fail, listConsignees, listPresentations, getCatalogs, getExamples, savePrices, massScope, applyMassPrice };
