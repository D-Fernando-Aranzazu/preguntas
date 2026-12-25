import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERVALOS, siguienteEstado, estadoDeRepaso, estaVencida, previsiones, dominio, seResiste } from '../js/repaso.js';
import { dia, sumarDias, diasEntre, relativo } from '../js/fechas.js';

const HOY = '2026-01-10';
const mediodia = (d) => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x, 12).getTime(); };
const intento = (d, calificacion) => ({ fecha: mediodia(d), calificacion });

test('los intervalos son 1, 3, 7, 16 y 35 días', () => {
  assert.deepEqual([...INTERVALOS], [1, 3, 7, 16, 35]);
});

test('primera calificación: 1 y 2 vuelven mañana, 3 en 3 días, 4 en 7', () => {
  const dias = [1, 2, 3, 4].map((c) => siguienteEstado(null, c, HOY).intervalo);
  assert.deepEqual(dias, [1, 1, 3, 7]);
});

test('calificar siempre "Bien" el día que toca recorre 1→3→7→16→35 y se queda en 35', () => {
  let e = siguienteEstado(null, 1, HOY);
  const vistos = [e.intervalo];
  for (let i = 0; i < 6; i++) { e = siguienteEstado(e, 3, e.vence); vistos.push(e.intervalo); }
  assert.deepEqual(vistos, [1, 3, 7, 16, 35, 35, 35]);
});

test('"No lo sabía" devuelve a 1 día desde cualquier nivel', () => {
  for (let nivel = 0; nivel < 5; nivel++) {
    const e = siguienteEstado({ nivel, ultimo: '2025-11-01', vence: HOY }, 1, HOY);
    assert.equal(e.intervalo, 1);
    assert.equal(e.vence, '2026-01-11');
  }
});

test('"A medias" baja un escalón, sin pasar de 1 día', () => {
  assert.equal(siguienteEstado({ nivel: 3, ultimo: '2025-12-25', vence: HOY }, 2, HOY).intervalo, 7);
  assert.equal(siguienteEstado({ nivel: 0, ultimo: '2026-01-09', vence: HOY }, 2, HOY).intervalo, 1);
});

test('"Perfecto" sube dos escalones con tope en 35', () => {
  assert.equal(siguienteEstado({ nivel: 1, ultimo: '2026-01-07', vence: HOY }, 4, HOY).intervalo, 16);
  assert.equal(siguienteEstado({ nivel: 3, ultimo: '2025-12-25', vence: HOY }, 4, HOY).intervalo, 35);
});

test('volver tarde y saberla cuenta a favor: el tiempo real transcurrido vale', () => {
  // Tocaba a los 3 días, volvió a los 20 y la supo: ya demostró 16.
  const e = { nivel: 1, ultimo: '2025-12-21', vence: '2025-12-24' };
  assert.equal(siguienteEstado(e, 3, HOY).intervalo, 16);
  // Si no la supo, la ausencia no regala nada.
  assert.equal(siguienteEstado(e, 1, HOY).intervalo, 1);
  assert.equal(siguienteEstado(e, 2, HOY).intervalo, 1);
});

test('repasar antes de tiempo no infla el nivel, pero fallar sí lo baja', () => {
  const e = { nivel: 2, ultimo: '2026-01-09', vence: '2026-01-16' };
  assert.equal(siguienteEstado(e, 4, HOY).nivel, 2);
  assert.equal(siguienteEstado(e, 4, HOY).vence, '2026-01-17');
  assert.equal(siguienteEstado(e, 1, HOY).nivel, 0);
});

test('una calificación inválida se rechaza', () => {
  for (const c of [0, 5, 2.5, '3', null]) assert.throws(() => siguienteEstado(null, c, HOY));
});

test('el estado se reconstruye del historial sin importar el orden', () => {
  const h = [intento('2026-01-01', 1), intento('2026-01-02', 3), intento('2026-01-05', 3)];
  const e = estadoDeRepaso(h);
  assert.equal(e.intervalo, 7);
  assert.equal(e.vence, '2026-01-12');
  assert.deepEqual(estadoDeRepaso([...h].reverse()), e);
  assert.equal(estadoDeRepaso([]), null);
});

test('se puede preguntar cómo estaba en una fecha pasada', () => {
  const h = [intento('2026-01-01', 1), intento('2026-01-02', 3)];
  assert.equal(estadoDeRepaso(h, mediodia('2026-01-01')).nivel, 0);
  assert.equal(estadoDeRepaso(h, mediodia('2025-12-31')), null);
});

test('vence el mismo día y sigue vencida después; sin responder no vence', () => {
  assert.equal(estaVencida({ vence: HOY }, HOY), true);
  assert.equal(estaVencida({ vence: HOY }, '2026-02-10'), true);
  assert.equal(estaVencida({ vence: HOY }, '2026-01-09'), false);
  assert.equal(estaVencida(null, HOY), false);
});

test('previsiones dice cuándo volvería con cada calificación', () => {
  assert.deepEqual(previsiones(null, HOY).map((p) => p.intervalo), [1, 1, 3, 7]);
});

test('dominio va de 0 (sin responder) a 5 (dominada)', () => {
  assert.equal(dominio(null), 0);
  assert.equal(dominio({ nivel: 0, comprobada: true }), 1);
  assert.equal(dominio({ nivel: 4, comprobada: true }), 5);
});

test('lo explicado un solo día no pasa de «Tomando forma»; recordarlo otro día sí', () => {
  const perfecto = siguienteEstado(null, 4, HOY);
  assert.equal(perfecto.intervalo, 7, 'la fecha no cambia');
  assert.equal(dominio(perfecto), 2);
  assert.equal(dominio(siguienteEstado(perfecto, 4, HOY)), 2, 'repetirla el mismo día no demuestra nada');
  assert.equal(dominio(siguienteEstado(perfecto, 3, perfecto.vence)), 4);
  assert.equal(dominio(siguienteEstado(perfecto, 1, perfecto.vence)), 1);
});

test('seResiste: tres seguidas sin salir', () => {
  const de = (...notas) => notas.map((calificacion) => ({ calificacion }));
  assert.equal(seResiste(de(1, 2)), false);
  assert.equal(seResiste(de(3, 1, 2, 1)), true);
  assert.equal(seResiste(de(1, 1, 3, 2)), false);
});

test('las fechas cruzan mes, año y bisiesto', () => {
  assert.equal(sumarDias('2025-12-31', 1), '2026-01-01');
  assert.equal(sumarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(diasEntre('2026-01-31', '2026-03-01'), 29);
  assert.equal(dia(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(relativo('2026-01-11', HOY), 'mañana');
  assert.equal(relativo('2026-01-01', HOY), 'hace 9 días');
});
