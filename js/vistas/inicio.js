// Pantalla de inicio: retomar, diez minutos y cuántos repasos hay. Nada más.

import { h, svg } from '../dom.js';
import { pendiente, elegirParaDiez, vencidas, camino } from '../cola.js';
import { diasEntre, dia } from '../fechas.js';
import { dominio } from '../repaso.js';
import { DIAS_ENTRE_RESPALDOS } from '../respaldo.js';
import { empezar } from '../sesion.js';
import { irSinHistorial, ir } from '../app.js';
import { formulario } from './formulario.js';
import { guardarCopia } from './ajustes.js';
import { plural } from './comunes.js';

const DIAS_DE_AUSENCIA = 3;

export function inicio(ctx) {
  const { ix, hoy, sesion } = ctx;
  if (!ix.vivas.size) return bienvenida(ctx);

  const id = sesion?.preguntaId ?? pendiente(ix);
  const ultima = ix.sesiones.at(-1);
  const repasos = vencidas(ix, hoy).length;

  return h('div.inicio',
    h('div.cuerpo',
      id && tronco(ix, id),
      saludo(ultima, hoy),
      id
        ? h('button.retomar', { type: 'button', onclick: () => ir('retomar') },
          h('span.rotulo', 'Retomar'),
          h('span.tuya', ix.vivas.get(id).texto),
          sesion?.texto.trim()
            ? h('span.quede', h('span', 'Dejaste la respuesta a medias. Está guardada.'))
            : ultima?.dondeQuede && ultima.siguienteId === id && h('span.quede', h('span', 'Quedaste en: '), ultima.dondeQuede))
        : h('div.pila', h('h1', 'No dejaste nada abierto'),
          h('a.boton.secundario', { href: '#/nueva' }, 'Escribir una pregunta')),
      h('button.principal.diez', { type: 'button', onclick: () => ir('diez') }, 'Tengo 10 minutos'),
      repasos
        ? h('a.texto', { href: '#/repasos' }, repasos > 5
          ? `${repasos} repasos hoy. Con uno basta.`
          : plural(repasos, 'repaso hoy', 'repasos hoy'))
        : h('p.tenue', 'Sin repasos hoy')),
    recordatorioDeCopia(ctx));
}

/** Tras varios días fuera: sin regaño, y con el camino de vuelta a la vista. */
function saludo(ultima, hoy) {
  if (!ultima) return null;
  const dias = diasEntre(dia(ultima.fin), hoy);
  return dias >= DIAS_DE_AUSENCIA && h('p.tenue', `Pasaron ${dias} días y no perdiste nada. Sigue por aquí:`);
}

/** La siguiente pregunta es la yema; debajo, las que la trajeron hasta aquí. */
function tronco(ix, id) {
  const ancestros = camino(ix, id).slice(0, -1).reverse().slice(0, 7);
  const ancho = 2 + ancestros.length;
  const dibujo = svg('svg', { 'aria-hidden': 'true' });
  const pintar = () => {
    const alto = dibujo.clientHeight;
    const boton = dibujo.parentElement?.querySelector('.retomar');
    if (!alto || !boton) return;
    const y0 = boton.offsetTop + 13;
    const x = 12;
    dibujo.replaceChildren(svg('path', {
      d: `M${x - 1} ${y0} L${x + 1} ${y0} L${x + ancho / 2} ${alto} L${x - ancho / 2} ${alto} Z`, class: 'tronco',
    }));
    const paso = Math.min(74, (alto - y0 - 20) / (ancestros.length + 1));
    ancestros.forEach((a, n) => dibujo.append(svg('circle', {
      class: `n${dominio(ix.estados.get(a))}`, cx: x, cy: y0 + paso * (n + 1), r: 6 + Math.min(n, 3) * 0.5,
    })));
    dibujo.append(
      svg('circle', { cx: x, cy: y0, r: 11, class: 'hueco' }),
      svg('circle', { class: 'sigue', cx: x, cy: y0, r: 8 }));
  };
  new ResizeObserver(pintar).observe(dibujo);
  return dibujo;
}

function bienvenida(ctx) {
  return h('div.pila.amplia',
    h('div.pila.junta',
      h('h1', '¿Qué te has preguntado últimamente?'),
      h('p.tenue', 'Todo empieza con una pregunta tuya. Una sola basta para hoy.')),
    formulario(ctx, { primera: true }),
    h('p.nota', '«Preguntar» viene del latín percontari: interrogar, averiguar. Quizá, no es seguro, de contus, la pértiga con que se sondeaba la profundidad del agua.'));
}

function recordatorioDeCopia(ctx) {
  const desde = ctx.ajuste('ultimoRespaldo') ?? Math.min(...ctx.datos.preguntas.map((p) => p.creada));
  const dias = diasEntre(dia(desde), ctx.hoy);
  if (dias < DIAS_ENTRE_RESPALDOS) return null;
  return h('div.fila.entre',
    h('span.nota', `Llevas ${dias} días sin guardar una copia.`),
    h('button.texto', { type: 'button', onclick: () => guardarCopia() }, 'Guardar copia'));
}

export async function diez(ctx) {
  const id = ctx.sesion?.preguntaId ?? elegirParaDiez(ctx.ix, ctx.hoy);
  if (!id) return irSinHistorial('nueva');
  await empezar(ctx, id, { diez: true });
  return irSinHistorial('sesion');
}

export async function retomar(ctx, elegida) {
  const id = elegida ?? ctx.sesion?.preguntaId ?? pendiente(ctx.ix);
  if (!ctx.ix.vivas.has(id)) return irSinHistorial('inicio');
  await empezar(ctx, id);
  return irSinHistorial('sesion');
}
