import test from 'node:test';
import assert from 'node:assert/strict';
import { cavar, formular, niveles, porqueAbierto, profundidad } from '../js/porques.js';

test('cavar agrega un nivel y no apila porqués vacíos', () => {
  const uno = cavar('Nadie pide la cédula.');
  assert.equal(uno, 'Nadie pide la cédula.\n\n¿Y por qué?\n');
  assert.equal(cavar(uno), uno);
  assert.equal(cavar(''), '');
  const dos = cavar(`${uno}Porque todos se conocían.`);
  assert.deepEqual(niveles(dos), ['Nadie pide la cédula.', 'Porque todos se conocían.', '']);
});

test('profundidad cuenta solo los porqués respondidos', () => {
  assert.equal(profundidad('Sin cavar. ¿Y por qué? dentro de una frase no cuenta'), 0);
  assert.equal(profundidad('a\n\n¿Y por qué?\nb\n\n¿Y por qué?\n'), 1);
  assert.equal(profundidad('a\n¿Y por qué?\nb\n  ¿Y por qué?  \nc'), 2);
});

test('formular convierte lo último explicado en pregunta', () => {
  const casos = {
    'Es un salón. Porque nadie pide la cédula.': '¿Por qué nadie pide la cédula?',
    'Pues porque todos se conocían': '¿Por qué todos se conocían?',
    'ARP no guarda quién respondió.': '¿Por qué ARP no guarda quién respondió?',
    'Es que los programas olvidan devolver la memoria [¿1?] ': '¿Por qué los programas olvidan devolver la memoria?',
    'No sé bien. ¿Será que nadie lo pensó?': '¿Será que nadie lo pensó?',
  };
  for (const [frase, esperada] of Object.entries(casos)) assert.equal(formular(frase), esperada);
  assert.equal(formular('...'), null);
  assert.ok(formular(`Porque ${'muy largo '.repeat(40)}`).length <= 135);
});

test('porqueAbierto solo existe si el último porqué quedó sin responder', () => {
  assert.equal(porqueAbierto('Nadie verifica.\n\n¿Y por qué?\n'), '¿Por qué nadie verifica?');
  assert.equal(porqueAbierto('Nadie verifica.\n\n¿Y por qué?\nPorque sí.'), null);
  assert.equal(porqueAbierto('Nadie verifica.'), null);
  assert.equal(porqueAbierto(''), null);
});
