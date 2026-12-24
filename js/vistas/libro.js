// El cuaderno: tus explicaciones, en orden, para leerlas como un libro.

import { h, descargar, avisar } from '../dom.js';
import { armarCuaderno, aMarkdown, sinMarcas } from '../cuaderno.js';
import { estaVencida } from '../repaso.js';
import { nombreTema, plural } from './comunes.js';
import { reproductor } from '../voz.js';

export function cuaderno(ctx) {
  const capitulos = armarCuaderno(ctx.ix);
  const total = capitulos.reduce((s, c) => s + c.entradas.length, 0);
  if (!total) {
    return h('div.pila', h('h1', 'Tu cuaderno'), h('p', 'Aquí se irá escribiendo solo, con tus explicaciones. Falta la primera.'),
      h('a.boton.principal', { href: '#/diez' }, 'Tengo 10 minutos'));
  }

  const entrada = ({ p, intento }, esRaiz) => {
    const cuerpo = h('div.pila.junta',
      sinMarcas(intento.texto) && h('p.tuya', sinMarcas(intento.texto)),
      intento.audios?.length > 0 && h('div.fila', intento.audios.map(reproductor)),
      p.origen && h('p.nota', `De dónde viene: ${p.origen}`));
    // Lo que toca repasar hoy no se muestra: leerlo antes arruinaría el repaso.
    const tapada = estaVencida(ctx.ix.estados.get(p.id), ctx.hoy);
    return h('article.pila.junta',
      !esRaiz && h('h3.tuya', h('a', { href: `#/pregunta/${p.id}` }, p.texto)),
      tapada ? h('details', h('summary', 'Hoy toca repasarla. Leer de todos modos'), cuerpo) : cuerpo);
  };

  return h('div.pila.amplia.cuaderno',
    h('div.pila.junta', h('h1', 'Tu cuaderno'),
      h('p.tenue', `${plural(total, 'explicación', 'explicaciones')} en ${plural(capitulos.length, 'capítulo', 'capítulos')}. Todo con tus palabras.`)),
    h('div.fila.no-imprimir',
      h('button.secundario', {
        type: 'button',
        onclick: () => {
          descargar(`mi-cuaderno-${ctx.hoy}.md`, aMarkdown(capitulos, (id) => nombreTema(ctx, id), ctx.hoy), 'text/markdown');
          avisar('Cuaderno descargado. Se abre en Obsidian o en cualquier editor.');
        },
      }, 'Descargar para Obsidian'),
      h('button.secundario', { type: 'button', onclick: () => print() }, 'Imprimir')),
    capitulos.map(({ raiz, entradas }) => h('section.capitulo',
      h('h2.tuya', h('a', { href: `#/pregunta/${raiz.id}` }, raiz.texto)),
      h('p.nota', nombreTema(ctx, raiz.temaId)),
      entradas.map((e) => entrada(e, e.p === raiz)))));
}
