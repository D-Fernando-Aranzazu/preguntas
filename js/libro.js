// El libro: lo que has explicado, puesto en orden de lectura. Cada raíz del árbol
// es un capítulo y las preguntas que salieron de ella van detrás.

import { fechaLarga, dia } from './fechas.js';
import { PORQUE, niveles } from './porques.js';

export function armarLibro(ix) {
  const raices = [...ix.vivas.values()].filter((p) => !ix.padreDe.get(p.id)).sort((a, b) => a.creada - b.creada);
  return raices.map((raiz) => {
    const entradas = [];
    const pila = [raiz.id];
    while (pila.length) {
      const id = pila.pop();
      const mejor = mejorExplicacion(ix.intentos(id));
      if (mejor) entradas.push({ p: ix.vivas.get(id), ...mejor });
      pila.push(...[...ix.hijos(id)].reverse());
    }
    return { raiz, entradas };
  }).filter((c) => c.entradas.length);
}

/**
 * La explicación que vale la pena leer: la última que salió bien o el último segundo
 * intento, lo más reciente de los dos. Si no hay ninguna, la última que diga algo: un
 * "todavía no lo sé" no borra la anterior.
 * @returns {{intento: object, recienLeida: boolean}|null}
 */
export function mejorExplicacion(intentos) {
  const conAlgo = (x) => Boolean(x?.texto.trim() || x?.audios?.length);
  for (const i of [...intentos].reverse()) {
    if (i.calificacion >= 3 && conAlgo(i)) return { intento: i, recienLeida: false };
    if (conAlgo(i.segundo)) return { intento: { fecha: i.fecha, trabas: [], ...i.segundo }, recienLeida: true };
  }
  const ultima = intentos.filter(conAlgo).at(-1);
  return ultima ? { intento: ultima, recienLeida: false } : null;
}

export const sinMarcas = (texto) => texto.replace(/ ?\[¿\d+\?\] ?/g, ' ').replace(/ +([,.;:])/g, '$1').trim();

/** Markdown legible en cualquier editor (Obsidian incluido). */
export function aMarkdown(capitulos, nombreTema, hoy) {
  const linea = (t) => t.replace(/\s+/g, ' ').trim();
  const cita = (t) => t.trim().split('\n').map((l) => `> ${l}`).join('\n');
  const partes = ['# Mi libro de preguntas', '', `Hasta el ${fechaLarga(hoy, hoy)}.`, ''];
  for (const { raiz, entradas } of capitulos) {
    partes.push(`## ${linea(raiz.texto)}`, '', `Tema: ${nombreTema(raiz.temaId)}`, '');
    for (const { p, intento, recienLeida } of entradas) {
      if (p !== raiz) partes.push(`### ${linea(p.texto)}`, '');
      const [respuesta, ...porques] = niveles(sinMarcas(intento.texto));
      partes.push(respuesta || '(Explicada en voz.)', '');
      for (const q of porques.filter(Boolean)) partes.push(`*${PORQUE}*`, '', q, '');
      if (p.correcta) partes.push('**Respuesta correcta**', '', cita(p.correcta), '');
      if (p.origen) partes.push(`**De dónde viene:** ${linea(p.origen)}`, '');
      if (p.fuente) partes.push(`**Fuente:** ${linea(p.fuente)}`, '');
      partes.push(`*Explicada el ${fechaLarga(dia(intento.fecha), hoy)}${recienLeida ? ', recién leída la respuesta' : ''}.*`, '');
    }
  }
  return partes.join('\n');
}
