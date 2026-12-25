// Dibuja tus árboles y deja recorrerlos: acercar, mover, tocar y resaltar.
//
// La forma se inspira en el olivo: ramas que se afinan y hojas largas que salen por
// pares. Cada nivel ganado agrega un par; una pregunta dominada, además, da fruto.
// Bajo tierra están los porqués: cada «¿Y por qué?» respondido alarga una raíz.
// Todo en grises. El verde solo marca lo elegido y lo que buscas.

import { h } from './dom.js';
import { enTerrazas, plantar } from './ramas.js';
import { camino } from './cola.js';
import { siguienteEstado, dominio } from './repaso.js';
import { dia } from './fechas.js';
import { profundidad } from './porques.js';

const entre = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (t) => t * t * (3 - 2 * t);
const NIVEL_RAIZ = 0.5; // lo que baja una raíz con cada porqué, en unidades del árbol
const MAX_NIVELES = 6;
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {object} ix datos indexados
 * @param {{siguiente?: string, alElegir?: (id: string|null) => void, alMover?: (cerca: boolean) => void, clase?: string}} opciones
 *   Con `alElegir` el dibujo responde al tacto y al teclado; sin él, es solo una imagen.
 */
export function paisaje(ix, { siguiente = null, alElegir = null, alMover = null, clase = '' } = {}) {
  const { nodos, parcelas, ancho, alto } = plantar(ix);
  const lienzo = h(`canvas.paisaje${clase}`, { role: 'img', 'aria-label': `Dibujo de tu árbol: ${nodos.length} preguntas` });
  const g = lienzo.getContext('2d');
  const porId = new Map(nodos.map((n) => [n.id, n]));

  // La historia del árbol: cada momento en que nació una pregunta o se explicó otra.
  const momentos = [...new Set(nodos.flatMap((n) => [ix.vivas.get(n.id).creada, ...ix.intentos(n.id).map((i) => i.fecha)]))].sort((a, b) => a - b);
  const indice = new Map(momentos.map((m, i) => [m, i]));
  const fin = momentos.length - 1;
  nodos.forEach((n, i) => {
    n.i = i;
    n.texto = ix.vivas.get(n.id).texto;
    n.nace = indice.get(ix.vivas.get(n.id).creada);
    let estado = null;
    n.cambios = ix.intentos(n.id).map((x) => {
      estado = siguienteEstado(estado, x.calificacion, dia(x.fecha));
      return [indice.get(x.fecha), dominio(estado)];
    });
    let hondo = 0;
    n.hondura = ix.intentos(n.id).map((x) => {
      hondo = Math.max(hondo, Math.min(MAX_NIVELES, profundidad(x.texto)));
      return [indice.get(x.fecha), hondo];
    });
    n.hondo = hondo;
  });
  // Las raíces de cada árbol: una por pregunta en la que cavaste, en orden de aparición.
  parcelas.forEach((q, i) => {
    q.raices = nodos.filter((n) => n.parcela === i && n.hondo > 0).sort((a, b) => a.nace - b.nace).slice(0, 9);
    q.hondo = q.raices.length ? Math.max(...q.raices.map((n) => n.hondo)) * NIVEL_RAIZ + 0.25 : 0;
  });

  let ahora = fin; // momento de la historia que se está viendo
  let elegida = null;
  let resaltadas = null;
  let crecimiento = 0; // animación de la historia
  let vuelo = 0; // animación de la cámara
  let pedido = 0;
  let m = null; // medidas y colores del lienzo
  const camara = { k: 1, x: 0, y: 0 };

  // ------------------------------------------------------------- medidas

  function medir() {
    lienzo.style.height = '';
    const W = lienzo.clientWidth;
    let H = lienzo.clientHeight;
    if (!W || !H) return false;
    const { u, uy, lugares, suelos, alto: usado } = enTerrazas(parcelas, W - 56, H - 16, 66);
    // Sin cielo de sobra: el lienzo mide lo que mide el árbol, con espacio para acercarse.
    H = Math.min(H, Math.max(200, Math.ceil(usado + 16)));
    lienzo.style.height = `${H}px`;
    const nitidez = Math.min(devicePixelRatio || 1, 2.5);
    lienzo.width = Math.round(W * nitidez);
    lienzo.height = Math.round(H * nitidez);
    const bajar = H - 14 - usado;
    for (const n of nodos) {
      const q = parcelas[n.parcela];
      const { x, y } = lugares[n.parcela];
      n.px = 28 + x + (n.x - q.x) * u;
      n.py = bajar + y - n.y * uy;
      n.pieX = 28 + x + (n.pie - q.x) * u;
      n.suelo = bajar + y;
    }
    const css = getComputedStyle(lienzo);
    const color = (v) => css.getPropertyValue(`--${v}`).trim();
    m = {
      W, H, nitidez, u, uy, suelos: suelos.map((y) => y + bajar), letra: parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.8,
      rama: color('rama'), fondo: color('fondo'), borde: color('borde'), acento: color('acento'),
      linea: color('linea'), texto: color('texto'), tenue: color('tenue'),
      tonos: ['fondo', 'd1', 'd2', 'd3', 'd4', 'd5'].map(color),
    };
    for (const n of nodos) { n.curva = curvaDe(n); n.lineas = null; }
    limitar();
    return true;
  }

  /** Curva de cada rama: sale en la dirección del padre y llega en la propia. */
  function curvaDe(n) {
    const o = n.padre === null ? { px: n.pieX, py: n.suelo, rumbo: n.rumbo * 0.3 } : nodos[n.padre];
    const [dx, dy] = [n.px - o.px, n.py - o.py];
    const d = Math.hypot(dx, dy);
    const directo = Math.atan2(dx, -dy);
    // Las ramas laterales se abren desde el tronco en vez de nacer pegadas a él.
    const salida = n.tronco || n.padre === null ? o.rumbo * 0.6 + directo * 0.4 : directo * 1.12;
    const llegada = n.rumbo * 0.5 + directo * 0.5;
    return [
      o.px, o.py,
      o.px + Math.sin(salida) * d * 0.38, o.py - Math.cos(salida) * d * 0.38,
      n.px - Math.sin(llegada) * d * 0.36, n.py + Math.cos(llegada) * d * 0.36,
      n.px, n.py,
    ];
  }

  function enCurva(c, t) {
    const r = 1 - t;
    const [a, b, e, f] = [r * r * r, 3 * r * r * t, 3 * r * t * t, t * t * t];
    const [da, db, de] = [3 * r * r, 6 * r * t, 3 * t * t];
    return {
      x: a * c[0] + b * c[2] + e * c[4] + f * c[6],
      y: a * c[1] + b * c[3] + e * c[5] + f * c[7],
      dir: Math.atan2(
        da * (c[3] - c[1]) + db * (c[5] - c[3]) + de * (c[7] - c[5]),
        da * (c[2] - c[0]) + db * (c[4] - c[2]) + de * (c[6] - c[4]),
      ),
    };
  }

  // -------------------------------------------------------------- dibujo

  /** Agrega al trazo una rama que va del grosor `a` al grosor `b`. */
  function rama(c, hasta, a, b) {
    const fino = m.u * camara.k;
    const pasos = fino > 22 ? 9 : fino > 13 ? 5 : 3;
    const vuelta = [];
    for (let i = 0; i <= pasos; i++) {
      const p = enCurva(c, (i / pasos) * hasta);
      const w = (a + (b - a) * (i / pasos)) / 2;
      const [nx, ny] = [-Math.sin(p.dir) * w, Math.cos(p.dir) * w];
      if (i) g.lineTo(p.x + nx, p.y + ny); else g.moveTo(p.x + nx, p.y + ny);
      vuelta.push([p.x - nx, p.y - ny]);
    }
    for (const [x, y] of vuelta.reverse()) g.lineTo(x, y);
    g.closePath();
    const punta = enCurva(c, hasta);
    if (b * camara.k < 2.5) return;
    g.moveTo(punta.x + b / 2, punta.y);
    g.arc(punta.x, punta.y, b / 2, 0, 6.2832, true); // mismo giro que la rama: si no, abre un hueco
  }

  /** Raíces: bajan un tramo por porqué, abriéndose y afinándose. */
  function raices(peso) {
    g.strokeStyle = m.rama;
    g.fillStyle = m.rama;
    g.globalAlpha = resaltadas ? 0.5 : 0.85;
    parcelas.forEach((q) => {
      if (!q.raices.length) return;
      const tallo = nodos.find((n) => n.parcela === q.raices[0].parcela);
      const base = entre(peso[tallo.i] ** 0.52 * m.u * 0.066, 0.9, Math.min(22, m.u)) * 1.5;
      q.raices.forEach((n, k) => {
        let hondo = 0;
        for (const [cuando, nuevo] of n.hondura) hondo += (nuevo - hondo) * suave(entre(ahora - cuando + 1, 0, 1));
        if (hondo < 0.05) return;
        const lado = k % 2 ? -1 : 1;
        let rumbo = k === 0 ? (n.azar - 0.5) * 0.4 : lado * (0.42 + Math.ceil(k / 2) * 0.24);
        let x = n.pieX + (k === 0 ? 0 : lado * base * 0.22);
        let y = n.suelo;
        const tramo = NIVEL_RAIZ * m.uy;
        for (let j = 0; j < Math.ceil(hondo); j++) {
          const parte = Math.min(1, hondo - j);
          const [ax, ay] = [x, y];
          const giro = (((n.azar * 53 * (j + 3)) % 1) - 0.5) * 0.7;
          x += Math.sin(rumbo) * tramo * parte * 1.15;
          y += Math.cos(rumbo) * tramo * parte;
          g.beginPath();
          g.lineWidth = Math.max(0.9, base * 0.42 * (1 - j / (n.hondo + 1)));
          g.moveTo(ax, ay);
          g.quadraticCurveTo(ax + Math.sin(rumbo - giro) * tramo * 0.6 * parte, ay + Math.cos(rumbo - giro) * tramo * 0.5 * parte, x, y);
          g.stroke();
          // Una raicilla en cada nivel alcanzado: así se pueden contar.
          if (parte === 1 && m.u * camara.k > 14) {
            const l = tramo * 0.42;
            const hacia = rumbo + (j % 2 ? 1 : -1) * 0.95;
            g.lineWidth = Math.max(0.7, base * 0.14);
            g.beginPath();
            g.moveTo(x, y);
            g.quadraticCurveTo(x + Math.sin(hacia) * l * 0.6, y + Math.cos(hacia) * l * 0.35, x + Math.sin(hacia) * l, y + Math.cos(hacia) * l * 0.85);
            g.stroke();
          }
          rumbo = rumbo * 0.72 + giro * 0.5;
        }
      });
    });
    g.globalAlpha = 1;
  }

  function hoja(x, y, dir, largo) {
    const [c, s] = [Math.cos(dir) * largo, Math.sin(dir) * largo];
    g.moveTo(x, y);
    if (largo * camara.k < 9) { // de lejos basta una forma más simple
      g.quadraticCurveTo(x + c * 0.5 - s * 0.36, y + s * 0.5 + c * 0.36, x + c, y + s);
      g.quadraticCurveTo(x + c * 0.5 + s * 0.36, y + s * 0.5 - c * 0.36, x, y);
      return;
    }
    g.bezierCurveTo(x + c * 0.3 - s * 0.24, y + s * 0.3 + c * 0.24, x + c * 0.7 - s * 0.2, y + s * 0.7 + c * 0.2, x + c, y + s);
    g.bezierCurveTo(x + c * 0.7 + s * 0.2, y + s * 0.7 - c * 0.2, x + c * 0.3 + s * 0.24, y + s * 0.3 - c * 0.24, x, y);
  }

  function pintar() {
    pedido = 0;
    if (!m && !medir()) return;
    const { nitidez, u } = m;
    const { k } = camara;
    g.setTransform(nitidez, 0, 0, nitidez, 0, 0);
    g.clearRect(0, 0, m.W, m.H);
    g.setTransform(nitidez * k, 0, 0, nitidez * k, nitidez * camara.x, nitidez * camara.y);

    g.lineCap = 'round';
    g.strokeStyle = m.linea;
    g.lineWidth = 1 / k;
    g.beginPath();
    for (const y of m.suelos) { g.moveTo(-m.W, y); g.lineTo(m.W * 2, y); }
    g.stroke();

    // Cuánto ha crecido cada nudo y cuánto sostiene.
    const crece = nodos.map((n) => suave(entre(ahora - n.nace + 1, 0, 1)));
    const peso = [...crece];
    for (let i = nodos.length - 1; i >= 0; i--) if (nodos[i].padre !== null) peso[nodos[i].padre] += peso[i];
    const grosor = peso.map((p) => entre(p ** 0.52 * u * 0.066, 0.9, Math.min(22, u)));
    const ruta = elegida === null ? null : new Set(camino(ix, elegida));

    raices(peso);

    // 1. Ramas, por capas: apagadas, normales y el camino elegido.
    const capas = [[], [], []];
    for (const n of nodos) if (crece[n.i]) capas[ruta?.has(n.id) ? 2 : resaltadas ? 0 : 1].push(n);
    capas.forEach((capa, cual) => {
      if (!capa.length) return;
      g.globalAlpha = cual === 0 ? 0.5 : 1;
      g.fillStyle = cual === 2 ? m.acento : m.rama;
      g.beginPath();
      for (const n of capa) {
        const propio = grosor[n.i];
        const deLlegada = propio * 0.82;
        const delPadre = n.padre === null ? propio * 1.7 : grosor[n.padre] * 0.82;
        rama(n.curva, crece[n.i], n.tronco || n.padre === null ? delPadre : Math.min(propio * 1.25, delPadre), Math.min(deLlegada, delPadre));
      }
      g.fill();
    });

    // 2. Hojas, agrupadas por tono para pintarlas de una sola vez.
    const largo = entre(u * 0.44, 4.2, 25);
    const grupos = new Map();
    const yemas = [];
    const frutos = [];
    for (const n of nodos) {
      if (!crece[n.i]) continue;
      let d = 0;
      for (const [cuando, nuevo] of n.cambios) d += (nuevo - d) * suave(entre(ahora - cuando + 1, 0, 1));
      const apagada = Boolean(resaltadas && !resaltadas.has(n.id));
      if (d < 0.4) { yemas.push([n, apagada]); continue; }
      const clave = Math.round(entre(d, 1, 5)) + (apagada ? 10 : 0);
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push([n, d]);
      if (d > 4.6 && largo * k > 7) frutos.push([n, apagada]);
    }
    for (const [clave, lista] of [...grupos].sort((a, b) => (a[0] % 10) - (b[0] % 10))) {
      g.globalAlpha = clave > 10 ? 0.2 : 1;
      g.fillStyle = m.tonos[clave % 10];
      const nervios = [];
      g.beginPath();
      for (const [n, d] of lista) {
        const cuantas = d < 1 ? d : 2 * d - 1;
        for (let j = 0; j < cuantas; j++) {
          const par = Math.ceil(j / 2);
          const p = enCurva(n.curva, entre(1 - par * 0.155, 0, crece[n.i]));
          const lado = j % 2 ? 1 : -1;
          const desvio = j === 0 ? (n.azar - 0.5) * 0.7 : lado * (0.72 + par * 0.07) + (((n.azar * 97 * (j + 1)) % 1) - 0.5) * 0.36;
          const l = largo * entre(cuantas - j, 0, 1) * (1 - par * 0.07);
          hoja(p.x, p.y, p.dir + desvio, l);
          nervios.push([p.x, p.y, p.dir + desvio, l]);
        }
      }
      g.fill();
      if (largo * k > 13) { // de cerca se ve el nervio de cada hoja
        g.globalAlpha *= 0.45;
        g.strokeStyle = m.fondo;
        g.lineWidth = 0.9 / k;
        g.beginPath();
        for (const [x, y, a, l] of nervios) {
          g.moveTo(x + Math.cos(a) * l * 0.12, y + Math.sin(a) * l * 0.12);
          g.lineTo(x + Math.cos(a) * l * 0.86, y + Math.sin(a) * l * 0.86);
        }
        g.stroke();
      }
    }

    // 3. Frutos de lo dominado y yemas de lo que falta responder.
    for (const [n, apagada] of frutos) {
      const p = enCurva(n.curva, 0.93);
      const r = largo * 0.17;
      g.globalAlpha = apagada ? 0.2 : 1;
      g.beginPath();
      g.ellipse(p.x + (n.azar > 0.5 ? 1 : -1) * r * 1.5, p.y + r * 1.9, r, r * 1.35, 0, 0, 6.2832);
      g.fillStyle = m.tonos[5];
      g.fill();
      g.strokeStyle = m.fondo;
      g.lineWidth = 1.2 / k;
      g.stroke();
    }
    for (const [n, apagada] of yemas) {
      const p = enCurva(n.curva, crece[n.i]);
      g.globalAlpha = apagada ? 0.3 : 1;
      g.beginPath();
      hoja(p.x, p.y, p.dir, largo * 0.72 * crece[n.i]);
      g.fillStyle = m.fondo;
      g.fill();
      g.strokeStyle = m.tonos[3];
      g.lineWidth = entre(largo * 0.09, 0.9, 1.7);
      g.stroke();
    }
    g.globalAlpha = 1;

    // 4. Señales: lo que sigue, lo que buscas y lo elegido.
    g.strokeStyle = m.acento;
    g.fillStyle = m.acento;
    if (resaltadas && resaltadas.size < nodos.length) {
      g.beginPath();
      for (const id of resaltadas) {
        const n = porId.get(id);
        if (!n || !crece[n.i]) continue;
        g.moveTo(n.px, n.py);
        g.arc(n.px, n.py, entre(largo * 0.16, 2.2 / k, 5 / k), 0, 6.2832);
      }
      g.fill();
    }
    for (const id of new Set([siguiente, elegida])) {
      const n = porId.get(id);
      if (!n || crece[n.i] < 0.95) continue;
      const p = enCurva(n.curva, 1);
      const alCentro = largo * 0.3;
      g.beginPath();
      g.arc(p.x + Math.cos(p.dir) * alCentro, p.y + Math.sin(p.dir) * alCentro, Math.max(largo * 0.72, 8 / k), 0, 6.2832);
      g.lineWidth = (id === elegida ? 3 : 1.8) / k;
      g.stroke();
    }

    if (alElegir && !crecimiento) rotular(crece, peso, largo);
  }

  /** Escribe las preguntas junto a sus nudos, solo donde caben sin taparse. */
  function rotular(crece, peso, largo) {
    const { k } = camara;
    const cerca = m.u * k >= 40;
    if (!cerca && !elegida && !(resaltadas && resaltadas.size <= 12)) return;
    g.setTransform(m.nitidez, 0, 0, m.nitidez, 0, 0);
    g.font = `500 ${m.letra}px Literata, Georgia, serif`;
    g.textBaseline = 'middle';
    const alto1 = m.letra * 1.25;
    const enPantalla = (n) => [n.px * k + camara.x, n.py * k + camara.y];
    const visibles = nodos.filter((n) => {
      const [x, y] = enPantalla(n);
      return crece[n.i] > 0.95 && x > -10 && x < m.W + 10 && y > 0 && y < m.H;
    });
    const orden = (n) => (n.id === elegida ? 1e9 : 0) + (resaltadas?.has(n.id) ? 1e7 : 0) + (n.id === siguiente ? 1e6 : 0) + peso[n.i];
    const candidatas = visibles
      .filter((n) => cerca || n.id === elegida || resaltadas?.has(n.id))
      .filter((n) => !resaltadas || resaltadas.has(n.id) || n.id === elegida)
      .sort((a, b) => orden(b) - orden(a)).slice(0, 60);
    const follaje = entre(largo * k * 0.4, 3, 12); // lo que ocupan las hojas alrededor de un nudo
    const puestas = [{ x: m.W - 96, y: 0, w: 96, h: 50 }]; // el rincón de los botones
    for (const n of candidatas) {
      n.lineas ??= partir(n.texto, Math.min(140, m.W * 0.3));
      const w = Math.max(...n.lineas.map((l) => g.measureText(l).width));
      const alto2 = n.lineas.length * alto1;
      const [x, y] = enPantalla(n);
      const aire = largo * k * 0.85 + 7;
      const lados = n.rumbo < 0 ? [-1, 1] : [1, -1];
      const caja = [0, -0.7, 0.7].flatMap((sube) => lados.map((lado) => (
        { lado, x: lado > 0 ? x + aire : x - aire - w, y: y - alto2 / 2 + sube * alto2 })))
        .find((c) => c.x > 8 && c.x + w < m.W - 8 && c.y > 2 && c.y + alto2 < m.H - 14
          && !puestas.some((q) => c.x < q.x + q.w + 8 && c.x + w + 8 > q.x && c.y < q.y + q.h + 4 && c.y + alto2 + 4 > q.y)
          && !visibles.some((o) => {
            if (o === n || n.id === elegida) return false;
            // Un texto nunca queda más cerca de otro nudo que del suyo: confundiría.
            const lejosDeOtro = alCuadro(enPantalla(o), c, w, alto2);
            return lejosDeOtro < Math.max(follaje, alCuadro([x, y], c, w, alto2) * 0.9);
          }));
      if (!caja) continue;
      puestas.push({ x: caja.x, y: caja.y, w, h: alto2 });
      g.globalAlpha = 0.8;
      g.fillStyle = m.fondo;
      g.beginPath();
      g.roundRect(caja.x - 5, caja.y - 1, w + 10, alto2 + 1, 6);
      g.fill();
      g.globalAlpha = 1;
      g.textAlign = caja.lado > 0 ? 'left' : 'right';
      n.lineas.forEach((l, i) => {
        const [tx, ty] = [caja.lado > 0 ? caja.x : caja.x + w, caja.y + alto1 * (i + 0.5)];
        g.fillStyle = n.id === elegida || n.id === siguiente || resaltadas?.has(n.id) ? m.texto : m.tenue;
        g.fillText(l, tx, ty);
      });
    }
  }

  /** Distancia de un punto a un recuadro (0 si está dentro). */
  function alCuadro([x, y], c, w, alto2) {
    return Math.hypot(Math.max(c.x - x, 0, x - c.x - w), Math.max(c.y - y, 0, y - c.y - alto2));
  }

  function partir(texto, max) {
    const lineas = [''];
    for (const palabra of texto.split(/\s+/)) {
      const prueba = `${lineas.at(-1)} ${palabra}`.trim();
      if (g.measureText(prueba).width <= max || !lineas.at(-1)) lineas[lineas.length - 1] = prueba;
      else if (lineas.length < 3) lineas.push(palabra);
      else { lineas[2] = `${lineas[2].replace(/[\s,.;:]+$/, '')}…`; break; }
    }
    return lineas;
  }

  const repintar = () => { pedido ||= requestAnimationFrame(pintar); };

  // -------------------------------------------------------------- cámara

  const cercania = () => Math.max(2.5, 105 / m.u);

  function limitar() {
    camara.k = entre(camara.k, 1, cercania());
    camara.x = entre(camara.x, m.W - m.W * camara.k, 0);
    camara.y = entre(camara.y, m.H - m.H * camara.k, 0);
    const cerca = camara.k > 1.02;
    // De lejos, el dedo desplaza la página; de cerca, mueve el árbol.
    if (alElegir) lienzo.style.touchAction = cerca ? 'none' : 'pan-y';
    alMover?.(cerca);
  }

  function acercarEn(x, y, k) {
    const nueva = entre(k, 1, cercania());
    camara.x = x - ((x - camara.x) / camara.k) * nueva;
    camara.y = y - ((y - camara.y) / camara.k) * nueva;
    camara.k = nueva;
    limitar();
    repintar();
  }

  /** Lleva la cámara a dejar el punto (px, py) del dibujo en el centro. */
  function volar(px, py, k) {
    if (!m && !medir()) return;
    cancelAnimationFrame(vuelo);
    const de = { ...camara };
    const a = { k: entre(k, 1, cercania()) };
    a.x = entre(m.W / 2 - px * a.k, m.W - m.W * a.k, 0);
    a.y = entre(m.H / 2 - py * a.k, m.H - m.H * a.k, 0);
    const inicio = performance.now();
    const paso = (t) => {
      const e = quieto() ? 1 : suave(entre((t - inicio) / 380, 0, 1));
      for (const c of ['k', 'x', 'y']) camara[c] = de[c] + (a[c] - de[c]) * e;
      limitar();
      pintar();
      if (e < 1) vuelo = requestAnimationFrame(paso);
    };
    vuelo = requestAnimationFrame(paso);
  }

  function elegir(id) {
    elegida = id;
    const n = porId.get(id);
    if (n && (m || medir())) {
      // Si está muy lejos para leer, se acerca; si ya se ve bien, no se mueve de más.
      const [x, y] = [n.px * camara.k + camara.x, n.py * camara.k + camara.y];
      const lejos = m.u * camara.k < 34;
      const alBorde = x < 50 || x > m.W - 50 || y < 40 || y > m.H - 30;
      if (lejos || (alBorde && camara.k > 1.02)) volar(n.px, n.py, lejos ? 78 / m.u : camara.k);
    }
    repintar();
    alElegir?.(id);
  }

  function encuadrar(ids) {
    if (!m && !medir()) return;
    const lista = [...ids].map((id) => porId.get(id)).filter(Boolean);
    if (!lista.length) return;
    const xs = lista.map((n) => n.px);
    const ys = lista.map((n) => n.py);
    const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    volar((a + b) / 2, (c + d) / 2, Math.min((m.W - 110) / Math.max(b - a, 1), (m.H - 90) / Math.max(d - c, 1), 60 / m.u));
  }

  // ------------------------------------------------------------- historia

  function parar() { cancelAnimationFrame(crecimiento); crecimiento = 0; repintar(); }

  function ver(u) { cancelAnimationFrame(crecimiento); crecimiento = 0; ahora = u; repintar(); }

  /** Recorre la historia desde un momento hasta hoy. */
  function animar(desde, ms, { alAvanzar, alTerminar } = {}) {
    cancelAnimationFrame(crecimiento);
    crecimiento = 0;
    if (quieto()) { ver(fin); alAvanzar?.(fin); alTerminar?.(); return; }
    const inicio = performance.now();
    ahora = desde;
    const paso = (t) => {
      if (!lienzo.isConnected) return;
      const parte = entre((t - inicio) / ms, 0, 1);
      ahora = desde + (fin - desde) * parte;
      if (parte === 1) crecimiento = 0;
      pintar();
      alAvanzar?.(ahora);
      if (parte < 1) crecimiento = requestAnimationFrame(paso);
      else alTerminar?.();
    };
    crecimiento = requestAnimationFrame(paso);
    pintar();
  }

  // ---------------------------------------------------- tacto, ratón y teclas

  if (alElegir) {
    const dedos = new Map();
    let recorrido = 0;
    let pellizco = null;
    const lugar = (e) => { const r = lienzo.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const cercana = (x, y, alcance) => {
      let mejor = null;
      let menor = alcance ** 2;
      for (const n of nodos) {
        if (n.nace > ahora) continue;
        const lejos = (n.px * camara.k + camara.x - x) ** 2 + (n.py * camara.k + camara.y - y) ** 2;
        if (lejos < menor) { menor = lejos; mejor = n.id; }
      }
      return mejor;
    };
    const medida = () => {
      const [[ax, ay], [bx, by]] = [...dedos.values()];
      return { x: (ax + bx) / 2, y: (ay + by) / 2, d: Math.hypot(ax - bx, ay - by) || 1 };
    };
    lienzo.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(vuelo);
      if (!dedos.size) recorrido = 0;
      dedos.set(e.pointerId, lugar(e));
      pellizco = dedos.size === 2 ? { ...medida(), k: camara.k } : null;
    });
    lienzo.addEventListener('pointermove', (e) => {
      const antes = dedos.get(e.pointerId);
      if (!antes) return;
      const [x, y] = lugar(e);
      dedos.set(e.pointerId, [x, y]);
      recorrido += Math.hypot(x - antes[0], y - antes[1]);
      if (recorrido > 8) { try { lienzo.setPointerCapture(e.pointerId); } catch { /* el puntero ya se soltó */ } }
      if (pellizco && dedos.size === 2) {
        const p = medida();
        camara.x += p.x - pellizco.x;
        camara.y += p.y - pellizco.y;
        pellizco.x = p.x;
        pellizco.y = p.y;
        acercarEn(p.x, p.y, pellizco.k * (p.d / pellizco.d));
      } else if (camara.k > 1.02 && recorrido > 8) {
        camara.x += x - antes[0];
        camara.y += y - antes[1];
        limitar();
        repintar();
      }
    });
    const soltar = (e) => { dedos.delete(e.pointerId); pellizco = null; };
    lienzo.addEventListener('pointerup', soltar);
    lienzo.addEventListener('pointercancel', soltar);
    lienzo.addEventListener('click', (e) => {
      if (recorrido > 8 || !m) return;
      const id = cercana(...lugar(e), 60);
      if (id !== elegida) elegir(id);
    });
    lienzo.addEventListener('dblclick', (e) => { const [x, y] = lugar(e); acercarEn(x, y, camara.k * 1.9); });
    lienzo.addEventListener('wheel', (e) => {
      // Ctrl+rueda o el gesto del panel táctil; la rueda sola sigue moviendo la página.
      if (!e.ctrlKey) return;
      e.preventDefault();
      acercarEn(...lugar(e), camara.k * Math.exp(-e.deltaY * 0.01));
    }, { passive: false });

    lienzo.tabIndex = 0;
    lienzo.setAttribute('aria-label', `Tu árbol: ${nodos.length} preguntas. Flechas para recorrerlo: abajo va al origen, arriba a lo que salió.`);
    lienzo.addEventListener('keydown', (e) => {
      const pasos = { ArrowDown: 'origen', ArrowUp: 'hija', ArrowLeft: 'anterior', ArrowRight: 'siguiente' };
      if (pasos[e.key]) {
        e.preventDefault();
        const id = elegida === null ? (siguiente ?? nodos[0].id) : vecina(elegida, pasos[e.key]);
        if (id) elegir(id);
      } else if (e.key === '+' || e.key === '-') acercarEn(m.W / 2, m.H / 2, camara.k * (e.key === '+' ? 1.5 : 0.67));
      else if (e.key === 'Escape' && elegida !== null) elegir(null);
    });
    lienzo.classList.add('tocable');
  }

  function vecina(id, hacia) {
    const padre = ix.padreDe.get(id);
    if (hacia === 'origen') return padre ?? null;
    if (hacia === 'hija') return ix.hijos(id)[0] ?? null;
    const hermanas = padre ? ix.hijos(padre) : nodos.filter((n) => n.padre === null).map((n) => n.id);
    const i = hermanas.indexOf(id) + (hacia === 'siguiente' ? 1 : -1);
    return hermanas[(i + hermanas.length) % hermanas.length];
  }

  new ResizeObserver(() => {
    if (!lienzo.isConnected || (m && m.W === lienzo.clientWidth && m.H === lienzo.clientHeight)) return;
    m = null;
    if (medir()) pintar();
  }).observe(lienzo);
  document.fonts?.load('500 16px Literata').then(() => { for (const n of nodos) n.lineas = null; repintar(); });

  // Un árbol alto necesita más espacio para que se distingan sus pisos.
  const masHondo = Math.max(0, ...parcelas.map((q) => q.hondo));
  lienzo.style.setProperty('--pisos', Math.max(alto, ancho * 0.6) + masHondo);
  return {
    el: lienzo, momentos, fin, ver, animar, parar, elegir, encuadrar,
    enMarcha: () => crecimiento !== 0,
    acercar: (f) => m && volar((m.W / 2 - camara.x) / camara.k, (m.H / 2 - camara.y) / camara.k, camara.k * f),
    verTodo: () => m && volar(m.W / 2, m.H / 2, 1),
    resaltar: (ids) => { resaltadas = ids; repintar(); },
    /** Señala una pregunta sin mover la cámara ni avisar. */
    marcar: (id) => { elegida = id; repintar(); },
  };
}
