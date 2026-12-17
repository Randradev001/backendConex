const test = require('node:test');
const assert = require('node:assert/strict');
const { parseZpl } = require('../src/modules/etiquetas/zpl/zplCore');
const { createImpresionMasivaService } = require('../src/impresion-worker/impresionMasiva.service');

const selection = {
  labelCode: 'POLCURA16', labelVersion: 4, speciesCode: 5, varietyCode: 14, caliber: '0XLD',
  containerCode: 2, categoryCode: 34, producerCode: '17', date: '2026-12-17', lot: 'LOTE 55'
};

const labelZpl = '^XA^PW799^LL400^FO10,10^A0N,30,30^FD{{codigo}} {{especie}} {{variedad}} {{calibre}} {{fecha}} {{productor}} {{lote}}^FS^PQ1000,1,1^XZ';

function fixture(zpl = labelZpl, withCorrelatives = true) {
  const row = {
    EnvCod: 2, Catcod: 34, ProdCod: '17', ProdNom: 'PRODUCTOR NORTE',
    EspeNom: 'CEREZAS', VarNom: 'BING', CalCod: 21, Calibre: '0XLD',
    EtiCod: 'POLCURA16', EtiVersion: 4, EtiDesignJson: JSON.stringify(parseZpl(zpl))
  };
  const inputs = {};
  const request = {
    input(name, _type, value) { inputs[name] = value; return this; },
    async query(query) {
      assert.doesNotMatch(query, /dbo\.(ORDPROC|LINCONFIG|LINEAS)\b/i);
      return { recordset: [row] };
    }
  };
  const reservations = [];
  let next = 50;
  const service = createImpresionMasivaService({
    poolProvider: async () => ({ request: () => request }),
    repository: {
      async reserveBoxNumbers(company, count, max) {
        reservations.push({ company, count, max });
        if (!withCorrelatives) return null;
        const first = next;
        next += count;
        return first;
      }
    }
  });
  return { row, service, inputs, reservations };
}

test('prepara lotes a partir de los datos ingresados y conserva los códigos de caja de 23 dígitos', async () => {
  const { service, inputs, reservations } = fixture();
  const first = await service.prepareBatch(3, { ...selection, quantity: 25, empCod: 9 });
  const last = await service.prepareBatch(3, { ...selection, quantity: 3, contextId: first.contextId });
  const zpl = first.zpl + last.zpl;

  assert.equal(inputs.EmpCod, 3);
  assert.equal(last.contextId, first.contextId);
  assert.deepEqual([first.count, last.count], [25, 3]);
  assert.deepEqual(reservations, [{ company: 3, count: 25, max: 999999 }, { company: 3, count: 3, max: 999999 }]);
  assert.equal(zpl.match(/\^XA/g).length, 28);
  assert.equal(zpl.match(/\^PQ1\n/g).length, 28);
  assert.doesNotMatch(zpl, /\^PQ1000/);
  const boxNumbers = [...zpl.matchAll(/\^FD(\d{6})0020340210000000>60 CEREZAS BING 0XLD 17\/12\/2026 PRODUCTOR NORTE LOTE 55/g)]
    .map((match) => Number(match[1]));
  assert.deepEqual(boxNumbers, Array.from({ length: 28 }, (_, index) => index + 50));
});

test('rechaza el siguiente lote si cambia su contexto antes de reservar nuevos correlativos', async () => {
  const { row, service, reservations } = fixture();
  const first = await service.prepareBatch(3, { ...selection, quantity: 25 });
  row.VarNom = 'SANTINA';
  await assert.rejects(service.prepareBatch(3, { ...selection, quantity: 25, contextId: first.contextId }), {
    code: 'PRINT_CONTEXT_CHANGED'
  });
  assert.equal(reservations.length, 1);
});

test('valida cantidad y diseño vacío antes de reservar correlativos', async () => {
  const { service, reservations } = fixture('^XA^PW799^LL400^XZ');
  await assert.rejects(service.prepareBatch(3, { ...selection, quantity: 1000 }), { code: 'INVALID_PRINT_SELECTION' });
  await assert.rejects(service.prepareBatch(3, { ...selection, quantity: 1 }), { code: 'INVALID_PRINT_DESIGN' });
  assert.deepEqual(reservations, []);
});

test('detiene el envío si el correlativo disponible no cabe en seis dígitos', async () => {
  const { service } = fixture(labelZpl, false);
  await assert.rejects(service.prepareBatch(3, { ...selection, quantity: 25 }), { code: 'PRINT_SEQUENCE_EXHAUSTED' });
});

test('exige una fecha válida cuando el diseño la imprime', async () => {
  const { service, reservations } = fixture();
  await assert.rejects(service.prepareBatch(3, { ...selection, date: '2026-02-30', quantity: 1 }), {
    code: 'INVALID_PRINT_SELECTION',
    message: /fecha de proceso/
  });
  assert.deepEqual(reservations, []);
});

test('una etiqueta con especie, variedad y calibre se prepara solo con esos tres datos', async () => {
  const { row, service, reservations } = fixture('^XA^PW799^LL400^FO10,10^A0N,30,30^FD{{especie}} {{variedad}} {{calibre}}^FS^XZ');
  Object.assign(row, { EnvCod: null, Catcod: null, ProdCod: null });
  const { labelCode, labelVersion, speciesCode, varietyCode, caliber } = selection;
  const batch = await service.prepareBatch(3, { labelCode, labelVersion, speciesCode, varietyCode, caliber, quantity: 1 });
  assert.match(batch.zpl, /\^FDCEREZAS BING 0XLD\^FS/);
  assert.deepEqual(reservations, []);
});

test('previsualiza la etiqueta con datos resueltos y un código de muestra sin reservar correlativos', async () => {
  const { service, reservations } = fixture();
  const preview = await service.preview(3, selection);
  assert.equal(preview.document.widthDots, 799);
  assert.equal(preview.document.heightDots, 400);
  assert.equal(preview.usesSampleCode, true);
  assert.equal(preview.document.elements[0].content, '00000000203402100000000 CEREZAS BING 0XLD 17/12/2026 PRODUCTOR NORTE LOTE 55');
  assert.deepEqual(reservations, []);
});
