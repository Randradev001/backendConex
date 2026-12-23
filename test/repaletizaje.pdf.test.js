const test = require('node:test');
const assert = require('node:assert/strict');
const { groupFoliosBySpecies, renderRepaletizajePdf } = require('../src/modules/repaletizaje/repaletizaje.pdf');

const header = {
  repNum: 1,
  date: '2026-12-18',
  companyName: 'Planta',
  countryName: 'Chile',
  authorizedBy: 'Autorizador'
};

const folio = (number, speciesCode, speciesName) => ({
  folio: number,
  speciesCode,
  speciesName,
  inspectionNumber: 24,
  originalBoxes: 10,
  discountedBoxes: 8
});

const pageCount = (pdf) => [...pdf.toString('latin1').matchAll(/\/Type\s*\/Page\b/g)].length;

test('agrupa folios de una especie y muestra su encabezado una sola vez', async () => {
  const folios = [
    folio('1202601597', 1, 'Cerezas'),
    folio('1202601600', 1, 'Cerezas'),
    folio('1202601605', 1, 'Cerezas')
  ];
  assert.deepEqual(groupFoliosBySpecies(folios).map((group) => group.name), ['Cerezas']);
  const pdf = await renderRepaletizajePdf({ header, folios });
  assert.equal(pageCount(pdf), 1);
});

test('separa especies y conserva todos sus folios', async () => {
  const folios = [
    folio('1202601597', 1, 'Cerezas'),
    folio('1202601600', 2, 'Manzanas'),
    folio('1202601605', 1, 'Cerezas')
  ];
  const groups = groupFoliosBySpecies(folios);
  assert.deepEqual(groups.map((group) => group.name), ['Cerezas', 'Manzanas']);
  assert.deepEqual(groups.map((group) => group.folios.map((item) => item.folio)), [
    ['1202601597', '1202601605'],
    ['1202601600']
  ]);
  const pdf = await renderRepaletizajePdf({ header, folios });
  assert.equal(pageCount(pdf), 2);
});
