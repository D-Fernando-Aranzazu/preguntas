import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar, vencidas, abiertas, pendiente, elegirParaDiez, pistaDe, camino, descendientes, buscarIgual } from '../js/cola.js';
import { formarArboles } from '../js/ramas.js';
import { sumarDias } from '../js/fechas.js';

const HOY = '2026-03-20';
const t = (d, hora = 12) => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x, hora).getTime(); };
const hace = (n, hora) => t(sumarDias(HOY, -n), hora);
const p = (id, padreId = null, creada = hace(50), mas = {}) => ({ id, texto: `¿${id}?`, padreId, creada, borrada: null, ...mas });
const i = (preguntaId, fecha, calificacion = 3) => ({ id: `${preguntaId}${fecha}`, preguntaId, fecha, calificacion });
const s = (fin, siguienteId) => ({ id: `s${fin}`, inicio: fin - 1, fin, siguienteId });

test('la pendiente es la que dejó el último cierre', () => {
  const ix = indexar({
    preguntas: [p('a'), p('b'), p('c', null, hace(1))],
    intentos: [i('a', hace(5))],
    sesiones: [s(hace(9), 'c'), s(hace(5, 13), 'b')],
  });
  assert.equal(pendiente(ix), 'b');
});

test('al responderla deja de estar pendiente y pasa a la abierta más reciente', () => {
  const ix = indexar({
    preguntas: [p('a'), p('b'), p('c', null, hace(1))],
    intentos: [i('b', hace(2))],
    sesiones: [s(hace(5), 'b')],
  });
  assert.equal(pendiente(ix), 'c');
});

test('una pregunta ya respondida puede volver a quedar de siguiente', () => {
  const ix = indexar({ preguntas: [p('a')], intentos: [i('a', hace(6))], sesiones: [s(hace(5), 'a')] });
  assert.equal(pendiente(ix), 'a');
});

test('borrar la siguiente no deja la app sin salida', () => {
  const ix = indexar({ preguntas: [p('a'), p('b', null, hace(1), { borrada: 1 })], intentos: [], sesiones: [s(hace(1), 'b')] });
  assert.equal(pendiente(ix), 'a');
  assert.equal(pendiente(indexar({ preguntas: [], intentos: [] })), null);
});

test('10 minutos: primero el repaso vencido, aunque haya pendiente; «Retomar» sigue en la pendiente', () => {
  const ix = indexar({ preguntas: [p('a'), p('b')], sesiones: [s(hace(5), 'b')], intentos: [i('a', hace(10))] });
  assert.equal(elegirParaDiez(ix, HOY), 'a');
  assert.equal(pendiente(ix), 'b');
});

test('10 minutos: un repaso que no salió no se repite enseguida si hay otra cosa', () => {
  const preguntas = [p('a'), p('b'), p('c')];
  const fallada = [i('a', hace(9)), i('a', hace(1), 1)];
  assert.equal(elegirParaDiez(indexar({ preguntas, intentos: [...fallada, i('c', hace(5))] }), HOY), 'c');
  assert.equal(elegirParaDiez(indexar({ preguntas, intentos: fallada, sesiones: [s(hace(1, 13), 'b')] }), HOY), 'b');
  assert.equal(elegirParaDiez(indexar({ preguntas: [p('a')], intentos: fallada }), HOY), 'a', 'si es la única, se sirve');
});

test('10 minutos: tras cinco repasos seguidos toca la pendiente, salvo que haya muchos esperando', () => {
  const ids = ['q', 'r', 't', 'u', 'v'];
  const intentos = ids.flatMap((id, n) => [i(id, hace(40 - n)), i(id, hace(1, 9 + n), 1)]);
  const preguntas = [...ids.map((id) => p(id)), p('nueva')];
  assert.notEqual(elegirParaDiez(indexar({ preguntas, intentos }), HOY), 'nueva', 'quedan cinco: primero esos');
  const tres = intentos.map((x) => (['q', 'r'].includes(x.preguntaId) ? { ...x, calificacion: 4 } : x));
  assert.equal(elegirParaDiez(indexar({ preguntas, intentos: tres }), HOY), 'nueva');
});

test('la pista se conserva cuando un repaso cierra sin escribir otra', () => {
  const pista = { ...s(hace(5), 'b'), dondeQuede: 'me falta el saludo' };
  const preguntas = [p('a'), p('b')];
  assert.equal(pistaDe(indexar({ preguntas, intentos: [], sesiones: [pista, s(hace(2), 'b')] }), 'b')?.dondeQuede, 'me falta el saludo');
  assert.equal(pistaDe(indexar({ preguntas, intentos: [], sesiones: [pista, s(hace(3), 'a'), s(hace(2), 'b')] }), 'b'), null, 'era de otra vuelta');
});

test('10 minutos: sin pendiente sirve repaso; sin repaso sirve pendiente; sin nada, null', () => {
  assert.equal(elegirParaDiez(indexar({ preguntas: [p('a')], intentos: [i('a', hace(10))] }), HOY), 'a');
  assert.equal(elegirParaDiez(indexar({ preguntas: [p('a'), p('b')], intentos: [i('a', hace(0))] }), HOY), 'b');
  assert.equal(elegirParaDiez(indexar({ preguntas: [], intentos: [] }), HOY), null);
});

test('vencidas: primero la que aún se puede recordar, sin borradas ni futuras', () => {
  const ix = indexar({
    preguntas: [p('a'), p('b'), p('c'), p('d', null, 1, { borrada: 1 })],
    intentos: [i('a', hace(5)), i('b', hace(20)), i('c', hace(1)), i('d', hace(40))],
  });
  assert.deepEqual(vencidas(ix, HOY), ['a', 'b']);
  assert.deepEqual(abiertas(ix), []);
});

test('si se borra un padre, las hijas cuelgan del abuelo', () => {
  const ix = indexar({ preguntas: [p('a'), p('b', 'a', 1, { borrada: 1 }), p('c', 'b')], intentos: [] });
  assert.deepEqual(camino(ix, 'c'), ['a', 'c']);
  assert.deepEqual([...descendientes(ix, 'a')], ['c']);
});

test('un círculo de padres importado no cuelga la app ni esconde preguntas', () => {
  const ix = indexar({ preguntas: [p('a', 'b'), p('b', 'a'), p('c', 'a'), p('d', 'noexiste')], intentos: [] });
  const vistas = formarArboles(ix).flatMap((x) => x.filas.map((f) => f.id)).sort();
  assert.deepEqual(vistas, ['a', 'b', 'c', 'd']);
});

test('buscarIgual ignora signos, tildes y mayúsculas', () => {
  const ix = indexar({ preguntas: [p('x', null, 1, { texto: '¿Por qué existe la NAT?' })], intentos: [] });
  assert.equal(buscarIgual(ix, 'por que existe la nat'), 'x');
  assert.equal(buscarIgual(ix, '¿?'), null);
});

test('árbol: una cadena sube derecho por una sola columna', () => {
  const cadena = Array.from({ length: 3000 }, (_, n) => p(`n${n}`, n ? `n${n - 1}` : null, n + 1));
  const [arbol] = formarArboles(indexar({ preguntas: cadena, intentos: [] }));
  assert.equal(arbol.columnas, 1);
  assert.equal(arbol.filas.length, 3000);
  assert.equal(arbol.filas[0].id, 'n0');
  assert.equal(arbol.filas[0].tamano, 3000);
});

test('árbol: la rama mayor es el tronco y las otras salen al lado', () => {
  const ix = indexar({ preguntas: [p('r', null, 1), p('chica', 'r', 2), p('grande', 'r', 3), p('nieta', 'grande', 4)], intentos: [] });
  const [a] = formarArboles(ix);
  assert.deepEqual(a.filas.map((f) => [f.id, f.columna, f.padre]), [['r', 0, null], ['chica', 1, 0], ['grande', 0, 0], ['nieta', 0, 2]]);
});
