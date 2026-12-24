// Compara textos por sus palabras importantes. No entiende el significado: solo
// señala qué términos aparecen en uno y faltan en otro, para calificarse con honestidad.

const VACIAS = new Set(`a al algo alguien algun alguna algunas alguno algunos ambos ante antes aquel aquella aquellas aquello aquellos aqui
asi aun aunque bien cada casi como con contra cosa cosas cual cuales cualquier cuando cuanto de debe deben del desde despues
donde dos e el ella ellas ello ellos en entonces entre era eran eres es esa esas ese eso esos esta estaba estaban estamos estan
estar estas este esto estos estoy fue fueron ha habia hace hacen hacer hacia han hasta hay he incluso la las le les lo los luego
mas me mediante mi mientras mis mismo misma mismos mucha muchas mucho muchos muy nada ni no nos nosotros nunca o otra otras otro otros
para pero poco por porque pues puede pueden que quien quienes se sea sean segun ser si sido siempre sin sobre solo son su sus
suele suelen tal tambien tan tanto te tener tiene tienen toda todas todo todos tras tu tus un una unas uno unos usa usan usted va van varias varios ve ver vez y ya yo
the of and to in is are was were be been it its that this these those for on with as by an at from or not but which who what when how why
can could would should will may has have had do does did you your they their them he she we our there here then than so if into about also`.split(/\s+/));

const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Reduce plurales y terminaciones comunes para que "redes" y "red" coincidan. */
function raiz(palabra) {
  let p = simple(palabra);
  if (p.length > 4) p = p.replace(/(?<=[^aeiou])es$|s$/, '');
  if (p.length > 5) p = p.replace(/(aciones|acion|amente|mente|andose|ando|iendo|ados|adas|ado|ada|idos|idas|ido|ida|aron|ieron|ar|er|ir|an|en|a|o|e)$/, '');
  return p;
}

/** Palabras con contenido: Map de raíz → como se escribió. */
export function palabrasClave(texto) {
  const claves = new Map();
  const limpio = texto.replace(/\[¿\d+\?\]/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  for (const [p] of limpio.matchAll(/[\p{L}\p{N}]+(?:[-.][\p{L}\p{N}]+)*/gu)) {
    const s = simple(p);
    const esSigla = p.length > 1 && p === p.toUpperCase() && /\p{L}/u.test(p);
    if (VACIAS.has(s) && !esSigla) continue;
    if (p.length < 4 && !esSigla && !/\d/.test(p)) continue;
    const r = raiz(p);
    if (!claves.has(r)) claves.set(r, esSigla || /^\p{Lu}.*\p{Lu}/u.test(p) ? p : p.toLowerCase());
  }
  return claves;
}

/** Palabras importantes de `referencia` que no están en `texto`, en orden de aparición. */
export function faltantes(referencia, texto) {
  const tengo = palabrasClave(texto);
  return [...palabrasClave(referencia)].filter(([r]) => !tengo.has(r)).map(([, p]) => p);
}
