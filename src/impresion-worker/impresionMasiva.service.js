const { createHash } = require('node:crypto');
const { getPool, sql } = require('../conectorMysql/conectorSqlServer');
const { generateZpl, resolveContent, tokenizeZpl, validateDocument } = require('../modules/etiquetas/zpl/zplCore');
const { createImpresionRepository } = require('./impresion.repository');
const { buildPreparedLabel, unresolvedVariables, variableValues } = require('./impresion.service');

const MAX_BATCH = 25;
const MAX_BATCH_BYTES = 256 * 1024;
const MAX_BOX_NUMBER = 999999;

const CURRENT_LABEL_SQL = `
  FROM dbo.ETIQUETA lbl
  INNER JOIN dbo.ETIQUETAVERSION ver ON ver.EmpCod=lbl.EmpCod AND ver.EtiCod=lbl.EtiCod AND ver.EtiVigente=1`;

const PRINT_CATALOGS_SQL = `
  SELECT RTRIM(lbl.EtiCod) AS code, RTRIM(lbl.EtiNombre) AS name, ver.EtiVersion AS version, ver.EtiDesignJson
  ${CURRENT_LABEL_SQL}
  WHERE lbl.EmpCod=@EmpCod AND lbl.EtiActiva=1 ORDER BY lbl.EtiNombre, lbl.EtiCod;

  SELECT Especod AS code, RTRIM(EspeNom) AS name
  FROM dbo.ESPECIES WHERE EmpCod=@EmpCod AND Especod>0 ORDER BY EspeNom;

  SELECT Especod AS speciesCode, VarCod AS code, RTRIM(VarNom) AS name
  FROM dbo.ESPECIES1 WHERE EmpCod=@EmpCod AND VarCod>0 ORDER BY VarNom;

  SELECT Especod AS speciesCode, RTRIM(Calibre) AS code
  FROM dbo.CALIBRES WHERE EmpCod=@EmpCod AND CalCod BETWEEN 0 AND 999
  ORDER BY Especod, CalCod, Calibre;

  SELECT EnvCod AS code, RTRIM(EnvNom) AS name
  FROM dbo.ENVCAT WHERE EmpCod=@EmpCod AND EnvCod BETWEEN 0 AND 999 ORDER BY EnvNom;

  SELECT EnvCod AS containerCode, Catcod AS code, RTRIM(CatNom) AS name
  FROM dbo.ENVCAT1 WHERE EmpCod=@EmpCod AND Catcod BETWEEN 0 AND 999 ORDER BY CatNom;

  SELECT RTRIM(ProdCod) AS code, RTRIM(ProdNom) AS name
  FROM dbo.PRODUCTORES WHERE EmpCod=@EmpCod AND RTRIM(ProdCod)<>'' ORDER BY ProdNom;
`;

const PRINT_BATCH_CONTEXT_SQL = `
  SELECT e.EspeNom, e.EspeNomExt, v.VarNom, cal.CalCod, cal.Calibre,
    p.ProdCod, p.ProdNom, p.ProdNom2, p.ProdCodExt, p.ProdComuna, p.ProdProvincia,
    env.EnvCod, env.EnvNom, env.EnvNomExt, cat.Catcod, cat.CatNom, cat.CatNomExt,
    lbl.EtiCod, ver.EtiVersion, ver.EtiDesignJson, cfg.ConfTipFecha, cfg.ConfSepFec
  ${CURRENT_LABEL_SQL}
  INNER JOIN dbo.ESPECIES e ON e.EmpCod=lbl.EmpCod AND e.Especod=@SpeciesCode
  INNER JOIN dbo.ESPECIES1 v ON v.EmpCod=e.EmpCod AND v.Especod=e.Especod AND v.VarCod=@VarietyCode
  INNER JOIN dbo.CALIBRES cal ON cal.EmpCod=e.EmpCod AND cal.Especod=e.Especod
    AND cal.Calibre=@Caliber AND cal.CalCod BETWEEN 0 AND 999
  LEFT JOIN dbo.ENVCAT env ON env.EmpCod=lbl.EmpCod AND env.EnvCod=@ContainerCode
  LEFT JOIN dbo.ENVCAT1 cat ON cat.EmpCod=env.EmpCod AND cat.EnvCod=env.EnvCod AND cat.Catcod=@CategoryCode
  LEFT JOIN dbo.PRODUCTORES p ON p.EmpCod=lbl.EmpCod AND p.ProdCod=@ProducerCode
  LEFT JOIN dbo.CONFIGETI cfg ON cfg.EmpCod=lbl.EmpCod AND cfg.ConfCod=lbl.EtiConfCodOrigen AND cfg.ConfLinea=1
  WHERE lbl.EmpCod=@EmpCod AND lbl.EtiCod=@LabelCode AND lbl.EtiActiva=1 AND ver.EtiVersion=@LabelVersion;
`;

class BatchPrintError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const integer = (value, max, label, min = 1) => {
  if (!['number', 'string'].includes(typeof value) || !/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max) {
    throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', `${label} debe ser un entero entre ${min} y ${max}.`);
  }
  return Number(value);
};

const code = (value, max, label) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', `${label} no es válido.`);
  return text;
};

const singleLabel = (zpl) => {
  const tokens = tokenizeZpl(zpl);
  const formats = tokens.filter((token) => token.prefix === '^' && ['XA', 'XZ'].includes(token.code));
  if (formats.length !== 2 || formats[0].code !== 'XA' || formats[1].code !== 'XZ' ||
      tokens.some((token) => ['CC', 'CT'].includes(token.code))) {
    throw new Error('El diseño debe contener un único formato de etiqueta ZPL.');
  }
  if (!tokens.some((token) => token.prefix === '^' && token.start > formats[0].start && token.start < formats[1].start &&
      token.payload.trim() && ['FD', 'FV', 'GB', 'GC', 'GD', 'GE', 'GF', 'IL', 'IM', 'XG', 'XF'].includes(token.code))) {
    throw new Error('La versión vigente no contiene campos que se puedan imprimir.');
  }
  const quantities = tokens.filter((token) => token.prefix === '^' && token.code === 'PQ');
  for (const token of quantities.reverse()) {
    zpl = `${zpl.slice(0, token.start)}${zpl.slice(token.end)}`;
  }
  const closing = zpl.toUpperCase().lastIndexOf('^XZ');
  return `${zpl.slice(0, closing)}^PQ1\n${zpl.slice(closing)}\n`;
};

const readDesign = (json) => {
  const design = validateDocument(JSON.parse(json));
  const markers = Object.fromEntries((design.variables || []).map(({ name }) => [name, `{{${name}}}`]));
  const tags = new Set(unresolvedVariables(singleLabel(generateZpl(design, { variableValues: markers }))));
  const uses = (...names) => names.some((name) => tags.has(name));
  const category = uses('codigo', 'categoria', 'categoria_externa');
  return {
    design,
    usesBoxCode: tags.has('codigo'),
    fields: {
      container: category || uses('envase', 'envase_externo'),
      category,
      producer: uses('productor', 'productor_codigo', 'productor_secundario', 'comuna', 'provincia'),
      date: uses('fecha'),
      lot: uses('lote')
    }
  };
};

const present = (value) => value != null && value !== '';
const parseDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : undefined;
};

const manualPrintContext = (row, data) => {
  const { design, fields, usesBoxCode } = readDesign(row.EtiDesignJson);
  const processDate = parseDate(data.date);
  const lot = typeof data.lot === 'string' ? data.lot.trim() : '';
  if ((fields.container || present(data.containerCode)) && row.EnvCod == null) {
    throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', 'Seleccione un envase válido.');
  }
  if ((fields.category || present(data.categoryCode)) && row.Catcod == null) {
    throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', 'Seleccione una categoría del envase elegido.');
  }
  if ((fields.producer || present(data.producerCode)) && !row.ProdCod) {
    throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', 'Seleccione un productor válido.');
  }
  if (fields.date && !processDate) throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', 'Ingrese una fecha de proceso válida.');
  if (fields.lot && !lot) throw new BatchPrintError(400, 'INVALID_PRINT_SELECTION', 'Ingrese el lote que se imprimirá en la etiqueta.');

  return {
    labelCode: row.EtiCod,
    labelVersion: row.EtiVersion,
    labelDesign: design,
    usesBoxCode,
    speciesName: row.EspeNom,
    speciesExternalName: row.EspeNomExt,
    varietyName: row.VarNom,
    caliber: row.Calibre,
    caliberCode: Number(row.CalCod),
    envCode: Number(row.EnvCod ?? 0),
    containerName: row.EnvNom,
    containerExternalName: row.EnvNomExt,
    categoryCode: Number(row.Catcod ?? 0),
    categoryName: row.CatNom,
    categoryExternalName: row.CatNomExt,
    producerCode: row.ProdCod,
    producerName: row.ProdNom,
    producerSecondaryName: row.ProdNom2,
    producerExternalCode: row.ProdCodExt,
    producerCommune: row.ProdComuna,
    producerProvince: row.ProdProvincia,
    processDate,
    lot,
    dateFormatType: row.ConfTipFecha,
    dateSeparator: row.ConfSepFec,
    // El lector GX requiere 23 dígitos. Cero conserva los segmentos sin asignar una línea física.
    machine: 0,
    lineId: 0,
    personCode: 0
  };
};

const createImpresionMasivaService = ({
  poolProvider = getPool,
  repository = createImpresionRepository({ poolProvider })
} = {}) => {
  const companyRequest = async (company) => {
    if (!Number.isInteger(Number(company)) || Number(company) < 1 || Number(company) > 32767) {
      throw new BatchPrintError(401, 'COMPANY_CONTEXT_REQUIRED', 'La sesión no tiene una empresa válida.');
    }
    const pool = await poolProvider();
    return pool.request().input('EmpCod', sql.SmallInt, Number(company));
  };

  const catalogs = async (company) => {
    const result = await (await companyRequest(company)).query(PRINT_CATALOGS_SQL);
    const [versions, species, varieties, calibers, containers, categories, producers] = result.recordsets;
    const labels = versions.flatMap(({ EtiDesignJson, ...label }) => {
      try {
        return [{ ...label, fields: readDesign(EtiDesignJson).fields }];
      } catch {
        return [];
      }
    });
    return { labels, species, varieties, calibers, containers, categories, producers, maxQuantity: MAX_BOX_NUMBER, maxBatch: MAX_BATCH };
  };

  const resolveLabel = async (company, payload, boxNumber) => {
    const data = payload || {};
    const labelCode = code(data.labelCode, 10, 'El código de etiqueta');
    const labelVersion = integer(data.labelVersion, 2147483647, 'La versión');
    const speciesCode = integer(data.speciesCode, 32767, 'La especie');
    const varietyCode = integer(data.varietyCode, 2147483647, 'La variedad');
    const caliber = code(data.caliber, 10, 'El calibre');
    const containerCode = present(data.containerCode) ? integer(data.containerCode, 999, 'El envase', 0) : null;
    const categoryCode = present(data.categoryCode) ? integer(data.categoryCode, 999, 'La categoría', 0) : null;
    const producerCode = present(data.producerCode) ? code(data.producerCode, 6, 'El productor') : null;

    const request = await companyRequest(company);
    const { recordset: [row] } = await request
      .input('LabelCode', sql.Char(10), labelCode).input('LabelVersion', sql.Int, labelVersion)
      .input('SpeciesCode', sql.SmallInt, speciesCode)
      .input('VarietyCode', sql.Int, varietyCode).input('Caliber', sql.Char(10), caliber)
      .input('ContainerCode', sql.SmallInt, containerCode).input('CategoryCode', sql.SmallInt, categoryCode)
      .input('ProducerCode', sql.Char(6), producerCode)
      .query(PRINT_BATCH_CONTEXT_SQL);
    if (!row) {
      throw new BatchPrintError(409, 'PRINT_SELECTION_UNAVAILABLE', 'La etiqueta vigente, la especie, la variedad o el calibre ya no están disponibles. Actualice los datos.');
    }

    try {
      const context = manualPrintContext(row, data);
      const prepared = buildPreparedLabel(context, boxNumber);
      return { context, code: prepared.code, sample: singleLabel(prepared.zpl) };
    } catch (error) {
      if (error instanceof BatchPrintError) throw error;
      throw new BatchPrintError(422, 'INVALID_PRINT_DESIGN', error.message);
    }
  };

  const preview = async (company, payload) => {
    const { context, code } = await resolveLabel(company, payload, 0);
    const { widthDots, heightDots, dpi, displayRotation, elements } = context.labelDesign;
    const values = variableValues(context, code.replace('>6', ''));
    return {
      document: {
        widthDots, heightDots, dpi, displayRotation,
        elements: elements.filter((element) => element.visible !== false).map((element) => ({
          ...element,
          content: resolveContent(element.content, context.labelDesign, values)
        }))
      },
      usesSampleCode: context.usesBoxCode
    };
  };

  const prepareBatch = async (company, payload) => {
    const data = payload || {};
    const quantity = integer(data.quantity, MAX_BATCH, 'La cantidad del lote');
    const { context, sample } = await resolveLabel(company, data, MAX_BOX_NUMBER);
    const contextId = createHash('sha256').update(JSON.stringify(context)).digest('hex');
    if (data.contextId != null && data.contextId !== contextId) {
      throw new BatchPrintError(409, 'PRINT_CONTEXT_CHANGED', 'Los datos de la etiqueta cambiaron durante la impresión.');
    }
    const batchSize = Math.min(quantity, Math.floor(MAX_BATCH_BYTES / Buffer.byteLength(sample)));
    if (!batchSize) throw new BatchPrintError(422, 'PRINT_LABEL_TOO_LARGE', 'El tamaño del diseño supera 256 KB y no se puede enviar por lotes.');
    if (!context.usesBoxCode) return { zpl: sample.repeat(batchSize), count: batchSize, contextId };

    const firstBoxNumber = await repository.reserveBoxNumbers(Number(company), batchSize, MAX_BOX_NUMBER);
    if (firstBoxNumber == null) {
      throw new BatchPrintError(409, 'PRINT_SEQUENCE_EXHAUSTED', 'El correlativo ETILIN no tiene suficientes números de seis dígitos para este lote.');
    }
    const zpl = Array.from({ length: batchSize }, (_, index) => singleLabel(buildPreparedLabel(context, firstBoxNumber + index).zpl)).join('');
    return { zpl, count: batchSize, contextId };
  };

  return { catalogs, preview, prepareBatch };
};

module.exports = { createImpresionMasivaService };
