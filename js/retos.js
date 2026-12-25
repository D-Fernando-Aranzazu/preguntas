// Cada vez que una pregunta vuelve, se explica de otra manera. Variar la forma
// obliga a pensar la idea de nuevo en lugar de repetir la misma frase.

const RETOS = [
  'Esta vez, con un ejemplo que te haya pasado en el trabajo o en la casa.',
  'Esta vez, con una comparación: ¿a qué se parece?',
  'Esta vez, empieza por el porqué: ¿por qué es así y no de otra manera?',
  'Esta vez, sin usar ninguna palabra técnica.',
  'Esta vez, en tres frases como máximo.',
  'Esta vez, cuenta también de dónde viene: la palabra, la idea o el problema que resolvía.',
];

/**
 * Reto para el próximo intento. La primera vez no hay, y tampoco si la última no salió:
 * primero hay que poder explicarla de cualquier manera.
 */
export function retoPara(intentos) {
  if (!intentos.length || intentos.at(-1).calificacion <= 2) return null;
  return RETOS[(intentos.length - 1) % RETOS.length];
}
