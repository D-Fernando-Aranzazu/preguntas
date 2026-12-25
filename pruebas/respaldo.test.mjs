import test from 'node:test';
import assert from 'node:assert/strict';
import { crearRespaldo, huella, leerRespaldo, combinar, soloEnLaCopia } from '../js/respaldo.js';
import { resumir } from '../js/resumen.js';
import { indexar } from '../js/cola.js';

const pregunta = (id, mas = {}) => ({ id, texto: `¿${id}?`, temaId: 'redes', padreId: null, correcta: '', fuente: '', origen: '', creada: 10, modificada: 10, borrada: null, ...mas });
const intento = (id, mas = {}) => ({ id, preguntaId: 'a', sesionId: 's', fecha: 20, texto: 'x', trabas: [{ n: 1, nota: 'aquí' }], audios: [{ id: 'v1', segundos: 9 }], calificacion: 3, ideas: [{ texto: 'una idea', dicha: true }], segundo: { texto: 'otra vez', audios: [] }, modificada: 20, ...mas });
const datos = (mas = {}) => ({
  preguntas: [pregunta('a')], intentos: [intento('i1')],
  sesiones: [{ id: 's', inicio: 15, fin: 30, modificada: 30, preguntaIds: ['a'], dondeQuede: 'allí', siguienteId: 'a', audios: [{ id: 'v1', segundos: 9 }] }],
  temas: [{ id: 'redes', nombre: 'Redes', orden: 0, modificada: 1, borrada: null }],
  audios: [{ id: 'v1', tipo: 'audio/webm;codecs=opus', datos: 'QUJD', segundos: 9, modificada: 20 }],
  ajustes: [{ clave: 'letra', valor: 'grande' }, { clave: 'ultimoRespaldo', valor: 5 }], ...mas,
});
const viaje = (d) => leerRespaldo(JSON.stringify(crearRespaldo(d)));

test('ida y vuelta: lo exportado se importa idéntico', () => {
  const d = datos();
  const { datos: r, omitidos } = viaje(d);
  assert.equal(omitidos, 0);
  assert.deepEqual({ ...r, ajustes: null }, { ...d, ajustes: null });
  assert.deepEqual(r.ajustes, [{ clave: 'letra', valor: 'grande' }]);
});

test('rechaza archivos ajenos con un mensaje claro', () => {
  assert.throws(() => leerRespaldo('hola'), /JSON válido/);
  for (const c of ['null', '[]', '{"app":"otra"}', '{"app":"preguntas"}']) assert.throws(() => leerRespaldo(c), /no es un respaldo/);
  assert.throws(() => leerRespaldo('{"app":"preguntas","version":99,"datos":{}}'), /versión más nueva/);
  assert.throws(() => leerRespaldo('{"app":"preguntas","version":1,"datos":{"preguntas":{}}}'), /dañado/);
});

test('omite registros dañados y conserva los sanos', () => {
  const { datos: r, omitidos } = viaje(datos({ preguntas: [pregunta('a'), { id: 'b' }, null, 7], intentos: [intento('i1'), intento('i2', { calificacion: 9 })] }));
  assert.equal(omitidos, 4);
  assert.equal(r.preguntas.length, 1);
  assert.equal(r.intentos.length, 1);
});

test('un ajuste con valor raro se descarta', () => {
  const { datos: r } = viaje(datos({ ajustes: [{ clave: 'apariencia', valor: 'neón' }, { clave: 'sesionActiva', valor: { id: 3 } }, { clave: '__proto__', valor: 1 }] }));
  assert.deepEqual(r.ajustes, []);
});

test('combinar une celular y computador sin duplicar', () => {
  const celular = datos({ intentos: [intento('i1'), intento('i2', { fecha: 50 })] });
  const pc = datos({ preguntas: [pregunta('a'), pregunta('b')], intentos: [intento('i1'), intento('i3', { fecha: 60 })] });
  const r = combinar(celular, pc);
  assert.deepEqual(r.intentos.map((x) => x.id), ['i1', 'i2', 'i3']);
  assert.deepEqual(r.preguntas.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(combinar(r, pc), r);
});

test('al chocar gana la edición más reciente, sin perder textos', () => {
  const vieja = datos({ preguntas: [pregunta('a', { correcta: 'respuesta larga', modificada: 10 })] });
  const nueva = datos({ preguntas: [pregunta('a', { texto: '¿mejor?', modificada: 99 })] });
  for (const r of [combinar(vieja, nueva), combinar(nueva, vieja)]) {
    assert.equal(r.preguntas[0].texto, '¿mejor?');
    assert.equal(r.preguntas[0].correcta, 'respuesta larga');
  }
});

test('un borrado posterior se respeta al combinar', () => {
  const r = combinar(datos(), datos({ preguntas: [pregunta('a', { borrada: 80, modificada: 80 })] }));
  assert.equal(r.preguntas[0].borrada, 80);
});

test('una copia de la versión 1, sin audios, se sigue leyendo', () => {
  const vieja = crearRespaldo(datos());
  vieja.version = 1;
  delete vieja.datos.audios;
  delete vieja.datos.intentos[0].audios;
  const { datos: r, omitidos } = leerRespaldo(JSON.stringify(vieja));
  assert.equal(omitidos, 0);
  assert.deepEqual([r.audios, r.intentos[0].audios], [[], []]);
});

test('una copia de la versión 2, sin ideas ni segundo intento, se sigue leyendo', () => {
  const vieja = crearRespaldo(datos({ intentos: [intento('i1', { ideas: undefined, segundo: undefined })], ajustes: [{ clave: 'sesionActiva', valor: { id: 's', inicio: 5, preguntaId: 'a', paso: 'revisar', texto: 'mía', correcta: 'c' } }] }));
  vieja.version = 2;
  const { datos: r, omitidos } = leerRespaldo(JSON.stringify(vieja));
  assert.equal(omitidos, 0);
  assert.deepEqual([r.intentos[0].ideas, r.intentos[0].segundo], [[], null]);
  const { paso, texto, dichas, segundo, repetida } = r.ajustes[0].valor;
  assert.deepEqual({ paso, texto, dichas, segundo, repetida }, { paso: 'revisar', texto: 'mía', dichas: [], segundo: '', repetida: false });
});

test('una sesión a mitad del segundo intento viaja completa', () => {
  const s = {
    id: 's', inicio: 5, preguntaId: 'a', finTemporizador: null, rev: 7, paso: 'repetir', texto: 'x', trabas: [], audios: [], correcta: 'c', fuente: '', origen: '',
    dichas: ['c'], segundo: 'ahora sí', segundoAudios: [{ id: 'v1', segundos: 9 }], repetida: false, intentoId: 'i1', hechas: ['a'], dondeQuede: '', mensaje: [],
    siguiente: null, enlazar: true, padreSiguiente: 'a',
  };
  assert.deepEqual(viaje(datos({ ajustes: [{ clave: 'sesionActiva', valor: s }] })).datos.ajustes[0].valor, s);
});

test('al combinar, la respuesta a medias del otro aparato queda como borrador', () => {
  const sesion = { id: 'otra', preguntaId: 'a', texto: 'iba por aquí', trabas: [], audios: [], intentoId: null };
  const r = combinar(datos(), datos({ ajustes: [{ clave: 'sesionActiva', valor: sesion }] }));
  assert.deepEqual(r.ajustes.find((a) => a.clave === 'borradores').valor, { a: { texto: 'iba por aquí', trabas: [], audios: [] } });
  assert.ok(!r.ajustes.some((a) => a.clave === 'sesionActiva'));
});

test('una grabación dañada o que no es audio se omite', () => {
  const { datos: r, omitidos } = viaje(datos({ audios: [{ id: 'x', tipo: 'text/html', datos: 'QUJD' }, { id: 'y', tipo: 'audio/webm', datos: '<b>' }, { id: 'z', tipo: 'audio/webm', datos: 'QUJDA' }] }));
  assert.equal(omitidos, 3);
  assert.deepEqual(r.audios, []);
});

test('la carpeta elegida y su estado son de este aparato: nunca salen en la copia', () => {
  const r = crearRespaldo(datos({ ajustes: [{ clave: 'carpeta', valor: {} }, { clave: 'copiaEnCarpeta', valor: {} }, { clave: 'letra', valor: 'grande' }] }));
  assert.deepEqual(r.datos.ajustes.map((a) => a.clave), ['letra']);
});

test('huella: cambia al agregar, editar o borrar, y no por mirar', () => {
  const base = huella(datos());
  assert.equal(huella(datos()), base);
  assert.notEqual(huella(datos({ intentos: [intento('i1'), intento('i2')] })), base);
  assert.notEqual(huella(datos({ preguntas: [pregunta('a', { borrada: 50, modificada: 50 })] })), base);
});

test('soloEnLaCopia: detecta lo que se perdería al escribir encima', () => {
  const copia = datos({ preguntas: [pregunta('a'), pregunta('b')] });
  assert.equal(soloEnLaCopia(copia, datos()), 1);
  assert.equal(soloEnLaCopia(copia, datos({ preguntas: [], intentos: [], sesiones: [] })), 4);
  assert.equal(soloEnLaCopia(datos(), copia), 0);
  // Borrar aquí no es motivo de alarma: el registro sigue, solo marcado.
  assert.equal(soloEnLaCopia(datos(), datos({ preguntas: [pregunta('a', { borrada: 9 })] })), 0);
});

test('el resumen se entiende sin la aplicación y al importar se ignora', () => {
  const d = datos();
  const r = resumir(indexar(d));
  assert.equal(r.preguntas[0].tema, 'Redes');
  assert.equal(r.preguntas[0].nivel, 'Tomando forma');
  assert.match(r.preguntas[0].vuelve, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(r.preguntas[0].explicaciones[0].meTrabe, ['aquí']);
  assert.equal(r.dondeQuede, 'allí');
  const { datos: leidos } = leerRespaldo(JSON.stringify({ ...crearRespaldo(d), resumen: r }));
  assert.equal(leidos.preguntas.length, 1);
  assert.equal(leidos.resumen, undefined);
});
