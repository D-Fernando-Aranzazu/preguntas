// Tu libro: tus explicaciones, en orden, para leerlas de corrido.

import { h, descargar, avisar } from '../dom.js';
import { armarLibro, aMarkdown, sinMarcas } from '../libro.js';
import { estaVencida } from '../repaso.js';
import { conTrabas, nombreTema, plural } from './comunes.js';
import { reproductor } from '../voz.js';

export function libro(ctx) {
  const capitulos = armarLibro(ctx.ix);
  const total = capitulos.reduce((s, c) => s + c.entradas.length, 0);
  if (!total) {
    return h('div.pila', h('h1', 'Tu libro'), h('p', 'Se irá escribiendo solo, con tus explicaciones. Falta la primera.'),
      h('a.boton.principal', { href: '#/diez' }, 'Tengo 10 minutos'));
  }
  const toca = (p) => estaVencida(ctx.ix.estados.get(p.id), ctx.hoy);
  const algunaToca = capitulos.some((c) => c.entradas.some((e) => toca(e.p)));

  const entrada = ({ p, intento, recienLeida }, esRaiz) => {
    const texto = sinMarcas(intento.texto);
    const extras = [
      intento.audios?.length > 0 && h('div.fila', intento.audios.map((a) => reproductor(a))),
      recienLeida && h('p.nota', 'Explicada recién leída la respuesta.'),
      p.origen && h('p.nota', `De dónde viene: ${p.origen}`),
    ];
    const cuerpo = h('div.pila.junta', texto && conTrabas(texto), extras);
    const articulo = h('article.pila.junta',
      !esRaiz && h('h3.tuya', h('a', { href: `#/pregunta/${p.id}` }, p.texto)), cuerpo);
    if (toca(p)) {
      // Lo que toca hoy solo se asoma: basta para reconocerlo, no para copiarlo.
      cuerpo.classList.add('asomo');
      articulo.append(h('button.texto.no-imprimir', {
        type: 'button', 'aria-label': `Leer completa: ${p.texto}`,
        onclick: (e) => { cuerpo.classList.remove('asomo'); e.currentTarget.remove(); },
      }, 'Leer completa'));
    }
    return articulo;
  };

  return h('div.pila.amplia',
    h('div.pila.junta', h('h1', 'Tu libro'),
      h('p.tenue', `${plural(total, 'explicación', 'explicaciones')} en ${plural(capitulos.length, 'capítulo', 'capítulos')}. Todo con tus palabras.`),
      algunaToca && h('p.nota.no-imprimir', 'Lo que toca repasar hoy solo se asoma, para que lo intentes antes de leerlo.')),
    h('div.fila.no-imprimir',
      h('button.secundario', {
        type: 'button',
        onclick: () => {
          descargar(`mi-libro-de-preguntas-${ctx.hoy}.md`, aMarkdown(capitulos, (id) => nombreTema(ctx, id), ctx.hoy), 'text/markdown');
          avisar('Libro descargado. Se abre en Obsidian o en cualquier editor.');
        },
      }, 'Llevar a Obsidian'),
      h('button.secundario', { type: 'button', onclick: () => print() }, 'Imprimir')),
    capitulos.map(({ raiz, entradas }) => h('section.capitulo',
      h('h2.tuya', h('a', { href: `#/pregunta/${raiz.id}` }, raiz.texto)),
      h('p.nota', nombreTema(ctx, raiz.temaId)),
      entradas.map((e) => entrada(e, e.p === raiz)))));
}
