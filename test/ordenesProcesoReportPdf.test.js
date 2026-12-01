const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const PDFDocument = require('pdfkit');
const { writeProcessReportPdf } = require('../src/controllers/ordenesProceso.controller');

const sampleData = (detail) => ({
  order: {
    Ordpnum: 8, EmpCod: 1, OrdpFecha: '2026-11-30', OrdpHHIniP: '2026-11-30 04:40',
    OrdpHHFinP: '2026-11-30 11:36', EspeNom: 'Cerezas', VarNom: 'SANTINA',
    ProdCod: 1, ProdNom: 'CSG - 88510', ProdProvincia: 'CACHAPOAL(VI REGION)',
    ProdComuna: '50', TempCod: '2026-2027', OrdpTotKilos: 18070.04,
    OrdpKilosExp: 12737.5, OrdpKilosCom: 3065, OrdpDesecho: 1567
  },
  lots: [39, 40, 41, 42].map((Ordp1Nlote) => ({ Ordp1Nlote })),
  detail,
  company: { EmpNom: 'La Viña ltda', EmpGiro: 'Control de exportación', EmpDir: 'Fundo Santa Eugenia s/n', EmpRut: 88462100, EmpDV: '3' },
  yieldPercentage: 70.49
});

const render = (data) => new Promise((resolve, reject) => {
  const doc = new PDFDocument({ size: 'Letter', margin: 38, bufferPages: true });
  const stream = new PassThrough();
  const chunks = [];
  stream.on('data', (chunk) => chunks.push(chunk));
  stream.on('error', reject);
  stream.on('end', () => resolve(Buffer.concat(chunks)));
  doc.pipe(stream);
  writeProcessReportPdf(doc, data);
});

test('el informe de proceso agrega gráficos y conclusiones calculadas', async () => {
  const detail = [
    ['000J', 180, 450], ['002J', 177, 442.5], ['00JD', 404, 1010],
    ['02JD', 1577, 3942.5], ['02JDD', 1334, 3335], ['03JD', 502, 1255],
    ['03JDD', 650, 1625], ['0JDD', 271, 677.5]
  ].map(([Calibre, Cajas, Kilos]) => ({ EnvNom: 'C 2.5K', CatNom: 'ML2G', Catcod: 'ML2G', Calibre, Cajas, Kilos }));

  const pdf = await render(sampleData(detail));
  const raw = pdf.toString('latin1');
  assert.ok(pdf.length > 8000);
  assert.match(raw, /\/Count 4/);
});

test('el informe se genera aunque el proceso no tenga cajas capturadas', async () => {
  const pdf = await render(sampleData([]));
  assert.ok(pdf.length > 5000);
  assert.match(pdf.toString('latin1'), /\/Count 3/);
});
