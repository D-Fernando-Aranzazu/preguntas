import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_IDEAS, conservarMarcas, cuentaDeIdeas, medir, partirEnIdeas } from '../js/ideas.js';

test('una respuesta se parte en oraciones, sin romper siglas, números ni abreviaturas', () => {
  assert.deepEqual(partirEnIdeas('ARP (RFC 826, 1982) no autentica. Lo describió J. Postel con el Dr. Plummer, p. ej. para la IP 10.0.0.1. ¿Por qué? Porque confiaban; nadie pensó en desconfiar.'), [
    'ARP (RFC 826, 1982) no autentica.',
    'Lo describió J. Postel con el Dr. Plummer, p. ej. para la IP 10.0.0.1.',
    '¿Por qué? Porque confiaban',
    'nadie pensó en desconfiar.',
  ]);
  assert.deepEqual(partirEnIdeas('No. ARP no autentica.'), ['No. ARP no autentica.']);
  assert.deepEqual(partirEnIdeas('La tabla guarda lo último. Nadie verifica.'), ['La tabla guarda lo último.', 'Nadie verifica.']);
  assert.deepEqual(partirEnIdeas('  \n '), []);
});

test('viñetas y líneas son ideas; el título, los enlaces y las citas [1] no', () => {
  assert.deepEqual(partirEnIdeas('Tres pilares:\n- Confidencialidad\n• Integridad[2]\n3) Disponibilidad\nhttps://ejemplo.org/cia'), ['Confidencialidad', 'Integridad', 'Disponibilidad']);
  assert.deepEqual(partirEnIdeas('pide\nresponde\nguarda'), ['pide', 'responde', 'guarda']);
  assert.deepEqual(partirEnIdeas('- Una. Con dos frases.\n- Otra'), ['Una. Con dos frases.', 'Otra']);
});

test('un renglón cortado al pegar de un PDF se une', () => {
  assert.deepEqual(partirEnIdeas('Una fuga de memoria ocurre cuando un programa pide\nmemoria y no la devuelve.\nEl sistema se queda sin espacio.'), [
    'Una fuga de memoria ocurre cuando un programa pide memoria y no la devuelve.', 'El sistema se queda sin espacio.',
  ]);
});

test('una respuesta larguísima se agrupa: nunca más de siete casillas y nada se pierde', () => {
  const frases = Array.from({ length: 40 }, (_, n) => `La frase número ${n} dice algo.`);
  const seguidas = partirEnIdeas(frases.join(' '));
  assert.equal(seguidas.length, MAX_IDEAS);
  assert.equal(seguidas.join(' '), frases.join(' '));
  const parrafos = [0, 1, 2].map((n) => frases.slice(n * 10, n * 10 + 10).join(' '));
  assert.deepEqual(partirEnIdeas(parrafos.join('\n\n')), parrafos);
  assert.equal(partirEnIdeas(Array.from({ length: 30 }, (_, n) => `- viñeta ${n}`).join('\n')).length, MAX_IDEAS);
});

test('corregir la respuesta conserva lo marcado', () => {
  assert.deepEqual(conservarMarcas(['a', 'b', 'c'], ['b'], ['a', 'b corregida', 'c']), ['b corregida']);
  assert.deepEqual(conservarMarcas(['a', 'b'], ['b'], ['nueva', 'a', 'b']), ['b']);
  assert.deepEqual(conservarMarcas(['a', 'b'], ['a'], ['b', 'a']), ['a']);
  assert.deepEqual(conservarMarcas(['a'], ['a'], []), []);
});

test('medir: la nota llega hasta donde lo dicho la sostiene', () => {
  const tope = (total, dichas, respondio = true) => { const m = medir({ total, dichas, respondio }); return [m.tope, m.sugerida]; };
  assert.deepEqual(tope(5, 5), [4, 4]);
  assert.deepEqual(tope(5, 4), [3, 3], 'faltó una: no fue perfecto');
  assert.deepEqual(tope(4, 2), [3, 3], 'la mitad alcanza para «Bien»');
  assert.deepEqual(tope(5, 2), [2, 2], 'faltó más de la mitad');
  assert.deepEqual(tope(5, 0), [2, null], 'sin marcar nada no se sugiere: puede que falte marcar');
  assert.deepEqual(tope(0, 0), [3, null], 'sin con qué comparar no hay «perfecto»');
  assert.deepEqual(tope(5, 0, false), [1, 1], 'sin respuesta no hay nada que calificar mejor');
  assert.match(medir({ total: 5, dichas: 2, respondio: true }).motivo, /2 de 5 ideas.*al menos 3/);
});

test('cuentaDeIdeas: los intentos de antes, sin ideas, no inventan un cero', () => {
  assert.equal(cuentaDeIdeas({ ideas: [{ texto: 'a', dicha: true }, { texto: 'b', dicha: false }] }), '1 de 2 ideas');
  assert.equal(cuentaDeIdeas({ ideas: [] }), null);
  assert.equal(cuentaDeIdeas({}), null);
});
