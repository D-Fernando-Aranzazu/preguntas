// Calcula la forma de los árboles de preguntas. No dibuja: solo posiciones.
//
// Crecen hacia arriba, como un árbol de verdad: la raíz abajo y lo último arriba.
// La rama con más descendientes continúa en la misma columna y hace de tronco;
// las demás salen a la derecha. Así una cadena larga (lo normal, porque cada
// cierre deja una hija) sube derecho en vez de salirse de la pantalla.

/**
 * @returns {{raiz:string, filas:{id:string, columna:number, padre:number|null, tamano:number}[],
 *   columnas:number, actividad:number}[]} `filas` va de la raíz (0) hacia arriba y
 *   `padre` es el índice de fila del padre. El árbol más activo va primero.
 */
export function formarArboles(ix) {
  const raices = [...ix.vivas.keys()].filter((id) => !ix.padreDe.get(id));
  return raices.map((raiz) => formar(ix, raiz)).sort((a, b) => b.actividad - a.actividad);
}

function formar(ix, raiz) {
  // Orden de visita con los padres antes que los hijos.
  const orden = [raiz];
  for (let i = 0; i < orden.length; i++) orden.push(...ix.hijos(orden[i]));

  // De las hojas a la raíz: tamaño de cada rama y última actividad.
  const tamano = new Map();
  let actividad = 0;
  for (const id of [...orden].reverse()) {
    tamano.set(id, 1 + ix.hijos(id).reduce((s, h) => s + tamano.get(h), 0));
    actividad = Math.max(actividad, ix.vivas.get(id).creada, ix.intentos(id).at(-1)?.fecha ?? 0);
  }

  const filas = [];
  let columnas = 1;
  const pila = [{ id: raiz, columna: 0, padre: null }];
  while (pila.length) {
    const { id, columna, padre } = pila.pop();
    const fila = filas.push({ id, columna, padre, tamano: tamano.get(id) }) - 1;
    columnas = Math.max(columnas, columna + 1);
    const hijos = ix.hijos(id);
    const tronco = hijos.reduce((m, h) => (m === null || tamano.get(h) > tamano.get(m) ? h : m), null);
    // La pila sale al revés: el tronco entra primero para dibujarse de último, arriba.
    if (tronco) pila.push({ id: tronco, columna, padre: fila });
    for (const h of [...hijos].reverse()) {
      if (h !== tronco) pila.push({ id: h, columna: columna + 1, padre: fila });
    }
  }
  return { raiz, filas, columnas, actividad };
}

const APERTURA = 1.05; // cuánto se abre la copa hacia cada lado, en radianes (60°)

/**
 * Coloca todos los árboles sobre un mismo suelo para dibujarlos enteros.
 *
 * Primero reparte las ramas en ranuras sin que se pisen; después abre esas ranuras
 * en abanico para formar la copa. Como el abanico conserva el orden, lo que no se
 * cruzaba sigue sin cruzarse. `x` crece a la derecha, `y` hacia arriba y el suelo
 * está en 0; `rumbo` es hacia dónde apunta la rama al llegar a ese nudo.
 */
export function plantar(ix) {
  const nodos = [];
  const parcelas = []; // el lugar de cada árbol, para poder acomodarlos en terrazas
  let suelo = 0;
  let alto = 0;
  const arboles = formarArboles(ix).sort((a, b) => ix.vivas.get(a.raiz).creada - ix.vivas.get(b.raiz).creada);
  for (const arbol of arboles) {
    const { xs, izq, der } = acomodar(arbol.filas);
    const lado = Math.max(1, -Math.min(...izq.values()), ...der.values());
    const porRanura = Math.min(0.42, APERTURA / lado);
    // Mientras más ramas, más alto el tronco y más largas las primeras: la copa respira.
    const tronco = 1.4 + Math.min(2.6, lado * 0.17);
    const vuelo = Math.min(5, (lado - 1) * 0.3);
    const fase = azarDe(arbol.raiz) * 6.28;
    const base = nodos.length;
    const pisos = [];
    arbol.filas.forEach((f, n) => {
      pisos[n] = f.padre === null ? 0 : pisos[f.padre] + 1;
      const y = pisos[n];
      const azar = azarDe(f.id);
      const angulo = xs[n] * porRanura;
      // Las ramas largas se comprimen un poco arriba y se enderezan buscando la luz.
      const radio = y ** 0.93 + vuelo * (1 - Math.exp(-y * 0.8)) + (y ? (azar - 0.5) * 0.36 : 0);
      const vaiven = Math.sin(y * 0.55 + fase) * Math.min(0.5, y * 0.16);
      const px = Math.sin(angulo) * radio * 1.04 + vaiven;
      const py = tronco + Math.cos(angulo) * radio + angulo * angulo * radio * 0.16;
      nodos.push({
        id: f.id, x: px, y: py, piso: y, azar,
        padre: f.padre === null ? null : base + f.padre,
        tronco: f.padre !== null && arbol.filas[f.padre].columna === f.columna,
        raiz: base,
        rumbo: angulo * 0.72 + Math.cos(y * 0.55 + fase) * 0.16,
      });
    });
    const propios = nodos.slice(base);
    airear(propios);
    const min = propios.reduce((m, n) => Math.min(m, n.x), 0);
    const max = propios.reduce((m, n) => Math.max(m, n.x), 0);
    const cima = propios.reduce((m, n) => Math.max(m, n.y), 0);
    for (const n of propios) { n.x += suelo - min; n.pie = suelo - min; n.parcela = parcelas.length; }
    parcelas.push({ x: suelo, ancho: max - min, alto: cima });
    alto = Math.max(alto, cima);
    suelo += max - min + 1.4;
  }
  return { nodos, parcelas, ancho: Math.max(0, suelo - 1.4), alto };
}

/**
 * Reparte los árboles en terrazas para que se vean lo más grandes posible en un
 * espacio de W × H. Devuelve la escala y, por parcela, su x y el suelo de su terraza.
 * `hondo` es lo que bajan las raíces de esa parcela; se reserva bajo el suelo.
 */
export function enTerrazas(parcelas, W, H, maxima) {
  const SEPARA = 1.3; // entre árboles
  const AIRE = 0.9; // sobre cada terraza
  const total = parcelas.reduce((s, q) => s + q.ancho + SEPARA, 0);
  const minimo = Math.max(...parcelas.map((q) => q.ancho));
  let mejor = null;
  for (let i = 0; i <= 40; i++) {
    const tope = minimo + ((total - minimo) * i) / 40 + 1e-6;
    const filas = [];
    parcelas.forEach((q, n) => {
      const f = filas.at(-1);
      if (f && f.ancho + SEPARA + q.ancho <= tope) {
        f.ancho += SEPARA + q.ancho;
        f.alto = Math.max(f.alto, q.alto);
        f.hondo = Math.max(f.hondo, q.hondo ?? 0);
        f.de.push(n);
      } else filas.push({ ancho: q.ancho, alto: q.alto, hondo: q.hondo ?? 0, de: [n] });
    });
    const ancho = Math.max(0.6, ...filas.map((f) => f.ancho));
    const alto = filas.reduce((s, f) => s + f.alto + f.hondo + AIRE, 0);
    const u = Math.min(maxima, W / ancho, H / alto);
    // Ante el mismo tamaño se prefieren menos terrazas.
    if (!mejor || u > mejor.u * 1.04 || (u > mejor.u * 0.96 && filas.length < mejor.filas.length)) mejor = { u, filas, alto };
  }
  const { u, filas, alto } = mejor;
  const uy = Math.min(u * 1.22, maxima, H / alto);
  const lugares = [];
  let y = 0;
  for (const f of filas) {
    y += (f.alto + AIRE) * uy;
    let x = (W - f.ancho * u) / 2;
    for (const n of f.de) { lugares[n] = { x, y }; x += (parcelas[n].ancho + SEPARA) * u; }
    f.y = y;
    y += f.hondo * uy;
  }
  return { u, uy, lugares, suelos: filas.map((f) => f.y), alto: y };
}

/** Separa con suavidad los nudos que quedaron pegados, para poder verlos y tocarlos. */
function airear(nodos, minimo = 0.55, vueltas = 14) {
  for (let v = 0; v < vueltas; v++) {
    const celdas = new Map();
    for (const n of nodos) {
      const clave = `${Math.floor(n.x / minimo)},${Math.floor(n.y / minimo)}`;
      if (!celdas.has(clave)) celdas.set(clave, []);
      celdas.get(clave).push(n);
    }
    for (const n of nodos) {
      if (n.padre === null) continue;
      const [cx, cy] = [Math.floor(n.x / minimo), Math.floor(n.y / minimo)];
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (const m of celdas.get(`${cx + i},${cy + j}`) ?? []) {
            if (m === n) continue;
            const [dx, dy] = [n.x - m.x || 0.001, n.y - m.y];
            const d = Math.hypot(dx, dy);
            if (d >= minimo) continue;
            const empuje = ((minimo - d) / d) * 0.3;
            n.x += dx * empuje;
            n.y += dy * empuje * 0.6;
          }
        }
      }
    }
  }
}

/** Número fijo entre 0 y 1 para cada pregunta: su árbol siempre sale igual. */
export function azarDe(id) {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  n ^= n >>> 15;
  return (Math.imul(n, 2246822519) >>> 0) / 4294967296;
}

function acomodar(filas) {
  const hijos = filas.map(() => []);
  const piso = [];
  filas.forEach((f, n) => {
    piso[n] = f.padre === null ? 0 : piso[f.padre] + 1;
    if (f.padre !== null) hijos[f.padre].push(n);
  });
  const xs = new Array(filas.length).fill(0);

  // Devuelve los nodos de la rama y su contorno: el x menor y mayor en cada piso.
  const rama = (inicio) => {
    const propios = [];
    const salidas = [];
    const izq = new Map();
    const der = new Map();
    for (let n = inicio; n !== undefined;) {
      propios.push(n);
      izq.set(piso[n], 0);
      der.set(piso[n], 0);
      for (const h of hijos[n]) if (filas[h].columna !== filas[n].columna) salidas.push(h);
      n = hijos[n].find((h) => filas[h].columna === filas[n].columna);
    }
    const lados = new Map(salidas.map((h, i) => [h, (i + inicio) % 2 ? -1 : 1]));
    for (const h of salidas.reverse()) { // de arriba hacia abajo
      const lado = lados.get(h);
      const sub = rama(h);
      let mover = 1;
      for (const p of sub.izq.keys()) {
        if (!der.has(p)) continue;
        mover = Math.max(mover, lado > 0 ? der.get(p) + 1 - sub.izq.get(p) : sub.der.get(p) + 1 - izq.get(p));
      }
      mover *= lado;
      for (const n of sub.nodos) xs[n] += mover;
      propios.push(...sub.nodos);
      for (const p of sub.izq.keys()) {
        izq.set(p, Math.min(izq.get(p) ?? Infinity, sub.izq.get(p) + mover));
        der.set(p, Math.max(der.get(p) ?? -Infinity, sub.der.get(p) + mover));
      }
    }
    return { nodos: propios, izq, der };
  };
  const { izq, der } = rama(0);
  return { xs, izq, der };
}
