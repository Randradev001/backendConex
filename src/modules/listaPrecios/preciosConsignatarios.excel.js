const ExcelJS = require('exceljs');
const { MAX_ROWS, fail, today, getExamples } = require('./preciosConsignatarios.service');

const columns = [
  { key: 'consigneeCode', header: 'Código consignatario', width: 23, numFmt: '0' },
  { key: 'speciesCode', header: 'Código especie', width: 17, numFmt: '0' },
  { key: 'caliber', header: 'Calibre', width: 16, numFmt: '@' },
  { key: 'packageCode', header: 'Código envase', width: 16, numFmt: '0' },
  { key: 'currencyCode', header: 'Código moneda', width: 17, numFmt: '0' },
  { key: 'validFrom', header: 'Vigente desde', width: 17, numFmt: 'yyyy-mm-dd' },
  { key: 'validTo', header: 'Vigente hasta', width: 17, numFmt: 'yyyy-mm-dd' },
  { key: 'price', header: 'Precio unitario', width: 18, numFmt: '#,##0.00##' }
];

async function template(empCod, executor = null) {
  const exampleRows = await getExamples(empCod, executor);
  const workbook = new ExcelJS.Workbook();
  for (const name of ['Precios', 'Ejemplos']) {
    const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = columns.map(({ numFmt, ...column }) => ({ ...column, style: { numFmt } }));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12633C' } };
    sheet.getRow(1).height = 20;
  }
  const validFrom = new Date(`${today()}T00:00:00Z`);
  const validTo = new Date(validFrom);
  validTo.setUTCMonth(validFrom.getUTCMonth() + 1, 0);
  const sample = { consigneeCode: 1, speciesCode: 1, packageCode: 1, currencyCode: 1 };
  workbook.getWorksheet('Ejemplos').addRows([
    { ...(exampleRows[0] || { ...sample, caliber: '001J' }), validFrom, validTo, price: 2.5 },
    { ...(exampleRows[1] || { ...sample, caliber: '002J' }), validFrom, validTo, price: 3.15 }
  ]);
  return workbook.xlsx.writeBuffer();
}

async function readWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw fail('No se pudo leer la planilla XLSX. Descargue el formato y vuelva a intentar.');
  }
  const sheet = workbook.getWorksheet('Precios');
  if (!sheet || columns.some(({ header }, i) => sheet.getCell(1, i + 1).value !== header) || sheet.getRow(1).actualCellCount !== columns.length)
    throw fail('La hoja Precios debe conservar los encabezados del formato descargado.');
  if (sheet.actualRowCount > MAX_ROWS + 1) throw fail(`La planilla admite hasta ${MAX_ROWS} filas con datos.`);
  const rows = [];
  const errors = [];
  sheet.eachRow((row, line) => {
    if (line === 1) return;
    const values = columns.map(({ key }, i) => {
      const value = row.getCell(i + 1).value;
      return [key, value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : value];
    });
    if (values.every(([, value]) => value == null || value === '')) return;
    if (values.some(([, value]) => value != null && !['string', 'number'].includes(typeof value))) {
      errors.push({ line, message: 'Ingrese valores directos en las celdas de la fila.' });
      return;
    }
    rows.push({ line, ...Object.fromEntries(values) });
  });
  if (errors.length) throw fail('Revise los datos de las filas indicadas.', 400, errors);
  if (!rows.length) throw fail('Complete los precios en la hoja Precios de la planilla.');
  return rows;
}

module.exports = { template, readWorkbook };
