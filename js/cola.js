// Decide qué pregunta sigue. Funciones puras sobre los datos ya leídos.

import { dia } from './fechas.js';
import { estadoDeRepaso, estaVencida } from './repaso.js';

/**
 * Organiza los datos crudos para consultarlos rápido.
 * Tolera datos raros de una copia importada: padres borrados, inexistentes o en círculo.
 */
export function indexar({ preguntas, intentos, sesiones = [], temas = [] }) {
  const todas = new Map(preguntas.map((p) => [p.id, p]));
  const vivas = new Map([...todas].filter(([, p]) => !p.borrada));

  const intentosDe = new Map();
  for (const i of intentos) {
    if (!intentosDe.has(i.preguntaId)) intentosDe.set(i.preguntaId, []);
    intentosDe.get(i.preguntaId).push(i);
  }
  for (const lista of intentosDe.values()) lista.sort((a, b) => a.fecha - b.fecha);

  // Si el padre fue borrado, la pregunta cuelga del ancestro vivo más cercano.
  const padreDe = new Map();
  for (const p of vivas.values()) {
    const vistos = new Set([p.id]);
    let id = p.padreId;
    let padre = null;
    while (id && !vistos.has(id)) {
      vistos.add(id);
      const candidata = todas.get(id);
      if (!candidata) break;
      if (padre === null && !candidata.borrada) padre = id;
      id = candidata.padreId;
    }
    // Si el recorrido volvió a la propia pregunta hay un círculo: se trata como raíz.
    padreDe.set(p.id, id === p.id ? null : padre);
  }

  const hijosDe = new Map();
  for (const [id, padre] of padreDe) {
    if (!padre) continue;
    if (!hijosDe.has(padre)) hijosDe.set(padre, []);
    hijosDe.get(padre).push(id);
  }
  for (const lista of hijosDe.values()) lista.sort((a, b) => vivas.get(a).creada - vivas.get(b).creada);

  const estados = new Map();
  for (const id of vivas.keys()) estados.set(id, estadoDeRepaso(intentosDe.get(id) ?? []));

  return {
    vivas,
    padreDe,
    estados,
    temas: temas.filter((t) => !t.borrada).sort((a, b) => a.orden - b.orden),
    sesiones: [...sesiones].sort((a, b) => a.fin - b.fin),
    intentos: (id) => intentosDe.get(id) ?? [],
    hijos: (id) => hijosDe.get(id) ?? [],
  };
}

/** De la raíz a la pregunta, incluida. */
export function camino(ix, id) {
  const lista = [];
  const vistos = new Set();
  while (id && !vistos.has(id)) {
    vistos.add(id);
    lista.unshift(id);
    id = ix.padreDe.get(id);
  }
  return lista;
}

/** Todas las que salieron de una pregunta, a cualquier profundidad. */
export function descendientes(ix, id) {
  const fuera = new Set();
  const porVer = [...ix.hijos(id)];
  while (porVer.length) {
    const h = porVer.pop();
    if (fuera.has(h)) continue;
    fuera.add(h);
    porVer.push(...ix.hijos(h));
  }
  return fuera;
}

/** Repasos vencidos, el más antiguo primero. */
export function vencidas(ix, hoy) {
  return [...ix.vivas.keys()]
    .filter((id) => estaVencida(ix.estados.get(id), hoy))
    .sort((a, b) => ix.estados.get(a).vence.localeCompare(ix.estados.get(b).vence)
      || ix.estados.get(a).nivel - ix.estados.get(b).nivel);
}

/** Preguntas nunca respondidas, la más reciente primero. */
export function abiertas(ix) {
  return [...ix.vivas.values()]
    .filter((p) => ix.estados.get(p.id) === null)
    .sort((a, b) => b.creada - a.creada)
    .map((p) => p.id);
}

/**
 * La pregunta para retomar: la que se dejó en el último cierre.
 * Deja de estar pendiente cuando se responde después de ese cierre. Si no hay
 * ninguna, sirve la pregunta abierta más reciente.
 */
export function pendiente(ix) {
  const ultima = ix.sesiones.at(-1);
  if (ultima && ix.vivas.has(ultima.siguienteId)) {
    const respondida = ix.intentos(ultima.siguienteId).some((i) => i.fecha > ultima.fin);
    if (!respondida) return ultima.siguienteId;
  }
  return abiertas(ix)[0] ?? null;
}

/**
 * "Tengo 10 minutos": primero la pendiente, luego el repaso vencido.
 * Como cada cierre deja una pregunta nueva, siempre habría pendiente y los
 * repasos nunca saldrían. Por eso, si hoy ya se estrenó una pregunta, el turno
 * es del repaso.
 */
export function elegirParaDiez(ix, hoy) {
  const porRetomar = pendiente(ix);
  const repasos = vencidas(ix, hoy);
  const yaEstrenoHoy = [...ix.vivas.keys()].some((id) => {
    const primero = ix.intentos(id)[0];
    return primero && dia(primero.fecha) === hoy;
  });
  if (porRetomar && !(yaEstrenoHoy && repasos.length)) return porRetomar;
  return repasos[0] ?? porRetomar;
}

/** Busca una pregunta viva con el mismo texto, para no duplicarla. */
export function buscarIgual(ix, texto) {
  const limpio = (t) => t.normalize('NFD').replace(/[\u0300-\u036f¿?¡!.\s]+/g, '').toLowerCase();
  const buscado = limpio(texto);
  if (!buscado) return null;
  return [...ix.vivas.values()].find((p) => limpio(p.texto) === buscado)?.id ?? null;
}
