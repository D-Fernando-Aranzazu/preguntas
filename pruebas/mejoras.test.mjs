import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar } from '../js/cola.js';
import { enTerrazas, plantar } from '../js/ramas.js';
import { faltantes, palabrasClave } from '../js/comparar.js';
import { retoPara } from '../js/retos.js';
import { armarLibro, aMarkdown, mejorExplicacion } from '../js/libro.js';

const p = (id, padreId, creada, mas) => ({ id, texto: `¿${id}?`, padreId, creada, temaId: null, correcta: '', origen: '', fuente: '', borrada: null, ...mas });
const i = (preguntaId, fecha, texto) => ({ id: preguntaId + fecha, preguntaId, fecha, texto, calificacion: 3, trabas: [] });

const bosque = (cuantas, raices, semilla) => {
  let s = semilla;
  const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lista = Array.from({ length: cuantas }, (_, n) => p(`n${n}`, null, n + 1));
  for (let n = raices; n < cuantas; n++) lista[n].padreId = `n${Math.max(0, Math.floor(azar() < 0.6 ? n - 1 - azar() * 3 : azar() * n))}`;
  return plantar(indexar({ preguntas: lista, intentos: [] }));
};

test('plantar: hay espacio entre los nudos, casi ninguna rama se cruza y todo cabe', () => {
  for (const semilla of [11, 12, 13]) {
    const { nodos, ancho, alto } = bosque(400, 4, semilla);
    assert.equal(nodos.length, 400);
    let juntos = 0;
    for (let a = 0; a < nodos.length; a++) {
      const n = nodos[a];
      assert.ok(n.x >= -1e-9 && n.x <= ancho + 1e-9 && n.y > 0 && n.y <= alto);
      for (let b = 0; b < a; b++) if (Math.hypot(n.x - nodos[b].x, n.y - nodos[b].y) < 0.3) juntos++;
    }
    assert.ok(juntos <= 8, `${juntos} pares de nudos demasiado juntos`);
    const giro = (o, q, r) => (q.x - o.x) * (r.y - o.y) - (q.y - o.y) * (r.x - o.x);
    const ramas = nodos.filter((n) => n.padre !== null).map((n) => [nodos[n.padre], n]);
    let cruces = 0;
    for (let a = 0; a < ramas.length; a++) {
      for (let b = 0; b < a; b++) {
        const [[o, q], [u, v]] = [ramas[a], ramas[b]];
        if (o === u || o === v || q === u || q === v) continue;
        if (giro(o, q, u) * giro(o, q, v) < 0 && giro(u, v, o) * giro(u, v, q) < 0) cruces++;
      }
    }
    assert.ok(cruces <= 12, `${cruces} cruces`);
  }
});

test('plantar: una cadena larga sube y un bosque vacío no falla', () => {
  const cadena = Array.from({ length: 2000 }, (_, n) => p(`n${n}`, n ? `n${n - 1}` : null, n + 1));
  const { nodos, ancho } = plantar(indexar({ preguntas: cadena, intentos: [] }));
  assert.ok(ancho < 2);
  assert.ok(nodos.every((n) => n.padre === null || n.y > nodos[n.padre].y));
  assert.deepEqual(plantar(indexar({ preguntas: [], intentos: [] })).nodos, []);
});

test('terrazas: todo cabe en la pantalla y varios árboles aprovechan el alto', () => {
  const parcelas = Array.from({ length: 9 }, () => ({ x: 0, ancho: 4, alto: 5 }));
  const { u, uy, lugares, suelos, alto } = enTerrazas(parcelas, 340, 480, 66);
  assert.ok(suelos.length > 1 && alto <= 480 + 1e-6);
  assert.ok(lugares.every((q) => q.x >= -1e-6 && q.x + 4 * u <= 340 + 1e-6 && q.y - 5 * uy >= 0));
  assert.equal(enTerrazas([{ x: 0, ancho: 0, alto: 2 }], 340, 480, 66).u, 66);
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

test('los retos cambian en cada repaso; no hay la primera vez ni si la última no salió', () => {
  const de = (cuantos, ultima = 3) => Array.from({ length: cuantos }, (_, n) => ({ calificacion: n === cuantos - 1 ? ultima : 3 }));
  assert.equal(retoPara([]), null);
  assert.equal(retoPara(de(2, 1)), null);
  assert.equal(new Set([1, 2, 3, 4, 5, 6].map((n) => retoPara(de(n)))).size, 6);
  assert.equal(retoPara(de(7)), retoPara(de(1)));
});

test('mejor explicación: la última que salió bien o el último segundo intento', () => {
  const bien = { ...i('a', 1e12, 'buena'), calificacion: 3 };
  const mal = { ...i('a', 2e12, 'dos palabras'), calificacion: 1 };
  const conSegundo = { ...mal, segundo: { texto: 'ahora completa', audios: [] } };
  assert.equal(mejorExplicacion([bien, mal]).intento.texto, 'buena', 'un tropiezo no tapa la buena');
  assert.deepEqual([mejorExplicacion([bien, conSegundo])].map((m) => [m.intento.texto, m.intento.fecha, m.recienLeida]), [['ahora completa', 2e12, true]]);
  assert.equal(mejorExplicacion([conSegundo, { ...bien, fecha: 3e12 }]).intento.texto, 'buena');
  assert.equal(mejorExplicacion([mal]).intento.texto, 'dos palabras');
  assert.equal(mejorExplicacion([{ ...mal, texto: '' }]), null);
});

test('libro: capítulos por raíz, última explicación con contenido, y Markdown limpio', () => {
  const ix = indexar({
    preguntas: [p('a', null, 1, { correcta: 'uno\ndos' }), p('b', 'a', 2), p('sola', null, 3)],
    intentos: [i('a', 1e12, 'buena [¿1?] , sí'), i('a', 1e12 + 9e8, ''), i('b', 1e12, 'hija\n\n¿Y por qué?\nPorque sí.\n\n¿Y por qué?\n')],
  });
  const c = armarLibro(ix);
  assert.equal(c.length, 1);
  assert.deepEqual(c[0].entradas.map((e) => e.intento.texto), ['buena [¿1?] , sí', 'hija\n\n¿Y por qué?\nPorque sí.\n\n¿Y por qué?\n']);
  const md = aMarkdown(c, () => 'Redes', '2026-01-01');
  assert.match(md, /^## ¿a\?$/m);
  assert.match(md, /^buena, sí$/m);
  assert.match(md, /> uno\n> dos/);
  assert.match(md, /^### ¿b\?$/m);
  assert.match(md, /^\*¿Y por qué\?\*\n\nPorque sí\.$/m);
  assert.equal(md.match(/¿Y por qué\?/g).length, 1, 'el porqué sin responder no se imprime');
});
