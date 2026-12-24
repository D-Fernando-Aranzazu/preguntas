// El árbol de preguntas: la raíz abajo, lo nuevo arriba, y una línea de tiempo
// para verlo crecer desde el primer día.

import { h, svg } from '../dom.js';
import { formarArboles } from '../ramas.js';
import { pendiente } from '../cola.js';
import { DOMINIOS, dominio, estadoDeRepaso, estaVencida } from '../repaso.js';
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
  const dibujos = formarArboles(ix).map((a) => dibujar(ctx, a, siguiente));
  const bosque = h('div.pila.amplia', dibujos.map((d) => d.el));
  const lista = h('ul.lista', { hidden: true });

  const total = ix.vivas.size;
  const firmes = [...ix.estados.values()].filter((e) => dominio(e) >= 3).length;

  // --- Buscar y filtrar por tema: muestra lista en lugar de árbol ---
  const campo = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar en preguntas y explicaciones' });
  const tema = h('select', { 'aria-label': 'Filtrar por tema' }, h('option', { value: '' }, 'Temas'),
    ix.temas.map((t) => h('option', { value: t.id }, t.nombre)));
  const filtrar = () => {
    const activo = Boolean(campo.value.trim() || tema.value);
    bosque.hidden = activo;
    linea.hidden = activo;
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

  const linea = lineaDeTiempo(ctx, dibujos);

  return h('div.pila.amplia',
    h('div.pila.junta', h('h1', 'Tu árbol'),
      h('p.tenue', `${plural(total, 'pregunta', 'preguntas')}, ${plural(firmes, 'firme', 'firmes')} o más. La raíz está abajo; lo nuevo crece arriba.`)),
    h('div.buscador', campo, tema),
    bosque, lista,
    h('ul.leyenda', { 'aria-label': 'Significado de los tonos' }, DOMINIOS.map((nombre, n) => h('li', punto(n ? { nivel: n - 1 } : null), nombre))),
    linea);
}

function dibujar(ctx, arbolito, siguiente) {
  const { ix, hoy } = ctx;
  const paso = Math.min(ANCHO_COLUMNA, MAX_ANCHO / arbolito.columnas);
  const margen = 14 + (arbolito.columnas - 1) * paso + 22;
  const capa = svg('svg', { 'aria-hidden': 'true' });
  const nodos = [];

  // En el documento van de arriba hacia abajo: la fila más alta primero.
  const items = arbolito.filas.map((f, n) => {
    const p = ix.vivas.get(f.id);
    const estado = ix.estados.get(f.id);
    const padre = f.padre === null ? null : ix.vivas.get(arbolito.filas[f.padre].id).texto;
    const li = h('li', h('a', { href: `#/pregunta/${f.id}` },
      h('span.tuya', p.texto),
      (f.id === siguiente || estaVencida(estado, hoy)) && h('span.nota', f.id === siguiente ? 'La siguiente' : 'Toca repasarla'),
      h('span', { class: 'solo-lector' }, `${describirEstado(estado, hoy)}. ${padre ? `Sale de: ${padre}` : 'Es una raíz.'}`)));
    li.style.paddingLeft = `${margen}px`;
    nodos[n] = { ...f, li, p, intentos: ix.intentos(f.id) };
    return li;
  });
  const el = h('div.arbol', capa, h('ul', [...items].reverse()));

  let hasta = Infinity;
  const pintar = () => {
    if (!el.isConnected || !el.clientHeight) return;
    const base = el.getBoundingClientRect().top;
    const x = (n) => 14 + n.columna * paso;
    const y = new Map(nodos.map((n) => [n, n.li.getBoundingClientRect().top - base + 27]));
    const vivos = nodos.filter((n) => n.p.creada <= hasta);
    // Con la línea de tiempo atrás, cada rama tiene el grosor que tenía ese día.
    const tamano = new Map(nodos.map((n) => [n, n.p.creada <= hasta ? 1 : 0]));
    for (let i = nodos.length - 1; i > 0; i--) {
      const padre = nodos[nodos[i].padre];
      if (padre) tamano.set(padre, tamano.get(padre) + tamano.get(nodos[i]));
    }
    const piezas = [];
    for (const n of vivos) {
      if (n.padre === null) continue;
      const m = nodos[n.padre];
      const [x0, y0, x1, y1] = [x(m), y.get(m), x(n), y.get(n)];
      const curva = Math.min(26, (y0 - y1) * 0.6);
      piezas.push(svg('path', {
        class: 'rama',
        'stroke-width': Math.min(9, 1.8 + Math.log2(tamano.get(n)) * 1.3).toFixed(1),
        d: x0 === x1 ? `M${x0} ${y0} V${y1}` : `M${x0} ${y0} V${y1 + curva} Q${x0} ${y1 + 3} ${x1} ${y1}`,
      }));
    }
    for (const n of vivos) {
      const d = dominio(hasta === Infinity ? ix.estados.get(n.id) : estadoDeRepaso(n.intentos, hasta));
      piezas.push(svg('circle', { class: `n${d}`, cx: x(n), cy: y.get(n), r: 5.5 + d * 0.6 }));
      if (n.id === siguiente && hasta === Infinity) piezas.push(svg('circle', { class: 'sigue', cx: x(n), cy: y.get(n), r: 10 }));
    }
    capa.replaceChildren(...piezas);
    for (const n of nodos) n.li.classList.toggle('aun-no', n.p.creada > hasta);
  };
  new ResizeObserver(pintar).observe(el);
  return { el, pintar, verHasta: (t) => { hasta = t; pintar(); } };
}

/** Deslizador del primer día a hoy, con un botón que lo recorre solo. */
function lineaDeTiempo(ctx, dibujos) {
  // Un paso por cada momento en que algo cambió: así no hay tramos vacíos.
  const momentos = [...new Set([
    ...[...ctx.ix.vivas.values()].map((p) => p.creada),
    ...[...ctx.ix.vivas.keys()].flatMap((id) => ctx.ix.intentos(id).map((i) => i.fecha)),
  ])].sort((a, b) => a - b);
  if (momentos.length < 3) return h('div', { hidden: true });

  const fin = momentos.length - 1;
  const rotulo = h('p.nota', 'Así está hoy');
  const rango = h('input', { type: 'range', min: 0, max: fin, value: fin, 'aria-label': 'Momento del árbol' });
  let cuadro = 0;
  const ver = () => {
    const n = Number(rango.value);
    const creadas = [...ctx.ix.vivas.values()].filter((p) => p.creada <= momentos[n]).length;
    const texto = n === fin ? 'Así está hoy' : `${fechaLarga(dia(momentos[n]))}: ${plural(creadas, 'pregunta', 'preguntas')}`;
    rotulo.textContent = texto;
    rango.setAttribute('aria-valuetext', texto);
    dibujos.forEach((d) => d.verHasta(n === fin ? Infinity : momentos[n]));
  };
  const parar = () => { cancelAnimationFrame(cuadro); cuadro = 0; boton.textContent = 'Ver crecer'; };
  const boton = h('button.secundario', {
    type: 'button',
    onclick: () => {
      if (cuadro) { parar(); return; }
      boton.textContent = 'Pausar';
      const dura = Math.min(12000, 1500 + fin * 220);
      const empieza = performance.now();
      const avanzar = (t) => {
        if (!boton.isConnected) return;
        const parte = Math.min(1, (t - empieza) / dura);
        const n = String(Math.round(parte * fin));
        if (rango.value !== n || parte === 0) { rango.value = n; ver(); }
        if (parte < 1) cuadro = requestAnimationFrame(avanzar); else parar();
      };
      rango.value = 0;
      ver();
      cuadro = requestAnimationFrame(avanzar);
    },
  }, 'Ver crecer');
  rango.oninput = () => { if (cuadro) parar(); ver(); };
  return h('div.crecer', rotulo, boton, rango);
}
