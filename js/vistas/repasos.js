// Los repasos de hoy y los que vienen.

import { h } from '../dom.js';
import { vencidas } from '../cola.js';
import { relativo } from '../fechas.js';
import { punto } from './comunes.js';

export function repasos(ctx) {
  const { ix, hoy } = ctx;
  const deHoy = vencidas(ix, hoy);
  const luego = [...ix.vivas.keys()]
    .filter((id) => ix.estados.get(id)?.vence > hoy)
    .sort((a, b) => ix.estados.get(a).vence.localeCompare(ix.estados.get(b).vence))
    .slice(0, 12);
  const fila = (id, ruta, nota) => h('li', h('a', { href: `#/${ruta}/${id}` },
    punto(ix.estados.get(id)),
    h('span', h('span.tuya', ix.vivas.get(id).texto), nota && h('span.nota', nota))));

  return h('div.pila.amplia',
    h('div.pila.junta', h('h1', 'Repasos'),
      h('p.tenue', deHoy.length ? 'Explica una sin mirar. Las demás pueden esperar.' : 'Hoy no toca ninguno.')),
    deHoy.length > 0 && h('ul.lista', deHoy.map((id) => fila(id, 'retomar'))),
    luego.length > 0 && h('div.pila.junta', h('h2', 'Vienen después'),
      h('ul.lista', luego.map((id) => fila(id, 'pregunta', `Vuelve ${relativo(ix.estados.get(id).vence, hoy)}`)))));
}
