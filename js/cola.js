// Decide qué pregunta sigue. Funciones puras sobre los datos ya leídos.

import { dia, diasEntre } from './fechas.js';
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

/** Repasos vencidos, el que más lleva esperando primero: así ninguno se queda atrás. */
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
 * La última pista («Dónde quedé») que se dejó para retomar esa pregunta. Una sesión de
 * repaso puede cerrar sin escribir otra, así que se busca hacia atrás mientras la
 * siguiente siga siendo la misma.
 */
export function pistaDe(ix, id) {
  for (const s of [...ix.sesiones].reverse()) {
    if (s.siguienteId !== id) return null;
    if (s.dondeQuede || s.audios?.length) return s;
  }
  return null;
}

const REPASOS_SEGUIDOS = 5;
const POCOS = 6;
export const DIAS_DE_AUSENCIA = 3;

/**
 * "Tengo 10 minutos": el repaso vencido y, si no hay, la pendiente.
 *
 * Al volver de una ausencia, el primero es el menos atrasado para su intervalo: el que
 * más probablemente todavía se recuerda. Regresar cuesta, y empezar fallando costaría
 * más. Solo el primero: servir siempre los fáciles dejaría los viejos esperando sin fin.
 *
 * Dos excepciones evitan que lo nuevo deje de salir:
 * - no sirve dos veces seguidas la misma si no salió: volvería todos los días y taparía el resto;
 * - tras cinco repasos seguidos toca la pendiente; tras diez, si hay muchos esperando.
 *   Sin ese segundo límite, quien olvida mucho pasaría meses sin una pregunta nueva.
 */
export function elegirParaDiez(ix, hoy) {
  const porRetomar = pendiente(ix);
  const repasos = vencidas(ix, hoy);
  if (!repasos.length) return porRetomar;

  const historia = [...ix.vivas.keys()]
    .flatMap((id) => ix.intentos(id).map((i, n) => ({ id, fecha: i.fecha, repaso: n > 0, salio: i.calificacion >= 3 })))
    .sort((a, b) => a.fecha - b.fecha);
  const seguidos = historia.length - 1 - historia.findLastIndex((i) => !i.repaso);
  if (porRetomar && seguidos >= (repasos.length <= POCOS ? REPASOS_SEGUIDOS : 2 * REPASOS_SEGUIDOS)) return porRetomar;

  const ultima = historia.at(-1);
  const otraVez = ultima.repaso && !ultima.salio ? ultima.id : null;
  const cola = repasos.filter((id) => id !== otraVez);
  if (cola.length && diasEntre(dia(ultima.fecha), hoy) >= DIAS_DE_AUSENCIA) {
    const atraso = (id) => { const e = ix.estados.get(id); return diasEntre(e.ultimo, hoy) / e.intervalo; };
    return cola.reduce((mejor, id) => (atraso(id) < atraso(mejor) ? id : mejor));
  }
  return cola[0] ?? porRetomar ?? repasos[0];
}

/** Busca una pregunta viva con el mismo texto, para no duplicarla. */
export function buscarIgual(ix, texto) {
  const limpio = (t) => t.normalize('NFD').replace(/[\u0300-\u036f¿?¡!.\s]+/g, '').toLowerCase();
  const buscado = limpio(texto);
  if (!buscado) return null;
  return [...ix.vivas.values()].find((p) => limpio(p.texto) === buscado)?.id ?? null;
}
