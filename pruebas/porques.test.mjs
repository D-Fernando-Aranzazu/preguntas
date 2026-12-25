import test from 'node:test';
import assert from 'node:assert/strict';
import { cavar, diceAlgo, formular, niveles, porqueAbierto, profundidad, seExplico } from '../js/porques.js';
import { mejorExplicacion } from '../js/libro.js';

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

test('un nivel donde solo se marcó «Me trabé aquí» sigue sin responder', () => {
  const soloMarca = 'Empieza de cero.\n\n¿Y por qué?\nPorque borra lo guardado.\n\n¿Y por qué?\n[¿1?] ';
  assert.equal(profundidad(soloMarca), 1);
  assert.equal(profundidad('Empieza de cero.\n\n¿Y por qué?\n[¿1?]'), 0);
  assert.equal(profundidad('a\n\n¿Y por qué?\n[¿1?] [¿2?] …'), 0, 'dos marcas y puntos tampoco explican');
  assert.equal(porqueAbierto(soloMarca), '¿Por qué borra lo guardado?');
  // Tocar otra vez «¿Y por qué?» no apila un hueco, y la marca sigue ahí para seguir después de ella.
  assert.equal(cavar(soloMarca), soloMarca);
  assert.equal(cavar(soloMarca.trimEnd()), soloMarca);
  // En cuanto se escribe algo junto a la marca, ya es una respuesta.
  assert.equal(profundidad(`${soloMarca}porque es memoria`), 2);
  assert.equal(porqueAbierto(`${soloMarca}porque es memoria`), null);
  assert.equal(profundidad('a\n\n¿Y por qué?\nPorque sí [¿1?]'), 1);
});

test('una marca suelta tampoco es una respuesta: ni para preguntar por qué, ni para el libro', () => {
  assert.equal(diceAlgo('[¿1?] '), false);
  assert.equal(diceAlgo('\n\n¿Y por qué?\n[¿1?]'), false);
  assert.equal(diceAlgo('IP [¿1?]'), true);
  assert.equal(cavar('[¿1?]'), '[¿1?] ');
  assert.equal(seExplico({ texto: '[¿1?]', audios: [] }), false);
  assert.equal(seExplico({ texto: '[¿1?]', audios: [{ id: 'v' }] }), true, 'lo hablado sí cuenta');
  const de = (fecha, texto) => ({ fecha, texto, calificacion: 2, trabas: [], audios: [] });
  assert.equal(mejorExplicacion([de(1, 'La buena.'), de(2, '[¿1?]')]).intento.texto, 'La buena.');
  assert.equal(mejorExplicacion([de(2, '[¿1?]')]), null);
});
