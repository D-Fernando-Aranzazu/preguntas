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

/**
 * Coloca todos los árboles sobre un mismo suelo para dibujarlos enteros.
 * `x` se mide en ranuras y `y` en pisos (0 es el suelo). Cada rama se acomoda lo más
 * cerca posible del tronco sin pisar a otra, y las bajas quedan por fuera, como en
 * un árbol real.
 */
export function plantar(ix) {
  const nodos = [];
  let suelo = 0;
  let alto = 0;
  const arboles = formarArboles(ix).sort((a, b) => ix.vivas.get(a.raiz).creada - ix.vivas.get(b.raiz).creada);
  for (const arbol of arboles) {
    const { xs, izq, der } = acomodar(arbol.filas);
    const min = Math.min(...izq.values());
    const max = Math.max(...der.values());
    const base = nodos.length;
    const pisos = [];
    arbol.filas.forEach((f, n) => {
      pisos[n] = f.padre === null ? 0 : pisos[f.padre] + 1;
      alto = Math.max(alto, pisos[n]);
      nodos.push({
        id: f.id, x: suelo + xs[n] - min, y: pisos[n],
        padre: f.padre === null ? null : base + f.padre,
        tronco: f.padre !== null && arbol.filas[f.padre].columna === f.columna,
      });
    });
    suelo += max - min + 1.5;
  }
  return { nodos, ancho: Math.max(0, suelo - 1.5), alto };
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
