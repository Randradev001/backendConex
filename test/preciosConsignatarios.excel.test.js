const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { template, readWorkbook } = require('../src/modules/listaPrecios/preciosConsignatarios.excel');

const emptyCatalog = { request: () => ({ input() { return this; }, async query() { return { recordset: [] }; } }) };

test('la plantilla trae dos ejemplos y la misma planilla admite precios reales sin cargar los ejemplos', async () => {
  const buffer = await template(1, emptyCatalog);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  assert.equal(book.getWorksheet('Ejemplos').actualRowCount, 3);
  assert.equal(book.getWorksheet('Precios').actualRowCount, 1);
  await assert.rejects(readWorkbook(buffer), /Complete los precios/);

  const prices = book.getWorksheet('Precios');
  prices.addRow([69, 1, '02JD', 3, 1, new Date('2026-12-21'), new Date('2026-12-31'), 2.5]);
  assert.deepEqual(await readWorkbook(await book.xlsx.writeBuffer()), [{
    line: 2, consigneeCode: 69, speciesCode: 1, caliber: '02JD', packageCode: 3, currencyCode: 1,
    validFrom: '2026-12-21', validTo: '2026-12-31', price: 2.5
  }]);
});

test('la importación informa la fila si contiene una fórmula y protege los encabezados', async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await template(1, emptyCatalog));
  const prices = book.getWorksheet('Precios');
  prices.addRow([69, 1, '02JD', 3, 1, '2026-12-21', '2026-12-31', { formula: '1+1', result: 2 }]);
  await assert.rejects(readWorkbook(await book.xlsx.writeBuffer()), {
    status: 400,
    rows: [{ line: 2, message: 'Ingrese valores directos en las celdas de la fila.' }]
  });
  prices.getCell('A1').value = 'Cliente';
  await assert.rejects(readWorkbook(await book.xlsx.writeBuffer()), /conservar los encabezados/);
});
