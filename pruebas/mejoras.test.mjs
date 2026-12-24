import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar } from '../js/cola.js';
import { plantar } from '../js/ramas.js';
import { faltantes, palabrasClave } from '../js/comparar.js';
import { retoPara } from '../js/retos.js';
import { armarCuaderno, aMarkdown } from '../js/cuaderno.js';

const p = (id, padreId, creada, mas) => ({ id, texto: `¿${id}?`, padreId, creada, temaId: null, correcta: '', origen: '', fuente: '', borrada: null, ...mas });
const i = (preguntaId, fecha, texto) => ({ id: preguntaId + fecha, preguntaId, fecha, texto, calificacion: 3, trabas: [] });

test('plantar: ninguna pregunta queda encima de otra, aun con 1500', () => {
  let s = 11;
  const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lista = Array.from({ length: 1500 }, (_, n) => p(`n${n}`, n < 5 ? null : `n${Math.floor(azar() < 0.6 ? n - 1 - azar() * 3 : azar() * n)}`, n + 1));
  const { nodos, ancho } = plantar(indexar({ preguntas: lista, intentos: [] }));
  assert.equal(nodos.length, 1500);
  const lugares = new Map();
  for (const n of nodos) {
    const clave = `${n.x.toFixed(3)}/${n.y}`;
    assert.ok(!lugares.has(clave), `${n.id} pisa a ${lugares.get(clave)}`);
    lugares.set(clave, n.id);
    assert.ok(n.x >= -1e-9 && n.x <= ancho + 1e-9);
    if (n.padre !== null) assert.equal(n.y, nodos[n.padre].y + 1);
  }
});

test('plantar: una cadena larga sube recta y un bosque vacío no falla', () => {
  const cadena = Array.from({ length: 2000 }, (_, n) => p(`n${n}`, n ? `n${n - 1}` : null, n + 1));
  const r = plantar(indexar({ preguntas: cadena, intentos: [] }));
  assert.equal(r.ancho, 0);
  assert.equal(r.alto, 1999);
  assert.deepEqual(plantar(indexar({ preguntas: [], intentos: [] })).nodos, []);
});

test('faltantes: dice qué términos no mencioné, sin importar plural ni tildes', () => {
  const correcta = 'ARP no autentica: cualquier equipo de la red puede responder con una dirección MAC falsa.';
  const mia = 'En las redes, un equipo pregunta por ARP y le cree al que responde';
  const f = faltantes(correcta, mia);
  assert.ok(f.includes('MAC') && f.includes('autentica') && f.includes('falsa'));
  for (const sobra of ['ARP', 'red', 'equipo', 'responder', 'puede', 'una']) assert.ok(!f.includes(sobra), sobra);
  assert.deepEqual(faltantes(correcta, correcta), []);
});

test('palabras clave: conserva siglas y números, ignora marcas y enlaces', () => {
  const c = [...palabrasClave('La IP 10.0.0.1 [¿1?] https://ejemplo.org usa TCP').values()];
  assert.deepEqual(c, ['IP', '10.0.0.1', 'TCP']);
});

test('los retos cambian en cada repaso y no aparecen la primera vez', () => {
  assert.equal(retoPara(0), null);
  assert.equal(new Set([1, 2, 3, 4, 5, 6].map(retoPara)).size, 6);
  assert.equal(retoPara(7), retoPara(1));
});

test('cuaderno: capítulos por raíz, última explicación con contenido, y Markdown limpio', () => {
  const ix = indexar({
    preguntas: [p('a', null, 1, { correcta: 'uno\ndos' }), p('b', 'a', 2), p('sola', null, 3)],
    intentos: [i('a', 1e12, 'buena [¿1?] , sí'), i('a', 1e12 + 9e8, ''), i('b', 1e12, 'hija')],
  });
  const c = armarCuaderno(ix);
  assert.equal(c.length, 1);
  assert.deepEqual(c[0].entradas.map((e) => e.intento.texto), ['buena [¿1?] , sí', 'hija']);
  const md = aMarkdown(c, () => 'Redes', '2026-01-01');
  assert.match(md, /^## ¿a\?$/m);
  assert.match(md, /^buena, sí$/m);
  assert.match(md, /> uno\n> dos/);
  assert.match(md, /^### ¿b\?$/m);
});
