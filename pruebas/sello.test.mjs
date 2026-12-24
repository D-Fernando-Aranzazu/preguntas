import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularSello, sellado } from '../herramientas/sellar.mjs';

test('sw.js está sellado con los archivos actuales (si falla: npm run sellar)', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(sellado(sw, calcularSello()), sw);
});
