// Ayudas mínimas para construir la pantalla sin framework.

/**
 * Crea un elemento: h('button.principal', { onclick }, 'Guardar').
 * El texto entra siempre como texto, nunca como HTML: lo que se escriba o se
 * importe no puede ejecutar nada.
 */
export function h(selector, atributos, ...hijos) {
  const [etiqueta, ...clases] = selector.split('.');
  const el = document.createElement(etiqueta || 'div');
  if (clases.length) el.className = clases.join(' ');
  if (atributos && (atributos instanceof Node || typeof atributos !== 'object' || Array.isArray(atributos))) {
    hijos.unshift(atributos);
    atributos = null;
  }
  for (const [k, v] of Object.entries(atributos ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') || k === 'value' || k === 'checked' || k === 'hidden') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

export function svg(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  el.append(...hijos);
  return el;
}

/** Campo de texto que crece con lo escrito. */
export function areaDeTexto(atributos) {
  const area = h('textarea', { rows: 2, autocapitalize: 'sentences', spellcheck: 'true', ...atributos });
  const ajustar = () => {
    // Se mide sin crecimiento flexible; si no, el campo nunca volvería a encogerse.
    area.style.flex = 'none';
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
    area.style.flex = '';
  };
  area.addEventListener('input', ajustar);
  area.ajustar = ajustar;
  new ResizeObserver((entradas, obs) => {
    if (!area.isConnected) { if (area.dataset.vista) obs.disconnect(); return; }
    // Solo interesa el cambio de ancho (girar el celular); el alto lo cambia esta función.
    const ancho = String(Math.round(area.clientWidth));
    if (area.dataset.vista !== ancho) { area.dataset.vista = ancho; ajustar(); }
  }).observe(area);
  return area;
}

/** Aviso breve al pie. Con acción ofrece un botón ("Deshacer") y dura más. */
export function avisar(mensaje, accion, alTocar, { fijo = false } = {}) {
  const zona = document.getElementById('avisos');
  const aviso = h('div.aviso', h('span', mensaje));
  const cerrar = () => aviso.remove();
  if (accion) aviso.append(h('button.texto', { type: 'button', onclick: () => { cerrar(); alTocar(); } }, accion));
  if (fijo) aviso.append(h('button.texto', { type: 'button', onclick: cerrar }, 'Luego'));
  else setTimeout(cerrar, accion ? 9000 : 5000);
  zona.replaceChildren(aviso);
}

/** Abre un diálogo y se cumple con lo que se pase a cerrar(valor); undefined si se cancela. */
export function dialogo(construir) {
  return new Promise((cumplir) => {
    let valor;
    const d = h('dialog');
    const cerrar = (v) => { valor = v; d.close(); };
    d.append(construir(cerrar));
    d.addEventListener('close', () => { d.remove(); cumplir(valor); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
    d.showModal();
  });
}

export function confirmar(titulo, detalle, opciones) {
  return dialogo((cerrar) => h('div.pila',
    h('h2', titulo),
    detalle && h('p', detalle),
    opciones.map(([texto, valor, clase = 'secundario']) => h(`button.${clase}`, { type: 'button', onclick: () => cerrar(valor) }, texto)),
    h('button.texto', { type: 'button', onclick: () => cerrar() }, 'Cancelar')));
}

// Autoguardado: espera una pausa al escribir, pero nunca pierde lo último,
// porque se fuerza al ocultar la app o al cambiar de pantalla.
const enEspera = new Map();

export function guardarPronto(clave, fn, ms = 350) {
  clearTimeout(enEspera.get(clave)?.reloj);
  enEspera.set(clave, { fn, reloj: setTimeout(() => ejecutar(clave), ms) });
}

/** Algo en curso (una grabación) que también debe terminar de guardarse en esos momentos. */
export function guardarAlSalir(clave, fn) {
  enEspera.set(clave, { fn });
  return () => enEspera.delete(clave);
}

function ejecutar(clave) {
  const tarea = enEspera.get(clave);
  if (!tarea) return undefined;
  clearTimeout(tarea.reloj);
  enEspera.delete(clave);
  return tarea.fn();
}

export function guardarYa() {
  return Promise.all([...enEspera.keys()].map(ejecutar));
}

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
