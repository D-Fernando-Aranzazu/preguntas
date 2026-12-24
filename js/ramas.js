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
