// «¿Y por qué?»: bajar un nivel más en una explicación.
//
// Creemos entender las cosas hasta que alguien pregunta por qué dos o tres veces
// seguidas. Donde se acaban las respuestas está lo que de verdad falta aprender, así
// que ese punto se propone como la siguiente pregunta.
//
// Los niveles viven dentro del mismo texto, separados por una línea con la frase. Se
// pueden editar como cualquier otra cosa y se leen bien en la copia o en Obsidian.

export const PORQUE = '¿Y por qué?';

/** Parte una explicación en sus niveles. El primero es la respuesta; los demás, cada porqué. */
export function niveles(texto) {
  return texto.split(/^[ \t]*¿Y por qué\?[ \t]*$/m).map((t) => t.trim());
}

/** Cuántos porqués seguidos se respondieron. */
export function profundidad(texto) {
  return niveles(texto).slice(1).filter(Boolean).length;
}

/** Agrega un nivel al final. Si el último sigue vacío, no apila otro. */
export function cavar(texto) {
  if (niveles(texto).at(-1) === '') return texto.trim() ? `${texto.trimEnd()}\n` : texto;
  return `${texto.trimEnd()}\n\n${PORQUE}\n`;
}

const INICIOS = /^(?:(?:pues|bueno|entonces|es que|eso es|eso pasa|esto pasa|pasa|así)\s+)?(?:porque|por que|ya que|debido a que|puesto que|dado que|es que|pues|entonces|y)\s+/i;

/** Convierte la última frase que sí se supo explicar en la pregunta que sigue. */
export function formular(texto) {
  const limpio = texto.replace(/ ?\[¿\d+\?\] ?/g, ' ').replace(/\s+/g, ' ').trim();
  const pregunta = limpio.match(/¿[^?¿]+\?(?=[^?]*$)/);
  if (pregunta) return pregunta[0];
  let frase = limpio.split(/[.!;:]+(?:\s|$)/).map((f) => f.trim()).filter(Boolean).at(-1) ?? '';
  frase = frase.replace(INICIOS, '').replace(/[\s,.;:]+$/, '');
  if (frase.length > 120) frase = frase.split(/,\s+/).at(-1).replace(INICIOS, '');
  if (frase.length > 120) frase = frase.slice(0, 120).replace(/\s+\S*$/, '');
  if (!/\p{L}/u.test(frase)) return null;
  // Minúscula inicial, salvo siglas (ARP) o nombres con mayúscula interna (WiFi).
  const primera = frase.split(' ')[0];
  if (!/\p{Lu}.*\p{Lu}/u.test(primera)) frase = frase[0].toLowerCase() + frase.slice(1);
  return `¿Por qué ${frase}?`;
}

/** Si se pidió un porqué y quedó sin responder, la pregunta que resulta de ahí. */
export function porqueAbierto(texto) {
  const lista = niveles(texto);
  if (lista.length < 2 || lista.at(-1) !== '') return null;
  return formular(lista.slice(0, -1).filter(Boolean).at(-1) ?? '');
}
