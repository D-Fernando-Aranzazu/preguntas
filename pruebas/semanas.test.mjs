// Semanas de uso simuladas: una sesión al día, siempre por «Tengo 10 minutos». Sirve para
// ver lo que una prueba suelta no ve: si los repasos se acumulan o si deja de salir lo nuevo.

import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar, elegirParaDiez, pendiente, vencidas } from '../js/cola.js';
import { INTERVALOS, dominio } from '../js/repaso.js';
import { medir } from '../js/ideas.js';
import { diasEntre, sumarDias } from '../js/fechas.js';

const INICIO = '2026-01-01';
const instante = (d, hora) => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x, hora).getTime(); };
const conSemilla = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** @param {(id: string, previos: object[], estado: object|null, hoy: string) => number} calificar */
function simular(calificar, { dias = 60, ausencia = [], falta = () => false, alMirar = () => {} } = {}) {
  const preguntas = [{ id: 'q0', texto: '¿0?', padreId: null, creada: instante(INICIO, 8) }];
  const intentos = [];
  const sesiones = [];
  const usos = [];
  const cola = [];
  for (let n = 0; n < dias; n++) {
    const hoy = sumarDias(INICIO, n);
    const ix = indexar({ preguntas, intentos, sesiones });
    cola.push(vencidas(ix, hoy).length);
    alMirar(ix, hoy);
    if ((n >= ausencia[0] && n < ausencia[1]) || falta(n)) continue;
    const id = elegirParaDiez(ix, hoy);
    const previos = ix.intentos(id);
    usos.push({ n, id, nueva: !previos.length });
    intentos.push({ id: `i${n}`, preguntaId: id, fecha: instante(hoy, 20), calificacion: calificar(id, previos, ix.estados.get(id), hoy) });
    // El cierre deja la pendiente que ya había; si se respondió, escribe una nueva.
    let siguiente = pendiente(indexar({ preguntas, intentos, sesiones }));
    if (!siguiente || !previos.length) {
      siguiente = `q${preguntas.length}`;
      preguntas.push({ id: siguiente, texto: `¿${siguiente}?`, padreId: id, creada: instante(hoy, 21) });
    }
    sesiones.push({ id: `s${n}`, inicio: instante(hoy, 20), fin: instante(hoy, 21), siguienteId: siguiente });
  }
  const estrenos = usos.filter((u) => u.nueva).map((u) => u.n);
  const sinNuevas = Math.max(...[...estrenos, dias].map((n, i) => n - (estrenos[i - 1] ?? 0)));
  return { ix: indexar({ preguntas, intentos, sesiones }), cola, usos, nuevas: estrenos.length, repasos: usos.length - estrenos.length, sinNuevas };
}

/** Acierta según cuánto tiempo pasó: a la fecha de repaso, tres de cada cuatro veces. */
const conMemoria = (semilla) => {
  const azar = conSemilla(semilla);
  return (id, previos, estado, hoy) => {
    const suerte = azar();
    if (!estado) return suerte < 0.4 ? 1 : suerte < 0.7 ? 2 : 3;
    const recuerda = 2 ** (-diasEntre(estado.ultimo, hoy) / (INTERVALOS[estado.nivel] * 2.5));
    if (suerte < recuerda) return suerte < recuerda * 0.35 ? 4 : 3;
    return suerte < (1 + recuerda) / 2 ? 2 : 1;
  };
};

const varias = (cuantas, fn) => Array.from({ length: cuantas }, (_, n) => fn(n + 1));

test('60 días, una sesión diaria: los repasos no se acumulan y nunca faltan preguntas nuevas', () => {
  const formas = {
    'siempre bien': () => 3,
    'siempre perfecto': () => 4,
    'cuesta al principio': (id, previos) => [2, 3, 3, 3][previos.length % 4],
    'una nunca sale': (id) => (id === 'q1' ? 1 : 3),
    // Una sola semilla puede salir bien por suerte: se miran veinte.
    ...Object.fromEntries(varias(20, (s) => [`con olvido ${s}`, conMemoria(s * 7919)])),
  };
  for (const [nombre, calificar] of Object.entries(formas)) {
    const { cola, nuevas, repasos, sinNuevas } = simular(calificar);
    if (process.env.VER) console.log(`${nombre}: ${nuevas} nuevas, ${repasos} repasos, cola máxima ${Math.max(...cola)}, al final ${cola.at(-1)}, más días sin nuevas ${sinNuevas}`);
    assert.ok(sinNuevas <= 11, `${nombre}: ${sinNuevas} días sin nada nuevo`); // diez repasos y vuelve lo nuevo
    assert.ok(Math.max(...cola) <= 12, `${nombre}: se acumularon ${Math.max(...cola)}`);
    assert.ok(repasos >= 20, `${nombre}: solo ${repasos} repasos`);
  }
});

test('uso irregular: faltando dos de cada cinco días tampoco se desborda', () => {
  for (const semilla of varias(20, (s) => s)) {
    const azar = conSemilla(semilla * 104729);
    const { cola, nuevas, repasos } = simular(conMemoria(semilla * 7919), { dias: 90, falta: (n) => n > 0 && azar() < 0.4 });
    if (process.env.VER) console.log(`irregular ${semilla}: ${nuevas} nuevas, ${repasos} repasos, cola máxima ${Math.max(...cola)}, al final ${cola.at(-1)}`);
    assert.ok(Math.max(...cola) <= 12, `se acumularon ${Math.max(...cola)}`);
    assert.ok(nuevas >= 6 && repasos >= 20, `${nuevas} nuevas y ${repasos} repasos`);
  }
});

test('quien siempre se pone la nota más alta que le dejan no llega a «Firme» con lo que no sabe', () => {
  // Nunca aprende: de cinco ideas dice una o ninguna, y elige lo máximo permitido.
  const azar = conSemilla(5);
  const flojo = () => (azar() < 0.5 ? 1 : 0);
  const conIdeas = simular(() => medir({ total: 5, dichas: flojo(), respondio: true }).tope);
  const sinTope = simular(() => 4);
  const firmes = ({ ix }) => [...ix.estados.values()].filter((e) => dominio(e) >= 3).length;
  if (process.env.VER) console.log(`firmes sin saber: ${firmes(sinTope)} si pudiera ponerse 4, ${firmes(conIdeas)} con ideas`);
  assert.ok(firmes(sinTope) > 5, 'la comparación tiene sentido');
  assert.equal(firmes(conIdeas), 0);
  // Sin pegar nunca una respuesta el tope es «Bien»: sube despacio y nunca de un solo día.
  const { ix } = simular(() => medir({ total: 0, dichas: 0, respondio: true }).tope);
  for (const [id, e] of ix.estados) if (dominio(e) >= 3) assert.ok(ix.intentos(id).length >= 2);
});

test('si nada sale, la cola no se desborda', () => {
  for (const nota of [1, 2]) {
    const { cola } = simular(() => nota);
    // Cada diez repasos entra una nueva, así que crece, pero muy despacio.
    assert.ok(Math.max(...cola) <= 10, `llegó a ${Math.max(...cola)}`);
  }
});

test('ningún repaso se queda esperando sin fin, ni en medio año ni con faltas', () => {
  for (let semilla = 1; semilla <= 8; semilla++) {
    const azar = conSemilla(semilla * 104729);
    for (const falta of [() => false, (n) => n > 0 && azar() < 0.4]) {
      let peor = 0;
      const memoria = conMemoria(semilla * 7919);
      simular(memoria, { dias: 180, falta, alMirar: (ix, hoy) => {
        for (const id of vencidas(ix, hoy)) peor = Math.max(peor, diasEntre(ix.estados.get(id).vence, hoy));
      } });
      if (process.env.VER) console.log(`semilla ${semilla}: el repaso más atrasado esperó ${peor} días`);
      // En ochenta medios años lo peor fueron 40 días, faltando mucho. Con el orden «la más
      // fácil primero» pasaba de 120 y no paraba de crecer.
      assert.ok(peor <= 45, `una pregunta llevaba ${peor} días esperando`);
    }
  }
});

test('tras tres semanas de ausencia la cola no se desborda, y se vuelve por donde es más fácil acertar', () => {
  // Probabilidad de recordar cada repaso el día del regreso, según el mismo modelo.
  const recuerda = (ix, id, hoy) => { const e = ix.estados.get(id); return 2 ** (-diasEntre(e.ultimo, hoy) / (INTERVALOS[e.nivel] * 2.5)); };
  let servida = 0;
  let masVieja = 0;
  for (let semilla = 1; semilla <= 20; semilla++) {
    const { cola } = simular(conMemoria(semilla * 7919), { dias: 90, ausencia: [25, 46], alMirar: (ix, hoy) => {
      if (hoy !== sumarDias(INICIO, 46) || !vencidas(ix, hoy).length) return;
      const id = elegirParaDiez(ix, hoy);
      if (!ix.estados.get(id)) return; // ese día tocaba una nueva
      servida += recuerda(ix, id, hoy) / 20;
      masVieja += recuerda(ix, vencidas(ix, hoy)[0], hoy) / 20;
    } });
    if (process.env.VER) console.log(`semilla ${semilla}: al volver ${cola[46]}, al mes ${cola[76]}`);
    assert.ok(cola[76] <= 12, `de ${cola[46]} pasó a ${cola[76]}`);
  }
  if (process.env.VER) console.log(`al volver se recuerda el ${Math.round(servida * 100)} % de las veces; con la más vieja sería el ${Math.round(masVieja * 100)} %`);
  assert.ok(servida > masVieja * 2, `${servida.toFixed(2)} frente a ${masVieja.toFixed(2)}`);
});
