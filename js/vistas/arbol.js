// El árbol: primero el dibujo completo, que se toca y se ve crecer; debajo, las
// mismas preguntas en texto para leerlas, buscarlas y abrirlas.

import { h, svg } from '../dom.js';
import { formarArboles } from '../ramas.js';
import { pendiente } from '../cola.js';
import { paisaje } from '../paisaje.js';
import { DOMINIOS, dominio, estaVencida } from '../repaso.js';
import { fechaLarga, dia } from '../fechas.js';
import { buscar, describirEstado, plural, punto } from './comunes.js';

const ANCHO_COLUMNA = 26;
const MAX_ANCHO = 88; // con muchas ramas las columnas se juntan para dejar sitio al texto

export function arbol(ctx) {
  const { ix, hoy } = ctx;
  if (!ix.vivas.size) {
    return h('div.pila', h('h1', 'Tu árbol'), h('p', 'Aquí crecerá cada pregunta y las que salgan de ella.'),
      h('a.boton.principal', { href: '#/nueva' }, 'Plantar la primera'));
  }
  const siguiente = pendiente(ix);
  const firmes = [...ix.estados.values()].filter((e) => dominio(e) >= 3).length;

  // --- El dibujo ---
  const AYUDA = 'Toca una hoja para ver su pregunta, o arrastra de lado para recorrerlas.';
  const pie = h('div.pie', h('p.nota', AYUDA));
  const dibujo = paisaje(ix, {
    siguiente,
    alElegir: (id) => pie.replaceChildren(h('a', { href: `#/pregunta/${id}` },
      h('span.tuya', ix.vivas.get(id).texto), h('span.nota', `${describirEstado(ix.estados.get(id), hoy)}. Abrir`))),
  });

  // --- Lista con ramas, búsqueda y tema ---
  const dibujos = formarArboles(ix).map((a) => ramificar(ctx, a, siguiente));
  const bosque = h('div.pila.amplia', dibujos.map((d) => d.el));
  const lista = h('ul.lista', { hidden: true });
  const campo = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar en preguntas y explicaciones' });
  const tema = h('select', { 'aria-label': 'Filtrar por tema' }, h('option', { value: '' }, 'Temas'),
    ix.temas.map((t) => h('option', { value: t.id }, t.nombre)));
  const filtrar = () => {
    const activo = Boolean(campo.value.trim() || tema.value);
    bosque.hidden = activo;
    lista.hidden = !activo;
    if (!activo) { dibujos.forEach((d) => d.pintar()); return; }
    const halladas = buscar(ix, campo.value, { incluirExplicaciones: true }).filter((p) => !tema.value || p.temaId === tema.value);
    lista.replaceChildren(...(halladas.length ? halladas.map((p) => h('li', h('a', { href: `#/pregunta/${p.id}` },
      punto(ix.estados.get(p.id)),
      h('span', h('span.tuya', p.texto), h('span.nota', describirEstado(ix.estados.get(p.id), hoy))))))
      : [h('li.nota', 'Ninguna pregunta coincide.')]));
  };
  campo.oninput = filtrar;
  tema.onchange = filtrar;

  return h('div.pila.amplia',
    h('div.pila.junta', h('h1', 'Tu árbol'),
      h('p.tenue', `${plural(ix.vivas.size, 'pregunta', 'preguntas')}, ${plural(firmes, 'firme', 'firmes')} o más.`)),
    h('div.pila.junta', dibujo.el, pie, lineaDeTiempo(ctx, dibujo)),
    h('a.boton.secundario', { href: '#/cuaderno' }, 'Leer mi cuaderno'),
    h('div.pila.junta', h('h2', 'Todas tus preguntas'), h('p.nota', 'La raíz de cada árbol está abajo; lo nuevo, arriba.')),
    h('div.buscador', campo, tema),
    bosque, lista,
    h('ul.leyenda', { 'aria-label': 'Significado de los tonos' }, DOMINIOS.map((nombre, n) => h('li', punto(n ? { nivel: n - 1 } : null), nombre))));
}

function ramificar(ctx, arbolito, siguiente) {
  const { ix, hoy } = ctx;
  const paso = Math.min(ANCHO_COLUMNA, MAX_ANCHO / arbolito.columnas);
  const margen = 14 + (arbolito.columnas - 1) * paso + 22;
  const capa = svg('svg', { 'aria-hidden': 'true' });

  // En el documento van de arriba hacia abajo: la fila más alta primero.
  const nodos = arbolito.filas.map((f) => {
    const estado = ix.estados.get(f.id);
    const padre = f.padre === null ? null : ix.vivas.get(arbolito.filas[f.padre].id).texto;
    const li = h('li', h('a', { href: `#/pregunta/${f.id}` },
      h('span.tuya', ix.vivas.get(f.id).texto),
      (f.id === siguiente || estaVencida(estado, hoy)) && h('span.nota', f.id === siguiente ? 'La siguiente' : 'Toca repasarla'),
      h('span', { class: 'solo-lector' }, `${describirEstado(estado, hoy)}. ${padre ? `Sale de: ${padre}` : 'Es una raíz.'}`)));
    li.style.paddingLeft = `${margen}px`;
    return { ...f, li, d: dominio(estado) };
  });
  const el = h('div.arbol', capa, h('ul', nodos.map((n) => n.li).reverse()));

  const pintar = () => {
    if (!el.isConnected || !el.clientHeight) return;
    const base = el.getBoundingClientRect().top;
    const x = (n) => 14 + n.columna * paso;
    const y = new Map(nodos.map((n) => [n, n.li.getBoundingClientRect().top - base + 27]));
    const ramas = nodos.filter((n) => n.padre !== null).map((n) => {
      const m = nodos[n.padre];
      const [x0, y0, x1, y1] = [x(m), y.get(m), x(n), y.get(n)];
      const curva = Math.min(26, (y0 - y1) * 0.6);
      return svg('path', {
        class: 'rama',
        'stroke-width': Math.min(9, 1.8 + Math.log2(n.tamano) * 1.3).toFixed(1),
        d: x0 === x1 ? `M${x0} ${y0} V${y1}` : `M${x0} ${y0} V${y1 + curva} Q${x0} ${y1 + 3} ${x1} ${y1}`,
      });
    });
    const puntos = nodos.flatMap((n) => [
      svg('circle', { class: `n${n.d}`, cx: x(n), cy: y.get(n), r: 5.5 + n.d * 0.6 }),
      ...(n.id === siguiente ? [svg('circle', { class: 'sigue', cx: x(n), cy: y.get(n), r: 10 })] : []),
    ]);
    capa.replaceChildren(...ramas, ...puntos);
  };
  new ResizeObserver(pintar).observe(el);
  return { el, pintar };
}

/** Deslizador del primer día a hoy, con un botón que recorre la historia solo. */
function lineaDeTiempo(ctx, dibujo) {
  const { fin, momentos } = dibujo;
  if (fin < 2) return null;
  const nacidas = [...ctx.ix.vivas.values()].map((p) => p.creada).sort((a, b) => a - b);
  const rotulo = h('p.nota', 'Así está hoy');
  const rango = h('input', { type: 'range', min: 0, max: fin, step: 'any', value: fin, 'aria-label': 'Momento del árbol' });
  const contar = (u) => {
    const n = Math.round(u);
    const cuantas = nacidas.filter((c) => c <= momentos[Math.max(0, n)]).length;
    const texto = n >= fin ? 'Así está hoy' : `${fechaLarga(dia(momentos[Math.max(0, n)]))}: ${plural(cuantas, 'pregunta', 'preguntas')}`;
    if (rotulo.textContent !== texto) { rotulo.textContent = texto; rango.setAttribute('aria-valuetext', texto); }
  };
  const boton = h('button.secundario', {
    type: 'button',
    onclick: () => {
      if (dibujo.enMarcha()) { dibujo.parar(); boton.textContent = 'Ver crecer'; return; }
      boton.textContent = 'Pausar';
      dibujo.animar(-1, Math.min(16000, 2500 + fin * 160), {
        alAvanzar: (u) => { rango.value = Math.max(0, u); contar(u); },
        alTerminar: () => { rango.value = fin; contar(fin); boton.textContent = 'Ver crecer'; },
      });
    },
  }, 'Ver crecer');
  rango.oninput = () => { boton.textContent = 'Ver crecer'; dibujo.ver(Number(rango.value)); contar(Number(rango.value)); };
  return h('div.crecer', rotulo, boton, rango);
}
