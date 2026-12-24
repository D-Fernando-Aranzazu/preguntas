// Dibuja los árboles completos, vivos: ramas que engordan con lo que sostienen y
// hojas que aparecen a medida que dominas cada pregunta. Todo en grises.

import { h } from './dom.js';
import { plantar } from './ramas.js';
import { camino } from './cola.js';
import { siguienteEstado, dominio } from './repaso.js';
import { dia } from './fechas.js';

const entre = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (t) => t * t * (3 - 2 * t);
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Número fijo entre 0 y 1 para cada pregunta: el árbol siempre sale igual. */
function azarDe(id) {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  n ^= n >>> 15;
  return (Math.imul(n, 2246822519) >>> 0) / 4294967296;
}

/**
 * @param {object} ix datos indexados
 * @param {{siguiente?: string, alElegir?: (id: string) => void, clase?: string}} opciones
 */
export function paisaje(ix, { siguiente = null, alElegir = null, clase = '' } = {}) {
  const { nodos, ancho, alto } = plantar(ix);
  const lienzo = h(`canvas.paisaje${clase}`, { role: 'img', 'aria-label': `Dibujo de tu árbol con ${nodos.length} preguntas` });
  const g = lienzo.getContext('2d');

  // La historia del árbol: cada momento en que nació una pregunta o se explicó otra.
  const momentos = [...new Set(nodos.flatMap((n) => [ix.vivas.get(n.id).creada, ...ix.intentos(n.id).map((i) => i.fecha)]))].sort((a, b) => a - b);
  const indice = new Map(momentos.map((m, i) => [m, i]));
  const fin = momentos.length - 1;
  let raiz = 0;
  for (const n of nodos) {
    if (n.padre === null) raiz = azarDe(n.id);
    n.fase = raiz * 6.28;
    n.azar = azarDe(n.id);
    n.nace = indice.get(ix.vivas.get(n.id).creada);
    let estado = null;
    n.cambios = ix.intentos(n.id).map((i) => {
      estado = siguienteEstado(estado, i.calificacion, dia(i.fecha));
      return [indice.get(i.fecha), dominio(estado)];
    });
  }

  // Un árbol sin ramas se mece más; uno ancho ya tiene forma propia.
  const vaiven = ancho < 4 ? 0.75 : 0.35;
  let ahora = fin;
  let elegida = null;
  let cuadro = 0;
  let medidas = null;

  function medir() {
    const W = lienzo.clientWidth;
    const H = lienzo.clientHeight;
    if (!W || !H) return false;
    const escala = Math.min(devicePixelRatio || 1, 2);
    lienzo.width = Math.round(W * escala);
    lienzo.height = Math.round(H * escala);
    g.setTransform(escala, 0, 0, escala, 0, 0);
    const sx = Math.min(46, (W - 44) / (ancho + 2 * vaiven || 1));
    const sy = Math.min(56, (H - 44) / (alto + 0.8));
    const x0 = W / 2 - (ancho * sx) / 2;
    const suelo = H - 12;
    for (const n of nodos) {
      n.px = x0 + (n.x + Math.sin(n.y * 0.62 + n.fase) * vaiven + (n.azar - 0.5) * 0.22) * sx;
      n.py = suelo - (n.y + 0.8 + (n.azar - 0.5) * 0.2) * sy;
      n.pie = x0 + (n.x + Math.sin(-0.5 + n.fase) * vaiven) * sx;
    }
    const css = getComputedStyle(lienzo);
    const color = (v) => css.getPropertyValue(`--${v}`).trim();
    medidas = {
      W, H, suelo, base: Math.min(sx, sy * 1.2),
      rama: color('rama'), fondo: color('fondo'), borde: color('borde'), acento: color('acento'), linea: color('linea'),
      tonos: [color('fondo'), color('d1'), color('d2'), color('d3'), color('d4'), color('d5')],
    };
    return true;
  }

  /** Traza la curva de una rama hasta la fracción p (0 a 1) y devuelve su punta. */
  function curva(n, p) {
    const m = n.padre === null ? { px: n.pie, py: medidas.suelo } : nodos[n.padre];
    const dy = n.py - m.py;
    const dx = n.px - m.px;
    const c = n.tronco || n.padre === null
      ? [m.px + dx * 0.15, m.py + dy * 0.4, n.px - dx * 0.15, m.py + dy * 0.65]
      : [m.px + dx * 0.55, m.py + dy * 0.12, n.px, m.py + dy * 0.42];
    const mez = (a, b) => a + (b - a) * p;
    const [ax, ay] = [mez(m.px, c[0]), mez(m.py, c[1])];
    const [bx, by] = [mez(c[0], c[2]), mez(c[1], c[3])];
    const [ex, ey] = [mez(c[2], n.px), mez(c[3], n.py)];
    const [abx, aby] = [mez(ax, bx), mez(ay, by)];
    const [bex, bey] = [mez(bx, ex), mez(by, ey)];
    const [fx, fy] = [mez(abx, bex), mez(aby, bey)];
    g.beginPath();
    g.moveTo(m.px, m.py);
    g.bezierCurveTo(ax, ay, abx, aby, fx, fy);
    g.stroke();
    return [fx, fy];
  }

  function hoja(x, y, angulo, largo) {
    const [c, s] = [Math.cos(angulo) * largo, Math.sin(angulo) * largo];
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + c * 0.5 - s * 0.38, y + s * 0.5 + c * 0.38, x + c, y + s);
    g.quadraticCurveTo(x + c * 0.5 + s * 0.38, y + s * 0.5 - c * 0.38, x, y);
    g.fill();
  }

  function pintar() {
    if (!medidas && !medir()) return;
    const { W, H, suelo, base, tonos } = medidas;
    g.clearRect(0, 0, W, H);
    g.lineCap = 'round';
    g.strokeStyle = medidas.linea;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, suelo + 0.5);
    g.lineTo(W, suelo + 0.5);
    g.stroke();

    const crece = nodos.map((n) => suave(entre(ahora - n.nace + 1, 0, 1)));
    const peso = [...crece];
    for (let i = nodos.length - 1; i >= 0; i--) if (nodos[i].padre !== null) peso[nodos[i].padre] += peso[i];
    const ruta = elegida === null ? new Set() : new Set(camino(ix, elegida));

    const grueso = (i) => entre(Math.sqrt(peso[i]) * entre(base * 0.075, 0.55, 2), 0.8, 15);
    const puntas = nodos.map((n, i) => {
      if (!crece[i]) return null;
      const marcada = ruta.has(n.id);
      g.strokeStyle = marcada ? medidas.acento : medidas.rama;
      g.lineWidth = grueso(i);
      return curva(n, crece[i]);
    });

    const largo = entre(base * 0.42, 5, 17);
    const radio = entre(base * 0.12, 1.4, 5);
    nodos.forEach((n, i) => {
      if (!puntas[i]) return;
      const [x, y] = puntas[i];
      let d = 0;
      for (const [k, nuevo] of n.cambios) d += (nuevo - d) * suave(entre(ahora - k + 1, 0, 1));
      const tono = tonos[Math.round(d)];
      // Una hoja por cada nivel ganado, abiertas en abanico hacia la luz.
      g.fillStyle = tono;
      for (let k = 0; k < Math.ceil(d); k++) {
        const lado = k % 2 ? 1 : -1;
        const angulo = -Math.PI / 2 + lado * (0.45 + k * 0.5) + (n.azar - 0.5) * 0.7;
        hoja(x, y, angulo, largo * entre(d - k, 0, 1) * (1 - k * 0.06));
      }
      g.beginPath();
      if (d < 0.5) { // todavía es una yema
        g.arc(x, y, radio * 1.15 * crece[i], 0, 7);
        g.fillStyle = medidas.fondo;
        g.fill();
        g.lineWidth = entre(radio * 0.5, 1, 2);
        g.strokeStyle = medidas.borde;
        g.stroke();
      } else {
        g.arc(x, y, radio * 0.7, 0, 7);
        g.fill();
      }
      if (n.id === elegida || (n.id === siguiente && ahora > fin - 0.05)) {
        g.beginPath();
        g.arc(x, y, Math.max(6, radio * 2.1), 0, 7);
        g.strokeStyle = medidas.acento;
        g.lineWidth = n.id === elegida ? 3 : 2;
        g.stroke();
      }
    });
  }

  function parar() { cancelAnimationFrame(cuadro); cuadro = 0; }

  function ver(u) { parar(); ahora = u; pintar(); }

  /** Recorre la historia desde un momento hasta hoy. */
  function animar(desde, ms, { alAvanzar, alTerminar } = {}) {
    parar();
    if (quieto()) { ver(fin); alAvanzar?.(fin); alTerminar?.(); return; }
    const inicio = performance.now();
    ahora = desde;
    pintar();
    const paso = (t) => {
      if (!lienzo.isConnected) return;
      const parte = entre((t - inicio) / ms, 0, 1);
      ahora = desde + (fin - desde) * parte;
      pintar();
      alAvanzar?.(ahora);
      if (parte < 1) cuadro = requestAnimationFrame(paso);
      else { cuadro = 0; alTerminar?.(); }
    };
    cuadro = requestAnimationFrame(paso);
  }

  if (alElegir) {
    // Un toque elige la pregunta más cercana; arrastrar de lado las va recorriendo.
    const buscar = (e) => {
      const r = lienzo.getBoundingClientRect();
      const [x, y] = [e.clientX - r.left, e.clientY - r.top];
      let mejor = null;
      let menor = 48 ** 2;
      for (const n of nodos) {
        if (n.nace > ahora) continue;
        const lejos = (n.px - x) ** 2 + (n.py - y) ** 2;
        if (lejos < menor) { menor = lejos; mejor = n.id; }
      }
      if (mejor && mejor !== elegida) { elegida = mejor; if (!cuadro) pintar(); alElegir(mejor); }
    };
    lienzo.addEventListener('click', buscar);
    lienzo.addEventListener('pointermove', (e) => { if (e.pressure > 0 || e.buttons) buscar(e); });
    lienzo.classList.add('tocable');
  }

  new ResizeObserver(() => {
    if (!lienzo.isConnected) return;
    medidas = null;
    if (medir()) pintar();
  }).observe(lienzo);

  // Un árbol muy alto necesita más espacio para que se distingan sus pisos.
  lienzo.style.setProperty('--pisos', alto + 1.8);
  return { el: lienzo, momentos, fin, ver, animar, parar, enMarcha: () => cuadro !== 0, elegir: (id) => { elegida = id; pintar(); } };
}
