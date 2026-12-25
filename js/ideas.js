// Parte la respuesta correcta en ideas para calificarse con algo a la vista. No entiende
// lo que dice: solo separa viñetas, líneas y oraciones. Quien marca es la persona.

export const MAX_IDEAS = 7;

const VINETA = /^(?:[-*•·–—▪◦‣]|\d{1,2}[.)]|[a-z]\))\s+/i;
// Después de estas, un punto no termina la oración: «p. ej.», «Dr. Pérez», «núm. 5».
const ABREVIATURAS = new Set(['p', 'ej', 'sr', 'sra', 'dr', 'dra', 'ing', 'lic', 'núm', 'num', 'vs', 'cap', 'art', 'fig', 'pág', 'pag', 'aprox', 'ee', 'uu', 'e.g', 'i.e']);

const palabras = (t) => t.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;

/** Junta los renglones en bloques: cada viñeta o línea es uno; una frase cortada por el pegado se une. */
function bloques(texto) {
  const lista = [];
  let anterior = ''; // renglón de arriba, vacío si hubo un espacio
  for (const cruda of texto.replace(/\r/g, '').replace(/\[\d+\]/g, '').split('\n')) {
    const linea = cruda.trim();
    if (!linea) { anterior = ''; continue; }
    const vineta = VINETA.test(linea);
    const limpia = linea.replace(VINETA, '');
    const previo = lista.at(-1);
    // Un renglón largo que sigue en minúscula es una frase partida; uno corto, una lista.
    if (anterior.length >= 40 && !vineta && !/[.!?:;]$/.test(anterior) && /^[\p{Ll}\p{N}(]/u.test(limpia)) previo.texto += ` ${limpia}`;
    else lista.push({ texto: limpia, vineta });
    anterior = linea;
  }
  // Un título («Causas:») anuncia lo que sigue; no es una idea. Un enlace tampoco.
  return lista.filter((b, n) => /[\p{L}\p{N}]/u.test(b.texto) && !/^https?:\/\/\S+$/.test(b.texto)
    && !(n < lista.length - 1 && (/:$/.test(b.texto) || /^#+\s/.test(b.texto))));
}

function oraciones(texto) {
  const partes = [];
  let desde = 0;
  for (const corte of texto.matchAll(/(?:[.!?…]+["»”')\]]*\s+(?=[¿¡"«“(]*[\p{Lu}\p{N}¿¡])|;\s+)/gu)) {
    const antes = texto.slice(desde, corte.index).match(/[^\s(«"]+$/u)?.[0].toLowerCase() ?? '';
    const inicial = /^\p{L}$/u.test(antes); // «J. Postel»
    if (corte[0][0] === '.' && (inicial || ABREVIATURAS.has(antes))) continue;
    const fin = corte.index + corte[0].length;
    partes.push(texto.slice(desde, fin).trim().replace(/;$/, ''));
    desde = fin;
  }
  partes.push(texto.slice(desde).trim());
  // «No.» no es una idea aparte y una pregunta corta tampoco: van con lo que sigue.
  return partes.filter(Boolean).reduce((lista, parte) => {
    const previa = lista.at(-1);
    const enganchada = previa !== undefined && (palabras(previa) < 2 || (/\?$/.test(previa) && palabras(previa) < 5));
    if (enganchada || (previa !== undefined && palabras(parte) < 2)) lista[lista.length - 1] = `${previa} ${parte}`;
    else lista.push(parte);
    return lista;
  }, []);
}

/**
 * Las ideas de una respuesta, en orden y sin repetir. Una respuesta larguísima no se
 * vuelve una lista interminable: se agrupa por párrafos o en tramos, hasta MAX_IDEAS.
 * @returns {string[]}
 */
export function partirEnIdeas(texto) {
  const partes = bloques(texto);
  const sinRepetir = (lista) => [...new Set(lista)];
  const todas = sinRepetir(partes.flatMap((b) => (b.vineta ? [b.texto] : oraciones(b.texto))));
  if (todas.length <= MAX_IDEAS) return todas;
  const parrafos = sinRepetir(partes.map((b) => b.texto));
  if (parrafos.length > 1 && parrafos.length <= MAX_IDEAS) return parrafos;
  const corte = (n) => Math.round((n * todas.length) / MAX_IDEAS);
  const unir = (lista) => lista.map((t, n) => (n < lista.length - 1 && /[\p{L}\p{N}]$/u.test(t) ? `${t};` : t)).join(' ');
  return Array.from({ length: MAX_IDEAS }, (_, n) => unir(todas.slice(corte(n), corte(n + 1))));
}

/** Al editar la respuesta, lo ya marcado se conserva: por su texto o, si solo cambió la redacción, por su lugar. */
export function conservarMarcas(antes, dichas, ahora) {
  return ahora.filter((idea, n) => dichas.includes(idea)
    || (antes.length === ahora.length && !ahora.includes(antes[n]) && dichas.includes(antes[n])));
}

/**
 * Hasta qué calificación se sostiene lo que se dijo, cuál se sugiere y por qué.
 * @param {{total: number, dichas: number, respondio: boolean}} cuenta
 * @returns {{tope: 1|2|3|4, sugerida: number|null, motivo: string}}
 */
export function medir({ total, dichas, respondio }) {
  if (!respondio) return { tope: 1, sugerida: 1, motivo: 'No dejaste ninguna explicación. Si la sabías, vuelve a tu respuesta.' };
  if (!total) return { tope: 3, sugerida: null, motivo: 'Sin una respuesta correcta con qué comparar, lo más alto es «Bien». Pégala arriba para medirte.' };
  if (dichas === total) return { tope: 4, sugerida: 4, motivo: total === 1 ? 'Dijiste la idea completa.' : `Dijiste las ${total} ideas.` };
  if (!dichas) return { tope: 2, sugerida: null, motivo: 'Marca arriba lo que sí dijiste. Sin ninguna idea, lo más alto es «A medias».' };
  const llevas = `Dijiste ${dichas} de ${total} ideas.`;
  if (dichas * 2 < total) return { tope: 2, sugerida: 2, motivo: `${llevas} «Bien» pide al menos ${Math.ceil(total / 2)}.` };
  return { tope: 3, sugerida: 3, motivo: `${llevas} «Perfecto» es con todas.` };
}

/** «3 de 5 ideas», o null si esa vez no hubo con qué comparar. */
export function cuentaDeIdeas(intento) {
  const ideas = intento?.ideas ?? [];
  return ideas.length ? `${ideas.filter((i) => i.dicha).length} de ${ideas.length} ${ideas.length === 1 ? 'idea' : 'ideas'}` : null;
}
