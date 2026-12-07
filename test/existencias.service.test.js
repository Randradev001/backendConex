const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFilters, permissions } = require('../src/modules/existencias/existencias.service');

test('conserva los tres permisos históricos de consultas', () => {
  assert.deepEqual(permissions.processed, { sistema: 100, modulo: 10, programa: 11 });
  assert.deepEqual(permissions.inspected, { sistema: 100, modulo: 10, programa: 20 });
  assert.deepEqual(permissions.pallets, { sistema: 100, modulo: 10, programa: 21 });
});

test('acepta intervalos de fecha abiertos', () => {
  assert.equal(parseFilters({ from: '', to: '2026-12-07' }).from, null);
  assert.equal(parseFilters({ from: '2026-11-01', to: '' }).to, null);
  assert.deepEqual(parseFilters({ from: '', to: '' }).from, null);
});

test('rechaza un intervalo invertido', () => {
  assert.throws(() => parseFilters({ from: '2026-12-08', to: '2026-12-07' }), /Desde no puede ser posterior/);
});

test('la exportación solicita el conjunto completo', () => {
  const filters = parseFilters({ page: 8, pageSize: 10 }, { all: true });
  assert.equal(filters.page, 1);
  assert.equal(filters.pageSize, 1000000);
});
