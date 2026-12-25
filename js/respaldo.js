// Respaldo en JSON: armar, validar y combinar. Funciones puras.

// Versión 2: incluye las grabaciones de voz. Versión 3: las ideas marcadas y el segundo
// intento de cada explicación. Las copias 1 y 2 se siguen leyendo.
export const VERSION_RESPALDO = 3;
export const DIAS_ENTRE_RESPALDOS = 7;
// Ajustes propios de cada aparato: no viajan en el respaldo.
export const AJUSTES_LOCALES = ['ultimoRespaldo', 'nueva', 'carpeta', 'copiaEnCarpeta'];

export function crearRespaldo(datos, ahora = Date.now()) {
  return {
    app: 'preguntas',
    version: VERSION_RESPALDO,
    exportado: new Date(ahora).toISOString(),
    datos: {
      preguntas: datos.preguntas,
      intentos: datos.intentos,
      sesiones: datos.sesiones,
      temas: datos.temas,
      ajustes: datos.ajustes.filter((a) => !AJUSTES_LOCALES.includes(a.clave)),
      audios: datos.audios ?? [], // al final: es lo único que no se puede leer a simple vista
    },
  };
}

const esId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100;
const esFecha = (v) => Number.isFinite(v) && v > 0;
const texto = (v) => (typeof v === 'string' ? v : '');
const idONulo = (v) => (esId(v) ? v : null);
const fechaONulo = (v) => (esFecha(v) ? v : null);

// Cada lector devuelve el registro limpio, o null si no se puede rescatar.
const LECTORES = {
  preguntas: (r) => esId(r.id) && texto(r.texto).trim() && esFecha(r.creada) ? {
    id: r.id, texto: r.texto, temaId: idONulo(r.temaId), padreId: idONulo(r.padreId),
    correcta: texto(r.correcta), fuente: texto(r.fuente), origen: texto(r.origen),
    creada: r.creada, modificada: fechaONulo(r.modificada) ?? r.creada, borrada: fechaONulo(r.borrada),
  } : null,
  intentos: (r) => esId(r.id) && esId(r.preguntaId) && esFecha(r.fecha) && [1, 2, 3, 4].includes(r.calificacion) ? {
    id: r.id, preguntaId: r.preguntaId, sesionId: idONulo(r.sesionId), fecha: r.fecha,
    texto: texto(r.texto), calificacion: r.calificacion, modificada: fechaONulo(r.modificada) ?? r.fecha,
    trabas: leerTrabas(r.trabas), audios: leerListaDeAudios(r.audios),
    ideas: leerIdeas(r.ideas), segundo: leerSegundo(r.segundo),
  } : null,
  sesiones: (r) => esId(r.id) && esFecha(r.inicio) && esFecha(r.fin) ? {
    id: r.id, inicio: r.inicio, fin: r.fin, modificada: fechaONulo(r.modificada) ?? r.fin,
    preguntaIds: Array.isArray(r.preguntaIds) ? r.preguntaIds.filter(esId) : [],
    dondeQuede: texto(r.dondeQuede), siguienteId: idONulo(r.siguienteId), audios: leerListaDeAudios(r.audios),
  } : null,
  temas: (r) => esId(r.id) && texto(r.nombre).trim() ? {
    id: r.id, nombre: r.nombre, orden: Number.isFinite(r.orden) ? r.orden : 999,
    modificada: fechaONulo(r.modificada) ?? 1, borrada: fechaONulo(r.borrada),
  } : null,
  // `datos` es la grabación en base64; quien importa la vuelve a convertir en audio.
  audios: (r) => esId(r.id) && /^audio\/[\w.+-]+(;.*)?$/.test(r.tipo) && /^[A-Za-z0-9+/]+={0,2}$/.test(r.datos) && r.datos.length % 4 === 0 ? {
    id: r.id, tipo: r.tipo, datos: r.datos, segundos: segundosDe(r), modificada: fechaONulo(r.modificada) ?? 1,
  } : null,
};

const segundosDe = (r) => (Number.isFinite(r.segundos) && r.segundos > 0 ? r.segundos : 1);

function leerListaDeAudios(v) {
  return Array.isArray(v) ? v.filter((a) => a && esId(a.id)).map((a) => ({ id: a.id, segundos: segundosDe(a) })) : [];
}

function leerTrabas(v) {
  return Array.isArray(v)
    ? v.filter((t) => t && Number.isInteger(t.n)).map((t) => ({ n: t.n, nota: texto(t.nota) }))
    : [];
}

const leerIdeas = (v) => (Array.isArray(v)
  ? v.filter((i) => texto(i?.texto).trim()).map((i) => ({ texto: i.texto, dicha: i.dicha === true })) : []);

function leerSegundo(v) {
  if (!v || typeof v !== 'object') return null;
  const segundo = { texto: texto(v.texto), audios: leerListaDeAudios(v.audios) };
  return segundo.texto.trim() || segundo.audios.length ? segundo : null;
}

const CONSULTA = ['correcta', 'fuente', 'origen'];

function leerBorradores(v) {
  const limpio = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [id, b] of Object.entries(v)) {
      if (!esId(id) || !b) continue;
      const audios = leerListaDeAudios(b.audios);
      // Lo consultado solo está si se alcanzó a escribir antes de calificar.
      const consulta = Object.fromEntries(CONSULTA.filter((c) => texto(b[c])).map((c) => [c, b[c]]));
      if (texto(b.texto) || audios.length || consulta.correcta) limpio[id] = { texto: texto(b.texto), trabas: leerTrabas(b.trabas), audios, ...consulta };
    }
  }
  return limpio;
}

// Los ajustes también se revisan: un valor inesperado podría impedir que la app abra.
const AJUSTES_VALIDOS = {
  apariencia: (v) => (['oscuro', 'claro', 'sistema'].includes(v) ? v : undefined),
  letra: (v) => (['normal', 'grande', 'enorme'].includes(v) ? v : undefined),
  palabras: (v) => (typeof v === 'boolean' ? v : undefined),
  ultimoTema: (v) => (esId(v) ? v : undefined),
  momento: (v) => (v && typeof v === 'object'
    ? { cuando: texto(v.cuando), hora: /^\d\d:\d\d$/.test(v.hora) ? v.hora : '20:00' } : undefined),
  borradores: leerBorradores,
  sesionActiva: leerSesionActiva,
};

function leerSesionActiva(s) {
  if (!s || typeof s !== 'object' || !esId(s.id) || !esId(s.preguntaId) || !esFecha(s.inicio)) return undefined;
  return {
    id: s.id, inicio: s.inicio, preguntaId: s.preguntaId, finTemporizador: null,
    rev: Number.isInteger(s.rev) ? s.rev : 0,
    paso: ['responder', 'revisar', 'repetir', 'cierre'].includes(s.paso) ? s.paso : 'responder',
    texto: texto(s.texto), trabas: leerTrabas(s.trabas), audios: leerListaDeAudios(s.audios),
    correcta: texto(s.correcta), fuente: texto(s.fuente), origen: texto(s.origen),
    dichas: Array.isArray(s.dichas) ? s.dichas.filter((d) => typeof d === 'string') : [],
    segundo: texto(s.segundo), segundoAudios: leerListaDeAudios(s.segundoAudios), repetida: s.repetida === true,
    intentoId: idONulo(s.intentoId), hechas: Array.isArray(s.hechas) ? s.hechas.filter(esId) : [],
    dondeQuede: texto(s.dondeQuede), mensaje: leerListaDeAudios(s.mensaje), siguiente: typeof s.siguiente === 'string' ? s.siguiente : null,
    enlazar: s.enlazar !== false, padreSiguiente: idONulo(s.padreSiguiente),
  };
}

/**
 * Lee el texto de un archivo de respaldo.
 * Lanza un Error con mensaje claro si no sirve; omite y cuenta registros dañados.
 */
export function leerRespaldo(contenido) {
  let crudo;
  try {
    crudo = JSON.parse(contenido);
  } catch {
    throw new Error('El archivo no es un JSON válido. Elige el que descargaste desde esta aplicación.');
  }
  if (crudo?.app !== 'preguntas' || typeof crudo.datos !== 'object' || crudo.datos === null) {
    throw new Error('El archivo no es un respaldo de Preguntas.');
  }
  if (!(crudo.version <= VERSION_RESPALDO)) {
    throw new Error('El respaldo es de una versión más nueva. Actualiza la aplicación y vuelve a importarlo.');
  }
  const datos = {};
  let omitidos = 0;
  for (const [almacen, leer] of Object.entries(LECTORES)) {
    const lista = crudo.datos[almacen] ?? [];
    if (!Array.isArray(lista)) throw new Error(`El respaldo está dañado en la parte de ${almacen}.`);
    datos[almacen] = [];
    for (const r of lista) {
      const limpio = r && typeof r === 'object' ? leer(r) : null;
      if (limpio) datos[almacen].push(limpio); else omitidos++;
    }
  }
  datos.ajustes = [];
  for (const a of Array.isArray(crudo.datos.ajustes) ? crudo.datos.ajustes : []) {
    if (!a || !Object.hasOwn(AJUSTES_VALIDOS, a.clave)) continue;
    const valor = AJUSTES_VALIDOS[a.clave](a.valor);
    if (valor !== undefined) datos.ajustes.push({ clave: a.clave, valor });
  }
  return { datos, omitidos, exportado: texto(crudo.exportado) };
}

/** Une dos listas por id; si un registro está en ambas, gana el modificado más tarde. */
function unir(a, b, alChocar = (gana) => gana) {
  const mapa = new Map(a.map((r) => [r.id, r]));
  for (const r of b) {
    const otro = mapa.get(r.id);
    if (!otro) mapa.set(r.id, r);
    else mapa.set(r.id, r.modificada > otro.modificada ? alChocar(r, otro) : alChocar(otro, r));
  }
  return [...mapa.values()];
}

/**
 * Combina la copia importada con lo que ya hay, sin duplicar ni perder.
 * Repetir la misma importación no cambia nada.
 */
export function combinar(actual, nuevo) {
  const valorDe = (d, clave) => d.ajustes.find((a) => a.clave === clave)?.valor;
  const borradoresDe = (d) => valorDe(d, 'borradores') ?? {};
  const ajustes = new Map(actual.ajustes.map((a) => [a.clave, a]));
  const borradores = { ...borradoresDe(nuevo), ...borradoresDe(actual) };
  // La respuesta que estaba a medias en el otro aparato se rescata como borrador.
  const ajena = valorDe(nuevo, 'sesionActiva');
  if (ajena && !ajena.intentoId && ajena.id !== valorDe(actual, 'sesionActiva')?.id && (ajena.texto?.trim() || ajena.audios?.length)) {
    borradores[ajena.preguntaId] ??= { texto: ajena.texto, trabas: ajena.trabas, audios: ajena.audios };
  }
  if (Object.keys(borradores).length) ajustes.set('borradores', { clave: 'borradores', valor: borradores });
  return {
    // Un texto escrito en una copia no se pierde porque la otra lo tenga vacío.
    preguntas: unir(actual.preguntas, nuevo.preguntas, (gana, pierde) => ({
      ...gana,
      correcta: gana.correcta || pierde.correcta,
      fuente: gana.fuente || pierde.fuente,
      origen: gana.origen || pierde.origen,
    })),
    intentos: unir(actual.intentos, nuevo.intentos),
    sesiones: unir(actual.sesiones, nuevo.sesiones),
    temas: unir(actual.temas, nuevo.temas),
    audios: unir(actual.audios ?? [], nuevo.audios ?? []),
    ajustes: [...ajustes.values()],
  };
}

/** Cambia cuando cambia algo que valga la pena copiar. Así no se reescribe lo mismo. */
export function huella(datos) {
  return ['preguntas', 'intentos', 'sesiones', 'temas']
    .map((a) => `${datos[a].length}-${datos[a].reduce((m, r) => Math.max(m, r.modificada ?? 0), 0)}`).join('/');
}

/**
 * Cuántas preguntas, explicaciones y cierres tiene la copia que aquí no existen.
 * Si hay alguno, escribir encima los perdería. Los borrados no cuentan como
 * ausentes, porque borrar solo marca el registro.
 */
export function soloEnLaCopia(copia, datos) {
  return ['preguntas', 'intentos', 'sesiones'].reduce((suma, a) => {
    const aqui = new Set(datos[a].map((r) => r.id));
    return suma + copia[a].filter((r) => !aqui.has(r.id)).length;
  }, 0);
}
