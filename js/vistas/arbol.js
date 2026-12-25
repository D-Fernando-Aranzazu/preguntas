// El árbol como mapa de trabajo: se toca, se acerca, se filtra y desde ahí mismo se
// explica o se pregunta. La lista completa queda plegada, para quien prefiera leer.

import { h } from '../dom.js';
import { pendiente, vencidas, abiertas } from '../cola.js';
import { paisaje } from '../paisaje.js';
import { DOMINIOS, estaVencida } from '../repaso.js';
import { fechaLarga, dia } from '../fechas.js';
import { profundidad } from '../porques.js';
import { buscar, describirEstado, nombreTema, plural, punto } from './comunes.js';

const MAX_LISTA = 60;

export function arbol(ctx) {
  const { ix, hoy } = ctx;
  if (!ix.vivas.size) {
    return h('div.pila', h('h1', 'Tu árbol'), h('p', 'Aquí crecerá cada pregunta y las que salgan de ella.'),
      h('a.boton.principal', { href: '#/nueva' }, 'Plantar la primera'));
  }
  const siguiente = pendiente(ix);

  // --- El dibujo y sus controles ---
  const ficha = h('div.ficha-pregunta', { role: 'status' });
  const todo = h('button.lupa', { type: 'button', hidden: true, onclick: () => dibujo.verTodo() }, 'Ver todo');
  const dibujo = paisaje(ix, {
    siguiente,
    alElegir: (id) => { tocada = id; ponerTarjeta(id); },
    alMover: (cerca) => { todo.hidden = !cerca; },
  });
  let tocada = null; // la última que se escogió a mano
  let enTarjeta = null;
  const ponerTarjeta = (id) => {
    enTarjeta = id ?? siguiente;
    ficha.replaceChildren(...detalle(ctx, id, siguiente, dibujo));
  };
  ponerTarjeta(null);
  const marco = h('div.marco', dibujo.el, h('div.lupas', todo,
    h('button.lupa', { type: 'button', 'aria-label': 'Alejar', onclick: () => dibujo.acercar(0.6) }, '−'),
    h('button.lupa', { type: 'button', 'aria-label': 'Acercar', onclick: () => dibujo.acercar(1.7) }, '+')));

  // --- Filtros: iluminan el árbol y acortan la lista ---
  const deHoy = new Set(vencidas(ix, hoy));
  const sinResponder = new Set(abiertas(ix));
  const temas = ix.temas.map((t) => [t.nombre, (p) => p.temaId === t.id])
    .filter(([, cumple]) => [...ix.vivas.values()].some(cumple));
  const opciones = [
    [`Todas: ${ix.vivas.size}`, null],
    deHoy.size && [`Tocan hoy: ${deHoy.size}`, (p) => deHoy.has(p.id)],
    sinResponder.size && [`Sin responder: ${sinResponder.size}`, (p) => sinResponder.has(p.id)],
    ...temas,
  ].filter(Boolean);
  let filtro = null;

  const campo = h('input', { type: 'search', hidden: true, placeholder: 'Buscar en todo lo que has escrito', 'aria-label': 'Buscar en preguntas y explicaciones' });
  // La búsqueda vive en un botón: casi siempre se viene a mirar el árbol, no a escribir.
  const lupa = h('button.ficha', {
    type: 'button', 'aria-expanded': 'false',
    onclick: () => {
      campo.hidden = !campo.hidden;
      lupa.setAttribute('aria-expanded', String(!campo.hidden));
      if (campo.hidden) { if (campo.value) { campo.value = ''; aplicar(); } } else campo.focus();
    },
  }, 'Buscar');
  const lista = h('ul.lista');
  const cuenta = h('summary');
  const plegable = h('details', cuenta, lista);

  /** La tarjeta muestra siempre algo de lo iluminado; al quitar el filtro vuelve la que se tocó. */
  const seguirFiltro = (activo, halladas) => {
    const buscado = campo.value.trim();
    if (!activo) {
      dibujo.marcar(tocada);
      ponerTarjeta(tocada);
    } else if (!halladas.length) {
      enTarjeta = null;
      dibujo.marcar(null);
      ficha.replaceChildren(h('p.nota', buscado ? `Nada coincide con «${buscado}».` : 'Nada coincide.'));
    } else if (!halladas.some((p) => p.id === enTarjeta)) {
      // Pesa más que la pregunta misma lo diga que haberlo escrito en una explicación.
      const porTitulo = new Set(buscar(ix, buscado).map((p) => p.id));
      const ids = halladas.map((p) => p.id);
      const mejores = ids.some((id) => porTitulo.has(id)) ? ids.filter((id) => porTitulo.has(id)) : ids;
      const id = [siguiente, ...deHoy].find((x) => mejores.includes(x)) ?? mejores[0];
      dibujo.marcar(id);
      ponerTarjeta(id);
    }
  };

  const aplicar = () => {
    const activo = Boolean(filtro || campo.value.trim());
    const halladas = buscar(ix, campo.value, { incluirExplicaciones: true }).filter((p) => !filtro || filtro(p));
    dibujo.resaltar(activo ? new Set(halladas.map((p) => p.id)) : null);
    if (activo && halladas.length) dibujo.encuadrar(halladas.map((p) => p.id)); else dibujo.verTodo();
    cuenta.textContent = activo
      ? (halladas.length ? `Leer ${halladas.length === 1 ? 'la que coincide' : `las ${halladas.length} que coinciden`}` : 'Ninguna coincide')
      : 'Leer como lista';
    if (activo && campo.value.trim() && halladas.length) plegable.open = true;
    pendienteDeLista = halladas;
    seguirFiltro(activo, halladas);
    if (plegable.open) llenar(MAX_LISTA);
  };
  let pendienteDeLista = [];
  const llenar = (tope) => lista.replaceChildren(
    ...pendienteDeLista.slice(0, tope).map((p) => h('li', h('a', { href: `#/pregunta/${p.id}` },
      punto(ix.estados.get(p.id)),
      h('span', h('span.tuya', p.texto), h('span.nota', describirEstado(ix.estados.get(p.id), hoy)))))),
    ...(pendienteDeLista.length > tope ? [h('li', h('button.texto', { type: 'button', onclick: () => llenar(Infinity) }, `Mostrar las ${pendienteDeLista.length}`))] : []));
  plegable.addEventListener('toggle', () => { if (plegable.open) llenar(MAX_LISTA); });
  let espera = 0;
  campo.oninput = () => { clearTimeout(espera); espera = setTimeout(aplicar, 180); };

  const vista = h('div.pila',
    h('div.fila.entre',
      h('h1', 'Tu árbol'), h('a.texto', { href: '#/libro' }, 'Leer mi libro')),
    h('div.fichas.corridas', { role: 'group', 'aria-label': 'Buscar y resaltar' }, lupa, opciones.map(([nombre, cumple], n) => h('label.ficha',
      h('input', { type: 'radio', name: 'filtro', checked: n === 0, onchange: () => { filtro = cumple; aplicar(); } }), nombre))),
    campo,
    marco, ficha,
    lineaDeTiempo(ctx, dibujo),
    plegable,
    h('details', h('summary', 'Qué significan las hojas'), h('div.pila.junta',
      h('p', 'Toca una rama para ver su pregunta; con dos dedos la acercas.'),
      h('p', 'Una yema cerrada es una pregunta sin responder. Con cada nivel que gana le sale otro par de hojas, y más claras. Para pasar de «Tomando forma» hay que recordarla otro día. Dominada, da fruto.'),
      h('p', 'Las raíces crecen hacia abajo con cada «¿Y por qué?» que respondes.'),
      h('ul.leyenda', DOMINIOS.map((nombre, n) => h('li', punto(n ? { nivel: n - 1, comprobada: true } : null), nombre))))));
  vista.alMostrar = aplicar;
  return vista;
}

/** Lo que se puede hacer con la pregunta tocada, sin salir del árbol. */
function detalle(ctx, id, siguiente, dibujo) {
  const { ix, hoy } = ctx;
  // Sin nada tocado ofrece lo que sigue: abrir el árbol ya deja algo por hacer.
  id ??= siguiente;
  if (!id) return [h('p.nota', 'Toca una rama para ver su pregunta.')];
  const p = ix.vivas.get(id);
  const estado = ix.estados.get(id);
  const padre = ix.padreDe.get(id);
  const hijas = ix.hijos(id);
  const hondo = Math.max(0, ...ix.intentos(id).map((i) => profundidad(i.texto)));
  return [
    h('p.nota', id === siguiente ? 'La siguiente. ' : '', `${nombreTema(ctx, p.temaId)}. ${describirEstado(estado, hoy)}.${hondo > 0 ? ` Llegaste a ${plural(hondo, 'porqué', 'porqués')}.` : ''}`),
    h('a.tuya', { href: `#/pregunta/${id}` }, p.texto),
    h('div.fila',
      h(`a.boton.${estaVencida(estado, hoy) || !estado ? 'principal' : 'secundario'}`, { href: `#/retomar/${id}` }, estado ? 'Explicarla' : 'Responder'),
      h('a.boton.secundario', { href: `#/nueva/${id}` }, 'Nueva desde aquí')),
    (padre || hijas.length > 0) && h('div.fila.caminos',
      padre && h('button.texto', { type: 'button', onclick: () => dibujo.elegir(padre) }, 'Ir a su origen'),
      hijas.length === 1 && h('button.texto', { type: 'button', onclick: () => dibujo.elegir(hijas[0]) }, 'Ir a la que salió'),
      hijas.length > 1 && hijas.slice(0, 4).map((c, n) => h('button.texto', { type: 'button', onclick: () => dibujo.elegir(c), 'aria-label': ix.vivas.get(c).texto }, `Rama ${n + 1}`))),
  ].filter(Boolean);
}

/** Deslizador del primer día a hoy, con un botón que recorre la historia solo. */
function lineaDeTiempo(ctx, dibujo) {
  const { fin, momentos } = dibujo;
  if (fin < 2) return null;
  const nacidas = [...ctx.ix.vivas.values()].map((p) => p.creada).sort((a, b) => a - b);
  const rotulo = h('p.nota', 'Así está hoy');
  const rango = h('input', { type: 'range', min: 0, max: fin, step: 'any', value: fin, 'aria-label': 'Momento del árbol' });
  const contar = (u) => {
    const n = Math.max(0, Math.round(u));
    const cuantas = nacidas.filter((c) => c <= momentos[n]).length;
    const texto = n >= fin ? 'Así está hoy' : `${fechaLarga(dia(momentos[n]))}: ${plural(cuantas, 'pregunta', 'preguntas')}`;
    if (rotulo.textContent !== texto) { rotulo.textContent = texto; rango.setAttribute('aria-valuetext', texto); }
  };
  const boton = h('button.secundario', {
    type: 'button',
    onclick: () => {
      if (dibujo.enMarcha()) { dibujo.parar(); boton.textContent = 'Ver crecer'; return; }
      boton.textContent = 'Pausar';
      dibujo.verTodo();
      dibujo.animar(-1, Math.min(16000, 2500 + fin * 160), {
        alAvanzar: (u) => { rango.value = Math.max(0, u); contar(u); },
        alTerminar: () => { rango.value = fin; contar(fin); boton.textContent = 'Ver crecer'; },
      });
    },
  }, 'Ver crecer');
  rango.oninput = () => { boton.textContent = 'Ver crecer'; dibujo.ver(Number(rango.value)); contar(Number(rango.value)); };
  return h('div.crecer', rotulo, boton, rango);
}
