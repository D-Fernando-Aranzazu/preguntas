// Piezas que comparten varias pantallas.

import { h, svg, dialogo } from '../dom.js';
import { reproductor } from '../voz.js';
import { PORQUE, niveles, respondido } from '../porques.js';
import { CALIFICACIONES, DOMINIOS, dominio } from '../repaso.js';
import { relativo, dia } from '../fechas.js';
import { cuentaDeIdeas } from '../ideas.js';

export const ARRANQUES = [
  ['¿Por qué…?', '¿Por qué '],
  ['¿De dónde viene…?', '¿De dónde viene '],
  ['¿Qué problema resolvía…?', '¿Qué problema resolvía '],
  ['¿Qué pasaría si no existiera…?', '¿Qué pasaría si no existiera '],
  ['¿En qué se diferencia…?', '¿En qué se diferencia '],
];

/** Fichas que escriben el comienzo; el resto de la pregunta siempre es tuyo. */
export function arranques(area) {
  return h('div.fichas.corridas', { role: 'group', 'aria-label': 'Comienzos de pregunta' }, ARRANQUES.map(([rotulo, inicio]) => h('button.ficha', {
    type: 'button',
    onclick: () => {
      const inicios = ARRANQUES.map((a) => a[1]);
      const previo = inicios.find((i) => area.value.startsWith(i));
      const resto = previo ? area.value.slice(previo.length) : area.value;
      const cierre = resto.trim() ? resto : '?';
      escribir(area, inicio + cierre);
      const cursor = resto.trim() ? area.value.length : area.value.length - 1;
      area.focus();
      area.setSelectionRange(cursor, cursor);
    },
  }, rotulo)));
}

export function escribir(area, texto) {
  area.value = texto;
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

/** ¿Hay una pregunta de verdad, o solo el arranque sin completar? */
export function estaCompleta(texto) {
  const limpio = texto.trim();
  if (!/[\p{L}\p{N}]/u.test(limpio)) return false;
  return !ARRANQUES.some(([, i]) => limpio.replace(/[?\s]+$/, '') === i.trim());
}

/** Una explicación escrita: por niveles si tiene porqués, y con los atascos resaltados. */
export function conTrabas(texto, trabas = []) {
  const notas = new Map(trabas.map((t) => [t.n, t.nota]));
  const usadas = new Set();
  const marcar = (trozo) => trozo.split(/(\[¿\d+\?\])/).map((parte) => {
    const n = Number(parte.match(/^\[¿(\d+)\?\]$/)?.[1]);
    if (!notas.has(n)) return parte;
    usadas.add(n);
    return h('mark.traba', `aquí me trabé${notas.get(n) ? `: ${notas.get(n)}` : ''}`);
  });
  const [respuesta, ...porques] = niveles(texto);
  const cuerpo = porques.length
    ? [respuesta && h('div', marcar(respuesta)), porques.map((q) => h('div.porque', h('span.rotulo', PORQUE),
      q && h('div', marcar(q)), !respondido(q) && h('span.tenue', 'Hasta aquí llegué.')))]
    : marcar(texto);
  const sueltas = trabas.filter((t) => !usadas.has(t.n) && t.nota);
  return h('div.tuya', cuerpo, sueltas.map((t) => h('div', h('mark.traba', `me trabé: ${t.nota}`))));
}

/** Una explicación tal como se dio: escrita, hablada o ambas. */
export function explicacion({ texto, trabas = [], audios = [] }, siVacia) {
  if (!texto.trim() && !audios.length && !trabas.length) return h('p.tenue', siVacia);
  return h('div.pila.junta',
    (texto.trim() || trabas.length > 0) && conTrabas(texto, trabas),
    audios.length > 0 && h('div.fila', audios.map((a) => reproductor(a))));
}

/** Cómo salió una explicación: «Bien, 4 de 5 ideas». */
export const resultado = (intento) => [CALIFICACIONES[intento.calificacion - 1].nombre, cuentaDeIdeas(intento)].filter(Boolean).join(', ');

/** Un intento completo: lo que dijo de memoria y, si lo hubo, el segundo intento. */
export function intentoCompleto(intento, siVacia) {
  return [
    explicacion(intento, siVacia),
    intento.segundo && h('div.segundo', h('p.nota', 'Segundo intento, recién leída la respuesta:'), explicacion(intento.segundo)),
  ];
}

export function punto(estado) {
  const d = dominio(estado);
  return svg('svg', { class: 'punto', viewBox: '0 0 16 16', 'aria-hidden': 'true' },
    svg('circle', { class: `n${d}`, cx: 8, cy: 8, r: 6.5 }));
}

export function describirEstado(estado, hoy) {
  if (!estado) return DOMINIOS[0];
  const cuando = estado.vence <= hoy ? 'toca repasarla' : `vuelve ${relativo(estado.vence, hoy)}`;
  return `${DOMINIOS[dominio(estado)]}, ${cuando}`;
}

export const nombreTema = (ctx, id) => ctx.ix.temas.find((t) => t.id === id)?.nombre ?? 'Sin tema';

export const diaDe = (instante) => relativo(dia(instante));

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Preguntas cuyo texto contiene todas las palabras buscadas, recientes primero. */
export function buscar(ix, texto, { incluirExplicaciones = false } = {}) {
  const palabras = simple(texto).split(/\s+/).filter(Boolean);
  return [...ix.vivas.values()]
    .filter((p) => {
      const donde = simple(incluirExplicaciones
        ? [p.texto, p.correcta, p.origen, ...ix.intentos(p.id).flatMap((i) => [i.texto, i.segundo?.texto ?? ''])].join(' ')
        : p.texto);
      return palabras.every((w) => donde.includes(w));
    })
    .sort((a, b) => b.creada - a.creada);
}

/** Diálogo para elegir la pregunta padre. Devuelve id, null (ninguna) o undefined (cancelar). */
export function elegirPadre(ctx, excluir = new Set()) {
  return dialogo((cerrar) => {
    const lista = h('ul.lista');
    const campo = h('input', { type: 'search', placeholder: 'Buscar entre tus preguntas', 'aria-label': 'Buscar pregunta' });
    const pintar = () => {
      const halladas = buscar(ctx.ix, campo.value).filter((p) => !excluir.has(p.id)).slice(0, 30);
      lista.replaceChildren(...(halladas.length
        ? halladas.map((p) => h('li', h('button.item', { type: 'button', onclick: () => cerrar(p.id) },
          punto(ctx.ix.estados.get(p.id)), h('span.tuya', p.texto))))
        : [h('li.nota', 'No hay preguntas con esas palabras.')]));
    };
    campo.oninput = pintar;
    pintar();
    return h('div.pila', h('h2', '¿De cuál pregunta sale?'), campo,
      h('button.secundario', { type: 'button', onclick: () => cerrar(null) }, 'De ninguna: es una raíz nueva'), lista);
  });
}
