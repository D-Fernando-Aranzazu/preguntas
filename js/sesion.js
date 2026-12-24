// La sesión de estudio: responder → revisar → cerrar.
// Se guarda a cada paso, así que cerrar la app a mitad de frase no pierde nada.

import { guardar, guardarAjuste, nuevoId } from './bd.js';
import { buscarIgual, pendiente } from './cola.js';
import { guardarYa } from './dom.js';

export const MINUTOS = 10;

export const persistir = (s) => guardarAjuste('sesionActiva', s);

/** ¿Hay una respuesta, escrita o hablada? */
export const hayRespuesta = (s) => Boolean(s.texto.trim() || s.audios?.length);

const sinNada = (s) => !hayRespuesta(s) && !s.trabas.length && !s.hechas.length;

const borradorDe = (s) => ({ texto: s.texto, trabas: s.trabas, audios: s.audios ?? [] });

/** Empieza (o continúa) una sesión con la pregunta indicada. */
export async function empezar(ctx, preguntaId, { diez = false } = {}) {
  await guardarYa();
  let s = ctx.sesion;
  // Un cierre pendiente va primero: es lo que hace fácil la próxima vuelta.
  if (s?.paso === 'cierre') return;

  const cambios = [];
  if (!s || s.preguntaId !== preguntaId) {
    const borradores = { ...ctx.ajuste('borradores', {}) };
    if (s && hayRespuesta(s)) borradores[s.preguntaId] = borradorDe(s);
    const previo = borradores[preguntaId];
    delete borradores[preguntaId];
    cambios.push({ clave: 'borradores', valor: borradores });
    s = {
      id: s?.id ?? nuevoId(),
      inicio: s?.inicio ?? Date.now(),
      hechas: s?.hechas ?? [],
      finTemporizador: s?.finTemporizador ?? null,
      preguntaId,
      paso: 'responder',
      texto: previo?.texto ?? '',
      trabas: previo?.trabas ?? [],
      audios: previo?.audios ?? [],
      correcta: '', fuente: '', origen: '',
      intentoId: null,
      dondeQuede: s?.dondeQuede ?? '', siguiente: null, enlazar: true,
    };
  }
  if (diez) s.finTemporizador = Date.now() + MINUTOS * 60000;
  else if (s.finTemporizador < Date.now()) s.finTemporizador = null;
  await guardar({ ajustes: [...cambios, { clave: 'sesionActiva', valor: s }] });
}

/** De responder a revisar. Recién aquí se cargan la respuesta correcta y las notas guardadas. */
export async function pasarARevisar(ctx, s) {
  await guardarYa();
  const p = ctx.ix.vivas.get(s.preguntaId);
  if (!s.correcta && !s.fuente && !s.origen) {
    Object.assign(s, { correcta: p.correcta, fuente: p.fuente, origen: p.origen });
  }
  s.paso = 'revisar';
  await persistir(s);
}

export async function cambiarPaso(s, paso) {
  await guardarYa();
  s.paso = paso;
  await persistir(s);
}

/** Guarda la explicación con su calificación y pasa al cierre. */
export async function calificar(ctx, s, calificacion) {
  await guardarYa();
  const ahora = Date.now();
  const p = ctx.ix.vivas.get(s.preguntaId);
  const previo = ctx.ix.intentos(p.id).find((i) => i.id === s.intentoId);
  const intento = {
    id: previo?.id ?? nuevoId(),
    preguntaId: p.id,
    sesionId: s.id,
    fecha: previo?.fecha ?? ahora,
    texto: s.texto,
    trabas: s.trabas,
    audios: s.audios ?? [],
    calificacion,
    modificada: ahora,
  };
  s.intentoId = intento.id;
  s.paso = 'cierre';
  if (!s.hechas.includes(p.id)) s.hechas.push(p.id);
  await guardar({
    intentos: [intento],
    preguntas: [{ ...p, correcta: s.correcta.trim(), fuente: s.fuente.trim(), origen: s.origen.trim(), modificada: ahora }],
    ajustes: [{ clave: 'sesionActiva', valor: s }],
  });
}

/** "Parar aquí": con algo escrito lleva al cierre; sin nada, simplemente sale. */
export async function parar(s) {
  await guardarYa();
  if (sinNada(s)) {
    await guardar({}, ['sesionActiva']);
    return false;
  }
  s.paso = 'cierre';
  await persistir(s);
  return true;
}

/** Texto inicial de "Siguiente pregunta": lo que quedó abierto, si algo quedó. */
export function siguientePropuesta(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  if (p && !s.intentoId && !ctx.ix.estados.get(p.id)) return p.texto;
  const id = pendiente(ctx.ix);
  // Solo se propone la que ya estaba de siguiente; las demás abiertas van como sugerencia.
  const ultima = ctx.ix.sesiones.at(-1);
  return id && ultima?.siguienteId === id ? ctx.ix.vivas.get(id).texto : '';
}

/** Cierra la sesión y crea la siguiente pregunta, todo en una sola escritura. */
export async function cerrar(ctx, s) {
  await guardarYa();
  const ahora = Date.now();
  const cambios = { sesiones: [], preguntas: [], ajustes: [] };
  const actual = ctx.ix.vivas.get(s.preguntaId);
  let siguienteId = buscarIgual(ctx.ix, s.siguiente);
  if (!siguienteId) {
    siguienteId = nuevoId();
    cambios.preguntas.push({
      id: siguienteId, texto: s.siguiente.trim(), temaId: actual?.temaId ?? null,
      padreId: s.enlazar && actual ? actual.id : null,
      correcta: '', fuente: '', origen: '', creada: ahora, modificada: ahora, borrada: null,
    });
  }
  // Si se paró antes de calificar, lo escrito queda como borrador de esa pregunta.
  if (!s.intentoId && hayRespuesta(s)) {
    cambios.ajustes.push({
      clave: 'borradores',
      valor: { ...ctx.ajuste('borradores', {}), [s.preguntaId]: borradorDe(s) },
    });
  }
  cambios.sesiones.push({
    id: s.id, inicio: s.inicio, fin: ahora, modificada: ahora, preguntaIds: s.hechas,
    dondeQuede: s.dondeQuede.trim(), siguienteId,
  });
  await guardar(cambios, ['sesionActiva']);
}
