// Detalle de una pregunta: de dónde salió, tus explicaciones y lo que salió de ella.

import { h, avisar } from '../dom.js';
import { guardar } from '../bd.js';
import { camino } from '../cola.js';
import { CALIFICACIONES, estaVencida } from '../repaso.js';
import { fechaLarga, dia } from '../fechas.js';
import { ir, irSinHistorial } from '../app.js';
import { conTrabas, describirEstado, nombreTema, punto } from './comunes.js';

const esEnlace = (t) => /^https?:\/\/\S+$/i.test(t);

export function pregunta(ctx, id) {
  const { ix, hoy } = ctx;
  const p = ix.vivas.get(id);
  if (!p) return irSinHistorial('arbol');
  const estado = ix.estados.get(id);
  const intentos = [...ix.intentos(id)].reverse();
  const antes = camino(ix, id).slice(0, -1);

  const explicaciones = h('div.pila.amplia',
    p.correcta && h('div.bloque', h('h2', 'Respuesta correcta'), h('div.tuya', p.correcta)),
    p.origen && h('div.bloque', h('h2', 'De dónde viene'), h('div.tuya', p.origen)),
    intentos.map((i, n) => h('div.bloque', { class: `bloque${n === 0 ? ' ahora' : ''}` },
      h('h2', fechaLarga(dia(i.fecha))),
      h('p.nota', CALIFICACIONES[i.calificacion - 1].nombre),
      i.texto.trim() ? conTrabas(i.texto, i.trabas) : h('p.tenue', 'Sin explicación.'),
      i.trabas.some((t) => t.nota) && h('a.texto', { href: `#/nueva/${id}` }, 'Hacer una pregunta de lo que me trabó'))));

  // Si toca repasarla, ver la respuesta antes arruinaría el repaso.
  const tapada = estaVencida(estado, hoy) && intentos.length > 0;

  return h('div.pila.amplia',
    antes.length > 0 && h('details', h('summary', `De dónde salió (${antes.length})`),
      h('ul.lista', [...antes].reverse().map((a) => enlace(ix, a)))),
    h('div.pila.junta',
      h('h1.tuya', p.texto),
      h('p.nota', `${nombreTema(ctx, p.temaId)}. ${describirEstado(estado, hoy)}.`)),
    h('a.boton.principal', { href: `#/retomar/${id}` }, intentos.length ? 'Explicarla otra vez' : 'Responder de memoria'),
    tapada
      ? h('details', h('summary', 'Hoy toca repasarla. Ver mis explicaciones de todos modos'), explicaciones)
      : explicaciones,
    p.fuente && h('div.pila.junta', h('h2', 'Fuente'),
      p.fuente.split('\n').map((l) => (esEnlace(l.trim())
        ? h('p', h('a', { href: l.trim(), target: '_blank', rel: 'noopener noreferrer' }, l.trim()))
        : h('p.tuya', l)))),
    h('div.pila.junta', h('h2', 'Lo que salió de ella'),
      ix.hijos(id).length > 0
        ? h('ul.lista', ix.hijos(id).map((c) => enlace(ix, c)))
        : h('p.tenue', 'Todavía nada.'),
      h('a.boton.secundario', { href: `#/nueva/${id}` }, 'Preguntar algo a partir de esta')),
    h('div.fila.entre',
      h('a.texto', { href: `#/editar/${id}` }, 'Editar'),
      h('button.texto', { type: 'button', onclick: () => borrar(p) }, 'Borrar')));
}

const enlace = (ix, id) => h('li', h('a', { href: `#/pregunta/${id}` },
  punto(ix.estados.get(id)), h('span.tuya', ix.vivas.get(id).texto)));

async function borrar(p) {
  // Borrado suave: queda marcada, así que deshacer la devuelve completa.
  const ahora = Date.now();
  await guardar({ preguntas: [{ ...p, borrada: ahora, modificada: ahora }] });
  await irSinHistorial('arbol');
  avisar('Pregunta borrada. Las que salieron de ella siguen en el árbol.', 'Deshacer', async () => {
    await guardar({ preguntas: [{ ...p, modificada: Date.now() }] });
    ir(`pregunta/${p.id}`);
  });
}
