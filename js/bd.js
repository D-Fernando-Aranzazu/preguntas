// Acceso a IndexedDB. Todo lo que se guarda pasa por aquí.

const NOMBRE = 'preguntas';
// Versión 2: agrega `audios`. Subir de versión nunca borra lo que ya hay.
const VERSION = 2;
export const ALMACENES = ['preguntas', 'intentos', 'sesiones', 'temas', 'ajustes'];

const TEMAS_INICIALES = ['Redes', 'Ciberseguridad', 'Inglés', 'Filosofía', 'Soporte'];

let conexion = null;

function abrir() {
  conexion ??= new Promise((cumplir, fallar) => {
    const solicitud = indexedDB.open(NOMBRE, VERSION);
    solicitud.onupgradeneeded = (e) => {
      const bd = solicitud.result;
      if (e.oldVersion < 2) bd.createObjectStore('audios', { keyPath: 'id' });
      if (e.oldVersion >= 1) return;
      for (const a of ['preguntas', 'intentos', 'sesiones', 'temas']) bd.createObjectStore(a, { keyPath: 'id' });
      bd.createObjectStore('ajustes', { keyPath: 'clave' });
      // Copia automática previa a una importación, para poder deshacerla.
      bd.createObjectStore('seguridad', { keyPath: 'clave' });
      const temas = solicitud.transaction.objectStore('temas');
      // Identificadores fijos: al combinar celular y computador no se duplican.
      TEMAS_INICIALES.forEach((nombre, orden) => temas.put({
        id: `tema-${orden}`, nombre, orden, modificada: 1, borrada: null,
      }));
    };
    solicitud.onsuccess = () => {
      const bd = solicitud.result;
      bd.onversionchange = () => { bd.close(); conexion = null; };
      bd.onclose = () => { conexion = null; };
      cumplir(bd);
    };
    solicitud.onerror = () => { conexion = null; fallar(solicitud.error); };
  });
  return conexion;
}

/** Ejecuta `trabajo` en una transacción; se cumple solo cuando quedó escrita. */
async function transaccion(almacenes, modo, trabajo) {
  const bd = await abrir();
  return new Promise((cumplir, fallar) => {
    const tx = bd.transaction(almacenes, modo, { durability: 'strict' });
    let resultado;
    tx.oncomplete = () => cumplir(typeof resultado === 'function' ? resultado() : resultado);
    tx.onabort = () => fallar(tx.error ?? new Error('No se pudo guardar.'));
    resultado = trabajo((nombre) => tx.objectStore(nombre));
  });
}

export function leerTodo() {
  return transaccion(ALMACENES, 'readonly', (almacen) => {
    const lecturas = ALMACENES.map((a) => [a, almacen(a).getAll()]);
    return () => Object.fromEntries(lecturas.map(([a, s]) => [a, s.result]));
  });
}

/** Las grabaciones pesan, así que se leen aparte y solo cuando hacen falta. */
export function leerAudio(id) {
  return transaccion(['audios'], 'readonly', (almacen) => {
    const lectura = almacen('audios').get(id);
    return () => lectura.result ?? null;
  });
}

export async function leerTodoConAudios() {
  const audios = await transaccion(['audios'], 'readonly', (almacen) => {
    const lectura = almacen('audios').getAll();
    return () => lectura.result;
  });
  return { ...await leerTodo(), audios };
}

/**
 * Borra las grabaciones que ya nadie menciona: las que se quitaron o quedaron a medio
 * guardar. Solo las de antes de `limite`, y basta con que su id aparezca en cualquier
 * parte para conservarla: ante la duda, se queda.
 */
export function limpiarAudios(limite) {
  const quienes = ['intentos', 'sesiones', 'ajustes'];
  return transaccion([...quienes, 'audios'], 'readwrite', (almacen) => {
    const lecturas = quienes.map((a) => almacen(a).getAll());
    lecturas.at(-1).onsuccess = () => {
      const mencionado = JSON.stringify(lecturas.map((l) => l.result));
      almacen('audios').openCursor().onsuccess = ({ target: { result: cursor } }) => {
        if (!cursor) return;
        const { id, modificada } = cursor.value;
        if (modificada < limite && !mencionado.includes(id)) cursor.delete();
        cursor.continue();
      };
    };
  });
}

/**
 * Guarda varios registros de una vez: o quedan todos o no queda ninguno.
 * @param {Object<string, object[]>} cambios por ejemplo { preguntas: [p], ajustes: [a] }
 * @param {string[]} quitarAjustes claves de ajustes que se eliminan
 */
export function guardar(cambios, quitarAjustes = []) {
  const nombres = new Set(Object.keys(cambios));
  if (quitarAjustes.length) nombres.add('ajustes');
  return transaccion([...nombres], 'readwrite', (almacen) => {
    for (const [a, registros] of Object.entries(cambios)) {
      for (const r of registros) almacen(a).put(r);
    }
    for (const clave of quitarAjustes) almacen('ajustes').delete(clave);
  });
}

/** Lee solo algunos ajustes, como objeto { clave: valor }. */
export function leerAjustes(claves) {
  return transaccion(['ajustes'], 'readonly', (almacen) => {
    const lecturas = claves.map((c) => almacen('ajustes').get(c));
    return () => Object.fromEntries(claves.map((c, i) => [c, lecturas[i].result?.valor]));
  });
}

export function guardarAjuste(clave, valor) {
  return guardar({ ajustes: [{ clave, valor }] });
}

/**
 * Guarda varios registros solo si el ajuste `clave` cumple `vigente`. Lectura y escritura
 * van en la misma transacción, así que nada puede colarse en medio.
 * @param {string[]} almacenes los que toca `cambios`
 * @param {() => Object<string, object[]>} cambios se arma al escribir, con lo último que haya
 * @returns {Promise<boolean>} si se escribió
 */
export function guardarSi(clave, vigente, almacenes, cambios, quitarAjustes = []) {
  return transaccion([...new Set(['ajustes', ...almacenes])], 'readwrite', (almacen) => {
    let escrito = false;
    const lectura = almacen('ajustes').get(clave);
    lectura.onsuccess = () => {
      if (!lectura.result || !vigente(lectura.result.valor)) return;
      for (const [a, registros] of Object.entries(cambios())) for (const r of registros) almacen(a).put(r);
      for (const c of quitarAjustes) almacen('ajustes').delete(c);
      escrito = true;
    };
    return () => escrito;
  });
}

/** Cambia todos los datos y antes deja una copia de los actuales, en la misma transacción. */
export function reemplazarTodo(datos, copiaActual) {
  return transaccion([...ALMACENES, 'audios', 'seguridad'], 'readwrite', (almacen) => {
    if (copiaActual) almacen('seguridad').put({ clave: 'antesDeImportar', fecha: Date.now(), datos: copiaActual });
    else almacen('seguridad').clear();
    for (const a of [...ALMACENES, 'audios']) {
      almacen(a).clear();
      for (const r of datos[a] ?? []) almacen(a).put(r);
    }
  });
}

export function leerCopiaDeSeguridad() {
  return transaccion(['seguridad'], 'readonly', (almacen) => {
    const lectura = almacen('seguridad').get('antesDeImportar');
    return () => lectura.result ?? null;
  });
}

export const nuevoId = () => crypto.randomUUID?.()
  // randomUUID solo existe en https o localhost; esto cubre pruebas por red local.
  ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
