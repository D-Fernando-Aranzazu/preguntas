// Algoritmo de repaso espaciado (SM-2 simplificado).
//
// De SM-2 se conserva la idea central: cada calificación mueve la pregunta a un
// intervalo más corto o más largo. Se simplifica el resto: en lugar de un factor
// de facilidad por tarjeta hay una escalera fija, fácil de entender y de revisar.
//
//   1 No lo sabía          → vuelve al primer escalón (1 día)
//   2 A medias             → baja un escalón
//   3 Bien                 → sube un escalón
//   4 Lo expliqué perfecto → sube dos escalones
//
// Este archivo no toca pantalla ni base de datos: solo funciones puras.

import { dia, sumarDias, diasEntre } from './fechas.js';

export const INTERVALOS = Object.freeze([1, 3, 7, 16, 35]);
const TOPE = INTERVALOS.length - 1;

export const CALIFICACIONES = Object.freeze([
  { valor: 1, nombre: 'No lo sabía' },
  { valor: 2, nombre: 'A medias' },
  { valor: 3, nombre: 'Bien' },
  { valor: 4, nombre: 'Lo expliqué perfecto' },
]);

export const DOMINIOS = Object.freeze([
  'Sin responder', 'Empezando', 'Tomando forma', 'Firme', 'Fuerte', 'Dominada',
]);

/**
 * Calcula el estado después de calificar.
 * @param {null|{nivel:number, ultimo:string, vence:string}} previo null si nunca se respondió
 * @param {1|2|3|4} calificacion
 * @param {string} hoy día AAAA-MM-DD
 */
export function siguienteEstado(previo, calificacion, hoy) {
  if (![1, 2, 3, 4].includes(calificacion)) {
    throw new RangeError(`Calificación inválida: ${calificacion}`);
  }
  const actual = previo ? previo.nivel : 0;
  let nivel;

  if (calificacion === 1) {
    nivel = 0;
  } else if (calificacion === 2) {
    nivel = Math.max(0, actual - 1);
  } else if (previo && hoy < previo.vence) {
    // Repaso adelantado: recordar algo reciente demuestra poco, así que no sube.
    nivel = actual;
  } else {
    nivel = Math.min(TOPE, actual + (calificacion === 4 ? 2 : 1));
    // Repaso tardío y acertado: el tiempo que de verdad pasó cuenta a favor.
    // Quien vuelve a los 20 días y aún lo sabe ya superó el escalón de 16.
    if (previo) {
      const pasados = diasEntre(previo.ultimo, hoy);
      const demostrado = INTERVALOS.findLastIndex((i) => i <= pasados);
      nivel = Math.max(nivel, demostrado);
    }
  }
  const intervalo = INTERVALOS[nivel];
  return { nivel, intervalo, ultimo: hoy, vence: sumarDias(hoy, intervalo) };
}

/**
 * Reconstruye el estado a partir del historial de intentos.
 * No se guarda el nivel en la base: siempre se calcula. Así, al combinar la
 * copia del celular con la del computador, el resultado es correcto por sí solo.
 * @param {{fecha:number, calificacion:number}[]} intentos
 * @param {number} hasta instante límite, para ver el pasado
 */
export function estadoDeRepaso(intentos, hasta = Infinity) {
  return intentos
    .filter((i) => i.fecha <= hasta)
    .sort((a, b) => a.fecha - b.fecha)
    .reduce((estado, i) => siguienteEstado(estado, i.calificacion, dia(i.fecha)), null);
}

export function estaVencida(estado, hoy) {
  return estado !== null && estado.vence <= hoy;
}

/** Qué pasaría con cada calificación; se muestra en los botones. */
export function previsiones(estado, hoy) {
  return CALIFICACIONES.map((c) => ({ ...c, intervalo: siguienteEstado(estado, c.valor, hoy).intervalo }));
}

/** 0 = sin responder … 5 = dominada. */
export function dominio(estado) {
  return estado === null ? 0 : estado.nivel + 1;
}
