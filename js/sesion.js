// La sesión de estudio: responder → revisar → (repetir) → cerrar.
// Se guarda a cada paso, así que cerrar la app a mitad de frase no pierde nada.

import { guardar, guardarSi, limpiarAudios, nuevoId } from './bd.js';
import { buscarIgual, pendiente } from './cola.js';
import { guardarYa } from './dom.js';
import { porqueAbierto } from './porques.js';

export const MINUTOS = 10;
const UN_DIA = 86400000;

/** La misma sesión siguió en otra ventana: escribir ahora pisaría lo que se hizo allá. */
export class SiguioEnOtraVentana extends Error {
  constructor() {
    super('Esta sesión siguió en otra ventana. Lo que ves aquí ya no se guarda.');
    this.name = 'SiguioEnOtraVentana';
  }
}

/** `rev` sube con cada escritura; si la guardada va adelante, alguien más escribió. */
const sigue = (s) => (v) => v.id === s.id && v.preguntaId === s.preguntaId && (v.rev ?? 0) <= (s.rev ?? 0);

/**
 * Escribe la sesión con `nuevo` encima, junto con otros registros: todo o nada. La sesión
 * en memoria solo cambia si se guardó; así un disco lleno no la deja en un paso falso.
 */
async function escribir(s, nuevo = {}, { cambios = {}, cerrar: termina = false } = {}) {
  const escrito = await guardarSi('sesionActiva', sigue(s), Object.keys(cambios), () => {
    s.rev = (s.rev ?? 0) + 1;
    const sesion = termina ? [] : [{ clave: 'sesionActiva', valor: { ...s, ...nuevo } }];
    return { ...cambios, ajustes: [...(cambios.ajustes ?? []), ...sesion] };
  }, termina ? ['sesionActiva'] : []);
  if (escrito) Object.assign(s, nuevo);
  return escrito;
}

async function avanzar(...cosas) {
  if (!await escribir(...cosas)) throw new SiguioEnOtraVentana();
}

/**
 * Guarda el avance. Si mientras tanto la sesión se cerró o cambió de pregunta, no escribe:
 * un autoguardado tardío no debe revivirla ni pisar la nueva.
 */
export const persistir = (s) => escribir(s);

/** ¿Hay una respuesta, escrita o hablada? */
export const hayRespuesta = (s) => Boolean(s.texto.trim() || s.audios?.length);

/** ¿Hay algo empezado? Abrir una pregunta y salir sin escribir no cuenta. */
export const hayAvance = (s) => Boolean(s && (s.paso !== 'responder' || hayRespuesta(s)));

/** Con la calificación puesta ya solo falta cerrar: la aplicación vuelve ahí. */
export const faltaCerrar = (s) => s?.paso === 'repetir' || s?.paso === 'cierre';

/** Lo que se guarda de una respuesta sin calificar; null si no hay nada que guardar. */
function borradorDe(s, p) {
  const consulta = {};
  for (const c of ['correcta', 'fuente', 'origen']) if (s[c]?.trim() && s[c] !== p?.[c]) consulta[c] = s[c];
  if (!hayRespuesta(s) && !consulta.correcta) return null;
  return { texto: s.texto, trabas: s.trabas, audios: s.audios ?? [], ...consulta };
}

/** Empieza (o continúa) una sesión con la pregunta indicada. */
export async function empezar(ctx, preguntaId, { diez = false } = {}) {
  await guardarYa();
  let s = ctx.sesion;
  // Un cierre pendiente va primero: es lo que hace fácil la próxima vuelta.
  if (faltaCerrar(s)) return;

  const cambios = [];
  if (!s || s.preguntaId !== preguntaId) {
    const borradores = { ...ctx.ajuste('borradores', {}) };
    const suyo = s && borradorDe(s, ctx.ix.vivas.get(s.preguntaId));
    if (suyo) borradores[s.preguntaId] = suyo;
    const previo = borradores[preguntaId];
    delete borradores[preguntaId];
    cambios.push({ clave: 'borradores', valor: borradores });
    s = {
      id: s?.id ?? nuevoId(),
      rev: s?.rev ?? 0,
      inicio: s?.inicio ?? Date.now(),
      hechas: s?.hechas ?? [],
      finTemporizador: s?.finTemporizador ?? null,
      preguntaId,
      paso: 'responder',
      texto: previo?.texto ?? '',
      trabas: previo?.trabas ?? [],
      audios: previo?.audios ?? [],
      correcta: previo?.correcta ?? '', fuente: previo?.fuente ?? '', origen: previo?.origen ?? '',
      dichas: [], // ideas de la respuesta correcta que marcó
      segundo: '', segundoAudios: [], repetida: false,
      intentoId: null,
      dondeQuede: s?.dondeQuede ?? '', mensaje: s?.mensaje ?? [],
      siguiente: s?.siguiente ?? null, enlazar: s?.enlazar ?? true, padreSiguiente: s?.padreSiguiente ?? null,
    };
  }
  if (diez) s.finTemporizador = Date.now() + MINUTOS * 60000;
  else if (s.finTemporizador < Date.now()) s.finTemporizador = null;
  s.rev = (s.rev ?? 0) + 1;
  await guardar({ ajustes: [...cambios, { clave: 'sesionActiva', valor: s }] });
}

/** De responder a revisar. Recién aquí se cargan la respuesta correcta y las notas guardadas. */
export async function pasarARevisar(ctx, s) {
  await guardarYa();
  const p = ctx.ix.vivas.get(s.preguntaId);
  await avanzar(s, { paso: 'revisar', correcta: s.correcta || p.correcta, fuente: s.fuente || p.fuente, origen: s.origen || p.origen });
}

export async function cambiarPaso(s, paso) {
  await guardarYa();
  await avanzar(s, { paso });
}

/**
 * Guarda la explicación con su calificación. Si no salió y hay respuesta con qué
 * comparar, sigue el segundo intento; si no, el cierre.
 * @param {{texto: string, dicha: boolean}[]} ideas
 */
export async function calificar(ctx, s, calificacion, ideas) {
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
    ideas: ideas.map(({ texto, dicha }) => ({ texto: texto.length > 200 ? `${texto.slice(0, 199)}…` : texto, dicha })),
    segundo: previo?.segundo ?? null,
    modificada: ahora,
  };
  await avanzar(s, {
    intentoId: intento.id,
    paso: calificacion <= 2 && s.correcta.trim() && !s.repetida ? 'repetir' : 'cierre',
    hechas: s.hechas.includes(p.id) ? s.hechas : [...s.hechas, p.id],
  }, {
    cambios: {
      intentos: [intento],
      preguntas: [{ ...p, correcta: s.correcta.trim(), fuente: s.fuente.trim(), origen: s.origen.trim(), modificada: ahora }],
    },
  });
}

/**
 * Guarda el segundo intento, si lo hubo, dentro del primero. La calificación y la fecha de
 * repaso no cambian: recordar lo recién leído todavía no demuestra nada.
 */
export async function terminarSegundo(ctx, s) {
  await guardarYa();
  const intento = ctx.ix.intentos(s.preguntaId).find((i) => i.id === s.intentoId);
  const audios = s.segundoAudios ?? [];
  const segundo = s.segundo?.trim() || audios.length ? { texto: s.segundo ?? '', audios } : null;
  await avanzar(s, { paso: 'cierre', repetida: true }, {
    cambios: { intentos: intento ? [{ ...intento, segundo, modificada: Date.now() }] : [] },
  });
}

/** "Parar aquí": con algo escrito lleva al cierre; sin nada, simplemente sale. */
export async function parar(ctx, s) {
  await guardarYa();
  if (!borradorDe(s, ctx.ix.vivas.get(s.preguntaId)) && !s.trabas.length && !s.hechas.length) {
    await avanzar(s, {}, { cerrar: true });
    return false;
  }
  // Una sesión de una versión anterior puede volver aquí ya calificada: lo que se haya
  // cambiado en la respuesta va a su explicación, no se pierde.
  const intento = s.intentoId && ctx.ix.intentos(s.preguntaId).find((i) => i.id === s.intentoId);
  await avanzar(s, { paso: 'cierre' }, {
    cambios: intento ? { intentos: [{ ...intento, texto: s.texto, trabas: s.trabas, audios: s.audios ?? [], modificada: Date.now() }] } : {},
  });
  return true;
}

/** Texto inicial de "Siguiente pregunta": lo que quedó abierto, si algo quedó. */
export function siguientePropuesta(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  if (p && !s.intentoId && !ctx.ix.estados.get(p.id)) return p.texto;
  const id = pendiente(ctx.ix);
  // Se propone la que ya estaba de siguiente. Si no hay, el porqué que quedó sin
  // responder. Las demás abiertas van como sugerencia.
  const ultima = ctx.ix.sesiones.at(-1);
  if (id && ultima?.siguienteId === id) return ctx.ix.vivas.get(id).texto;
  return porqueAbierto(s.texto) ?? '';
}

/**
 * Pasa a otra pregunta dentro de la misma sesión: el cierre se hace una sola vez, al
 * final. La siguiente pregunta que ya se había escrito y su origen se conservan.
 */
export async function seguirCon(ctx, s, preguntaId) {
  await guardarYa();
  const escrita = s.siguiente?.trim() && !buscarIgual(ctx.ix, s.siguiente);
  const sesion = {
    ...s, paso: 'responder', texto: '', audios: [], trabas: [], correcta: '', fuente: '', origen: '',
    siguiente: escrita ? s.siguiente : null,
    padreSiguiente: escrita ? s.padreSiguiente ?? s.preguntaId : null,
  };
  await empezar({ ...ctx, sesion }, preguntaId);
}

/** Cierra la sesión y crea la siguiente pregunta, todo en una sola escritura. */
export async function cerrar(ctx, s) {
  await guardarYa();
  const ahora = Date.now();
  const cambios = { sesiones: [], preguntas: [], ajustes: [] };
  const actual = ctx.ix.vivas.get(s.preguntaId);
  const padre = ctx.ix.vivas.get(s.padreSiguiente) ?? actual;
  let siguienteId = buscarIgual(ctx.ix, s.siguiente);
  if (!siguienteId) {
    siguienteId = nuevoId();
    cambios.preguntas.push({
      id: siguienteId, texto: s.siguiente.trim(), temaId: padre?.temaId ?? null,
      padreId: s.enlazar && padre ? padre.id : null,
      correcta: '', fuente: '', origen: '', creada: ahora, modificada: ahora, borrada: null,
    });
  }
  // Si se paró antes de calificar, lo escrito queda como borrador de esa pregunta.
  const borrador = !s.intentoId && borradorDe(s, actual);
  if (borrador) {
    cambios.ajustes.push({ clave: 'borradores', valor: { ...ctx.ajuste('borradores', {}), [s.preguntaId]: borrador } });
  }
  cambios.sesiones.push({
    id: s.id, inicio: s.inicio, fin: ahora, modificada: ahora, preguntaIds: s.hechas,
    dondeQuede: s.dondeQuede.trim(), siguienteId, audios: s.mensaje ?? [],
  });
  await avanzar(s, {}, { cambios, cerrar: true });
  limpiarAudios(ahora - UN_DIA).catch((error) => console.warn('Grabaciones sin dueño:', error));
}
