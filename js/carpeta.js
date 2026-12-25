// Copia de salida en una carpeta elegida por ti (por ejemplo, una de Syncthing).
//
// Solo escribe un archivo, siempre el mismo. No borra nada, no toca los demás
// archivos de la carpeta y nunca cambia lo que la aplicación tiene guardado.
//
// En Chrome para Android el permiso dura mientras la aplicación siga abierta. Al
// abrirla de nuevo hay que renovarlo con un toque; el navegador no permite evitarlo.

import { guardar, guardarAjuste, leerAjustes, leerTodoConAudios } from './bd.js';
import { crearRespaldo, huella, leerRespaldo, soloEnLaCopia } from './respaldo.js';
import { indexar } from './cola.js';
import { resumir } from './resumen.js';
import { empacar } from './voz.js';

export const NOMBRE_COPIA = 'preguntas-copia.json';
const PERMISO = { mode: 'readwrite' };

export const puedeUsarCarpeta = () => typeof globalThis.showDirectoryPicker === 'function';

/** Abre el selector del sistema. Devuelve el resultado de la primera copia, o null si se canceló. */
export async function elegirCarpeta() {
  let carpeta;
  try {
    carpeta = await showDirectoryPicker({ id: 'copia', mode: 'readwrite', startIn: 'documents' });
  } catch (error) {
    if (error.name === 'AbortError') return null;
    return { estado: 'error', detalle: error.message };
  }
  await guardar({ ajustes: [{ clave: 'carpeta', valor: carpeta }] }, ['copiaEnCarpeta']);
  return copiar({ pedir: true, forzar: true });
}

export const olvidarCarpeta = () => guardar({}, ['carpeta', 'copiaEnCarpeta']);

/** Cómo está la copia, para mostrarlo. No escribe ni pide nada. */
export async function estadoDeCarpeta(ctx) {
  const carpeta = ctx.ajuste('carpeta');
  if (!carpeta || !puedeUsarCarpeta()) return { estado: 'sin-carpeta' };
  const ultima = ctx.ajuste('copiaEnCarpeta', {});
  const base = { nombre: carpeta.name, fecha: ultima.fecha, ajenos: ultima.ajenos };
  if (ultima.problema) return { ...base, estado: ultima.problema };
  if (!ctx.datos.preguntas.length || ultima.huella === huella(ctx.datos)) return { ...base, estado: 'al-dia' };
  const permiso = await carpeta.queryPermission(PERMISO).catch(() => 'denied');
  return { ...base, estado: permiso === 'granted' ? 'pendiente' : 'permiso' };
}

/**
 * Renueva el permiso aprovechando un toque y, si se concede, copia. Hay que llamarla
 * directamente desde el toque: el navegador solo pregunta en ese instante.
 */
export async function pedirPermiso(ctx) {
  const carpeta = ctx.ajuste('carpeta');
  if (!carpeta || !puedeUsarCarpeta()) return;
  const permiso = await carpeta.requestPermission(PERMISO).catch(() => 'denied');
  // La pregunta pudo contestarse antes o después de guardar el cierre; esto cubre ambos casos.
  if (permiso === 'granted') setTimeout(copiar, 400);
}

let turno = Promise.resolve();

/**
 * Pone al día el archivo de la carpeta. Las copias van en fila, nunca dos a la vez.
 * @param {{pedir?: boolean, forzar?: boolean, encima?: boolean, leer?: boolean}} opciones
 *   pedir: viene de un toque y puede pedir permiso. forzar: escribe aunque no haya cambios.
 *   encima: ya se confirmó reemplazar una copia con datos ajenos. leer: devuelve el archivo sin escribir.
 * @returns {Promise<{estado: string, detalle?: string, archivo?: File}>}
 */
export function copiar(opciones = {}) {
  // El permiso se pide ya, sin esperar turno, para no perder el instante del toque.
  const permitido = opciones.pedir ? permisoConToque() : null;
  const resultado = turno.then(() => intentar(opciones, permitido)).catch(async (error) => {
    console.warn('Copia en carpeta:', error);
    const { copiaEnCarpeta } = await leerAjustes(['copiaEnCarpeta']);
    await guardarAjuste('copiaEnCarpeta', { ...copiaEnCarpeta, problema: 'error' });
    return { estado: 'error', detalle: error.message };
  });
  turno = resultado.catch(() => {});
  return resultado;
}

async function permisoConToque() {
  const { carpeta } = await leerAjustes(['carpeta']);
  return carpeta ? carpeta.requestPermission(PERMISO).catch(() => 'denied') : 'denied';
}

async function intentar({ forzar, encima, leer }, permitido) {
  const { carpeta, copiaEnCarpeta: ultima = {} } = await leerAjustes(['carpeta', 'copiaEnCarpeta']);
  if (!carpeta || !puedeUsarCarpeta()) return { estado: 'sin-carpeta' };
  const permiso = permitido ? await permitido : await carpeta.queryPermission(PERMISO);
  if (permiso !== 'granted') return { estado: 'permiso' };
  if (leer) return { estado: 'leida', archivo: await (await carpeta.getFileHandle(NOMBRE_COPIA)).getFile() };

  const datos = await leerTodoConAudios();
  // Una aplicación vacía (recién instalada) jamás debe escribir sobre una copia.
  if (!datos.preguntas.length) return { estado: 'vacia' };
  const marca = huella(datos);
  if (!forzar && !encima && !ultima.problema && ultima.huella === marca) return { estado: 'al-dia' };

  if (!encima) {
    const ajenos = await contarAjenos(carpeta, datos);
    if (ajenos) {
      await guardarAjuste('copiaEnCarpeta', { ...ultima, problema: 'ajena', ajenos });
      return { estado: 'ajena' };
    }
  }

  const audios = await Promise.all(datos.audios.map(empacar));
  const { datos: contenido, ...encabezado } = crearRespaldo({ ...datos, audios });
  const texto = JSON.stringify({ ...encabezado, resumen: resumir(indexar(datos)), datos: contenido }, null, 1);
  const archivo = await carpeta.getFileHandle(NOMBRE_COPIA, { create: true });
  const salida = await archivo.createWritable();
  try {
    await salida.write(texto);
    await salida.close();
  } catch (error) {
    await salida.abort().catch(() => {});
    throw error;
  }
  // Android no garantiza escrituras completas: se comprueba antes de darla por buena.
  if ((await archivo.getFile()).size !== new Blob([texto]).size) throw new Error('el archivo quedó incompleto');

  const fecha = Date.now();
  await guardar({ ajustes: [{ clave: 'copiaEnCarpeta', valor: { fecha, huella: marca } }, { clave: 'ultimoRespaldo', valor: fecha }] });
  dispatchEvent(new Event('copia-escrita'));
  return { estado: 'al-dia' };
}

/** Registros que ya están en el archivo de la carpeta y aquí no. */
async function contarAjenos(carpeta, datos) {
  let texto;
  try {
    texto = await (await (await carpeta.getFileHandle(NOMBRE_COPIA)).getFile()).text();
  } catch (error) {
    if (error.name === 'NotFoundError') return 0;
    throw error;
  }
  try {
    JSON.parse(texto);
  } catch {
    return 0; // Una copia a medio escribir no se puede leer; se rehace completa.
  }
  // Si se lee pero no se entiende (por ejemplo, la escribió una versión más nueva en otro
  // aparato), el error detiene la copia: escribir encima perdería lo que trae.
  return soloEnLaCopia(leerRespaldo(texto).datos, datos);
}
