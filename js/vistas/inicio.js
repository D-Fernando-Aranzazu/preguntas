// Pantalla de inicio: retomar, diez minutos y cuántos repasos hay. Nada más.

import { avisar, h, svg } from '../dom.js';
import { pendiente, elegirParaDiez, vencidas, camino, indexar, pistaDe } from '../cola.js';
import { diasEntre, dia } from '../fechas.js';
import { dominio } from '../repaso.js';
import { DIAS_ENTRE_RESPALDOS } from '../respaldo.js';
import { empezar, hayAvance } from '../sesion.js';
import { paisaje } from '../paisaje.js';
import { irSinHistorial, ir } from '../app.js';
import { formulario } from './formulario.js';
import { abrirFila, guardarCopia } from './ajustes.js';
import { dondeQuedaste } from './sesion.js';
import { copiar, estadoDeCarpeta } from '../carpeta.js';
import { PORQUE } from '../porques.js';
import { plural } from './comunes.js';

const DIAS_DE_AUSENCIA = 3;

/** Lo que está a medias va primero; abrir una pregunta y salir sin escribir no cuenta. */
const enCurso = (ctx) => (hayAvance(ctx.sesion) ? ctx.sesion.preguntaId : null);
const paraRetomar = (ctx) => enCurso(ctx) ?? pendiente(ctx.ix);
const paraDiez = (ctx) => enCurso(ctx) ?? elegirParaDiez(ctx.ix, ctx.hoy);

export async function inicio(ctx) {
  const { ix, hoy } = ctx;
  if (!ix.vivas.size) return bienvenida(ctx);

  const id = paraRetomar(ctx);
  const ultima = ix.sesiones.at(-1);
  const repasos = vencidas(ix, hoy).length;
  const pista = id && pistaDe(ix, id);

  return h('div.inicio',
    h('h1.solo-lector', 'Inicio'),
    h('div.cuerpo',
      id && tronco(ix, id),
      saludo(ultima, hoy),
      id
        ? h('div.pila',
          h('button.retomar', { type: 'button', onclick: () => ir('retomar') },
            h('span.rotulo', 'Retomar'),
            h('span.tuya', ix.vivas.get(id).texto)),
          enCurso(ctx)
            ? h('p.tenue', 'Dejaste la respuesta a medias. Está guardada.')
            : pista && dondeQuedaste(pista))
        : h('div.pila', h('h2', 'No dejaste nada abierto'),
          h('a.boton.secundario', { href: '#/nueva' }, 'Escribir una pregunta')),
      h('button.principal.diez', { type: 'button', onclick: () => ir('diez') }, 'Tengo 10 minutos',
        h('span', queSirve(ctx, id))),
      repasos
        ? h('a.texto', { href: '#/repasos' }, repasos > 5
          ? `${repasos} repasos hoy. Con uno basta.`
          : plural(repasos, 'repaso hoy', 'repasos hoy'))
        : h('p.tenue', 'Sin repasos hoy')),
    await avisoDeCarpeta(ctx) ?? recordatorioDeCopia(ctx));
}

/** Qué sale al tocar «Tengo 10 minutos», para que no sea el mismo botón dos veces. */
function queSirve(ctx, arriba) {
  const id = paraDiez(ctx);
  if (!id) return 'para escribir una pregunta';
  return id === arriba ? 'para la de arriba' : 'para repasar una que ya explicaste';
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
  const muestra = paisaje(arbolDeEjemplo(), { clase: '.bajo' });
  const vista = h('div.pila.amplia',
    h('figure', muestra.el, h('figcaption.nota', 'Un árbol de ejemplo. El tuyo echa ramas con cada pregunta, hojas con lo que dominas y raíces con cada porqué.')),
    h('div.pila.junta',
      h('h1', '¿Qué te has preguntado últimamente?'),
      h('p.tenue', 'Todo empieza con una pregunta tuya. Una sola basta para hoy.')),
    formulario(ctx, { primera: true }),
    h('p.nota', '«Preguntar» viene del latín percontari: interrogar, averiguar. Quizá, no es seguro, de contus, la pértiga con que se sondeaba la profundidad del agua.'));
  vista.alMostrar = () => muestra.animar(-1, 6000);
  return vista;
}

/** Datos inventados solo para el dibujo de bienvenida; no se guardan. */
function arbolDeEjemplo() {
  const padres = [null, 0, 1, 1, 2, 4, 2, 5, 7, 5, 3, 8, 11, 8, 10, 12, 9, 12, 15, 13, 6, 18, 17];
  const DIA = 86400000;
  const preguntas = padres.map((p, i) => ({ id: `ejemplo${i}`, texto: '', padreId: p === null ? null : `ejemplo${p}`, creada: (i + 1) * 3 * DIA }));
  const intentos = preguntas.slice(0, -2).flatMap((p, i) => Array.from({ length: Math.max(1, 5 - Math.floor(i / 4)) }, (_, k) => ({
    id: `${i}-${k}`, preguntaId: p.id, fecha: p.creada + (k * (k + 9) + 1) * DIA, calificacion: (i + k) % 4 === 3 ? 2 : 4,
    texto: `a${i % 4 === 0 ? `\n${PORQUE}\nb`.repeat(k + 1) : ''}`, // algunas con porqués, para que se vean raíces
  })));
  return indexar({ preguntas, intentos });
}

/** Una línea, solo si la carpeta quedó atrasada y hace falta un toque para seguir. */
async function avisoDeCarpeta(ctx) {
  const { estado } = await estadoDeCarpeta(ctx);
  if (estado === 'ajena' || estado === 'error') {
    return h('div.fila.entre', h('span.nota', 'La copia en tu carpeta necesita que la revises.'), h('a.texto', { href: '#/ajustes', onclick: () => abrirFila('Copia en una carpeta') }, 'Revisar'));
  }
  return estado === 'permiso' ? h('div.fila.entre',
    h('span.nota', 'La copia en tu carpeta está atrasada.'),
    h('button.texto', { type: 'button', onclick: async () => {
      const r = await copiar({ pedir: true });
      await irSinHistorial('inicio');
      if (r.estado === 'al-dia') avisar('Copia al día.');
    } }, 'Copiar ahora')) : null;
}

function recordatorioDeCopia(ctx) {
  const desde = ctx.ajuste('ultimoRespaldo') ?? Math.min(...ctx.datos.preguntas.map((p) => p.creada));
  const dias = diasEntre(dia(desde), ctx.hoy);
  if (dias < DIAS_ENTRE_RESPALDOS) return null;
  return h('div.fila.entre',
    h('span.nota', `Llevas ${dias} días sin copia.`),
    h('button.texto', { type: 'button', onclick: () => guardarCopia() }, 'Guardar copia'));
}

export async function diez(ctx) {
  const id = paraDiez(ctx);
  if (!id) return irSinHistorial('nueva');
  await empezar(ctx, id, { diez: true });
  return irSinHistorial('sesion');
}

export async function retomar(ctx, elegida) {
  const id = elegida ?? paraRetomar(ctx);
  if (!ctx.ix.vivas.has(id)) return irSinHistorial('inicio');
  await empezar(ctx, id);
  return irSinHistorial('sesion');
}
