// Resumen legible de cada pregunta para quien abra la copia sin la aplicación.
// Al importar se ignora: todo esto se vuelve a calcular del historial.

import { DOMINIOS, dominio } from './repaso.js';
import { pistaDe } from './cola.js';
import { dia } from './fechas.js';
import { cuentaDeIdeas } from './ideas.js';

export function resumir(ix) {
  const tema = new Map(ix.temas.map((t) => [t.id, t.nombre]));
  const ultima = ix.sesiones.at(-1);
  return {
    nota: 'Vista para leer. Los datos completos están en «datos».',
    dondeQuede: pistaDe(ix, ultima?.siguienteId)?.dondeQuede ?? null,
    siguientePregunta: ix.vivas.get(ultima?.siguienteId)?.texto ?? null,
    preguntas: [...ix.vivas.values()].sort((a, b) => a.creada - b.creada).map((p) => {
      const estado = ix.estados.get(p.id);
      const intentos = ix.intentos(p.id);
      return {
        pregunta: p.texto,
        tema: tema.get(p.temaId) ?? 'Sin tema',
        saleDe: ix.vivas.get(ix.padreDe.get(p.id))?.texto ?? null,
        creada: dia(p.creada),
        nivel: DOMINIOS[dominio(estado)],
        vuelve: estado?.vence ?? null,
        explicaciones: intentos.map((i) => ({
          fecha: dia(i.fecha),
          calificacion: i.calificacion,
          dije: cuentaDeIdeas(i),
          texto: i.texto,
          segundoIntento: i.segundo?.texto || null,
          meTrabe: i.trabas.map((t) => t.nota).filter(Boolean),
          grabaciones: (i.audios?.length ?? 0) + (i.segundo?.audios.length ?? 0),
        })),
      };
    }),
  };
}
