// Respaldo, temas, apariencia y recordatorio.

import { h, avisar, confirmar, descargar } from '../dom.js';
import { guardar, guardarAjuste, leerTodo, leerTodoConAudios, leerCopiaDeSeguridad, nuevoId, reemplazarTodo } from '../bd.js';
import { AJUSTES_LOCALES, crearRespaldo, leerRespaldo, combinar } from '../respaldo.js';
import { NOMBRE_COPIA, copiar, elegirCarpeta, estadoDeCarpeta, olvidarCarpeta, puedeUsarCarpeta } from '../carpeta.js';
import { dia, fechaLarga, relativo, diasEntre } from '../fechas.js';
import { eventoDiario } from '../calendario.js';
import { instalar, leerContexto, mostrar, sePuedeInstalar } from '../app.js';
import { desempacar, empacar } from '../voz.js';
import { plural } from './comunes.js';

export async function guardarCopia() {
  const datos = await leerTodoConAudios();
  datos.audios = await Promise.all(datos.audios.map(empacar));
  descargar(`preguntas-${dia()}.json`, JSON.stringify(crearRespaldo(datos), null, 1), 'application/json');
  await guardarAjuste('ultimoRespaldo', Date.now());
  await mostrar();
  avisar('Copia descargada. Súbela a tu nube o pásala al otro aparato.');
}

export async function importar(archivo) {
  let leido;
  try {
    leido = leerRespaldo(await archivo.text());
  } catch (error) {
    avisar(error.message);
    return;
  }
  const { datos, omitidos, exportado } = leido;
  const fecha = Number.isNaN(Date.parse(exportado)) ? 'fecha desconocida' : fechaLarga(dia(Date.parse(exportado)));
  const vivas = datos.preguntas.filter((p) => !p.borrada).length;
  const modo = await confirmar('Importar copia',
    `Es del ${fecha}: ${plural(vivas, 'pregunta', 'preguntas')} y ${plural(datos.intentos.length, 'explicación', 'explicaciones')}.`
    + (omitidos ? ` ${plural(omitidos, 'registro dañado se omitirá', 'registros dañados se omitirán')}.` : '')
    + ' Combinar suma lo que falte sin duplicar. Reemplazar deja solo lo del archivo.',
    [['Combinar con lo que tengo', 'combinar', 'principal'], ['Reemplazar todo', 'reemplazar']]);
  if (!modo) return;
  const actual = await leerTodoConAudios();
  datos.audios = datos.audios.map(desempacar);
  if (modo === 'reemplazar') {
    // Lo propio de este aparato (última copia, carpeta elegida) se conserva.
    datos.ajustes.push(...actual.ajustes.filter((a) => AJUSTES_LOCALES.includes(a.clave)));
  }
  await reemplazarTodo(modo === 'combinar' ? combinar(actual, datos) : datos, actual);
  await refrescarTema();
  await mostrar();
  avisar(modo === 'combinar' ? 'Copia combinada.' : 'Datos reemplazados.', 'Deshacer', deshacerImportacion);
}

async function deshacerImportacion() {
  const copia = await leerCopiaDeSeguridad();
  if (!copia) return;
  await reemplazarTodo(copia.datos, null);
  await refrescarTema();
  await mostrar();
  avisar('Importación deshecha. Todo está como antes.');
}

async function refrescarTema() {
  const mapa = new Map((await leerTodo()).ajustes.map((a) => [a.clave, a.valor]));
  window.aplicarTema(mapa.get('apariencia') ?? 'oscuro', mapa.get('letra') ?? 'normal');
}

// Qué filas estaban abiertas, para que guardar algo no las cierre.
const abiertas = new Set();
export const abrirFila = (titulo) => abiertas.add(titulo);

/** Una fila de ajustes: título y valor actual a la vista; el detalle, al tocarla. */
function fila(titulo, valor, ...contenido) {
  const d = h('details.ajuste', { open: abiertas.has(titulo) },
    h('summary', h('span', titulo), h('span.nota', valor)),
    h('div.pila', contenido));
  d.addEventListener('toggle', () => { if (d.open) abiertas.add(titulo); else abiertas.delete(titulo); });
  return d;
}

export async function ajustes(ctx) {
  const previa = await leerCopiaDeSeguridad();
  const protegido = await navigator.storage?.persisted?.().catch(() => false);
  const carpeta = await estadoDeCarpeta(ctx);
  // Una copia silenciosa puede terminar con esta pantalla abierta: se refresca solo su parte.
  let seccion = copiaEnCarpeta(ctx, carpeta);
  const refrescar = async () => {
    if (!seccion.isConnected) { removeEventListener('copia-escrita', refrescar); return; }
    const nuevo = await leerContexto();
    const otra = copiaEnCarpeta(nuevo, await estadoDeCarpeta(nuevo));
    seccion.replaceWith(otra);
    seccion = otra;
  };
  addEventListener('copia-escrita', refrescar);
  return h('div.pila',
    h('h1', 'Ajustes'),
    h('div', respaldo(ctx, previa, protegido), seccion, momento(ctx), temas(ctx), apariencia(ctx), acerca()),
    sePuedeInstalar() && h('button.secundario', { type: 'button', onclick: instalar }, 'Instalar en este aparato'));
}

function respaldo(ctx, previa, protegido) {
  const ultimo = ctx.ajuste('ultimoRespaldo');
  const archivo = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Archivo de copia' });
  archivo.onchange = async () => { const [f] = archivo.files; archivo.value = ''; if (f) await importar(f); };
  return fila('Copia de seguridad', ultimo ? `Última: ${relativo(dia(ultimo), ctx.hoy)}` : 'Aún no hay ninguna',
    h('p', 'Tus preguntas viven solo en este aparato. La copia es un archivo con todo.'),
    h('button.principal', { type: 'button', onclick: guardarCopia }, 'Guardar copia'),
    h('button.secundario', { type: 'button', onclick: () => archivo.click() }, 'Importar copia'), archivo,
    previa && diasEntre(dia(previa.fecha), ctx.hoy) < 30 && h('button.texto', {
      type: 'button',
      onclick: async () => {
        const si = await confirmar('Deshacer la última importación', 'Vuelves a como estaba todo antes de importar. Lo que hayas escrito después se pierde.', [['Deshacer importación', true, 'principal']]);
        if (si) await deshacerImportacion();
      },
    }, `Deshacer la importación de ${relativo(dia(previa.fecha), ctx.hoy)}`),
    protegido === false && h('div.pila.junta',
      h('p.nota', 'El navegador podría borrar los datos si se queda sin espacio.'),
      h('button.texto', {
        type: 'button',
        onclick: async () => {
          const ok = await navigator.storage.persist();
          await mostrar();
          avisar(ok ? 'Listo: el navegador no borrará tus datos por su cuenta.' : 'El navegador no lo concedió todavía. Suele hacerlo cuando instalas la aplicación.');
        },
      }, 'Pedir que no los borre')));
}

/** Copia de salida a una carpeta del aparato, por ejemplo una que Syncthing sincroniza. */
function copiaEnCarpeta(ctx, { estado, nombre, fecha, ajenos }) {
  const valor = {
    'sin-carpeta': 'Sin elegir', 'al-dia': 'Al día', pendiente: 'Poniéndose al día', permiso: 'Atrasada', ajena: 'Necesita revisión', error: 'No se pudo escribir',
  }[estado];
  const seccion = (...hijos) => fila('Copia en una carpeta', valor, hijos);
  const explicacion = h('p', `Mantiene al día un archivo, ${NOMBRE_COPIA}, en una carpeta de este aparato. Sirve para sincronizarla con el computador.`);
  if (!puedeUsarCarpeta()) {
    return seccion(explicacion, h('p.nota', 'Este navegador no deja escribir en carpetas. En Android hace falta Chrome 132 o posterior. Mientras tanto usa «Guardar copia» y mueve el archivo a tu carpeta.'));
  }
  const elegir = async () => {
    const r = await elegirCarpeta();
    if (r) await contarResultado(r);
  };
  if (estado === 'sin-carpeta') {
    return seccion(explicacion,
      h('p.nota', 'Crea antes una carpeta propia, por ejemplo dentro de Documentos. Android no permite usar Descargas ni la raíz del almacenamiento.'),
      h('button.secundario', { type: 'button', onclick: elegir }, 'Elegir carpeta'));
  }
  const cuando = fecha ? `Última copia: ${relativo(dia(fecha), ctx.hoy)}, ${new Date(fecha).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }).replace(/\.$/, '')}.` : 'Todavía no se ha escrito.';
  const detalle = {
    'al-dia': 'Está al día.',
    pendiente: 'Se está poniendo al día.',
    permiso: 'Hay cambios sin copiar. Android pide permiso cada vez que vuelves a abrir la aplicación.',
    ajena: `El archivo de la carpeta tiene ${plural(ajenos, 'registro que no está', 'registros que no están')} en este aparato, así que no se tocó.`,
    error: 'La última vez no se pudo escribir. Revisa que la carpeta siga existiendo.',
  }[estado];
  return seccion(
    h('p', 'Carpeta: ', h('strong', nombre), '. ', cuando),
    h('p.nota', detalle),
    estado === 'ajena'
      ? [h('button.principal', { type: 'button', onclick: async () => {
        const r = await copiar({ pedir: true, leer: true });
        if (r.archivo) await importar(r.archivo); else await contarResultado(r);
      } }, 'Combinar esa copia con lo que tengo'),
      h('button.texto', { type: 'button', onclick: async () => {
        const si = await confirmar('Escribir encima de esa copia', 'El archivo de la carpeta quedará solo con lo que hay en este aparato. Lo demás que tenía se pierde.', [['Escribir encima', true, 'secundario']]);
        if (si) await contarResultado(await copiar({ pedir: true, encima: true }));
      } }, 'Dejar solo lo de este aparato')]
      : h('button.secundario', { type: 'button', onclick: async () => contarResultado(await copiar({ pedir: true, forzar: true })) }, 'Copiar ahora'),
    h('div.fila.entre',
      h('button.texto', { type: 'button', onclick: elegir }, 'Cambiar de carpeta'),
      h('button.texto', { type: 'button', onclick: async () => {
        await olvidarCarpeta();
        await mostrar();
        avisar('La carpeta ya no se actualiza. El archivo que tenía sigue ahí.');
      } }, 'Dejar de copiar')));
}

async function contarResultado({ estado, detalle }) {
  await mostrar();
  avisar({
    'al-dia': `Copia escrita en ${NOMBRE_COPIA}.`,
    permiso: 'Sin permiso no se puede escribir en la carpeta. Tus datos siguen guardados aquí.',
    ajena: 'Esa carpeta ya tiene una copia con datos que no están aquí. No se tocó.',
    vacia: 'Aún no hay preguntas que copiar. Se escribirá cuando guardes la primera.',
  }[estado] ?? `No se pudo escribir la copia${detalle ? `: ${detalle}` : ''}. Tus datos siguen guardados aquí.`);
}

/** Plan "cuando pase X, haré Y": ata el hábito a algo que ya ocurre en el día. */
function momento(ctx) {
  const m = { cuando: '', hora: '20:00', ...ctx.ajuste('momento', {}) };
  const cuando = h('input', { type: 'text', id: 'cuando', value: m.cuando, maxlength: 100, placeholder: 'termino el turno y me siento', autocomplete: 'off' });
  const hora = h('input', { type: 'time', id: 'hora', value: m.hora });
  const guardarMomento = () => guardarAjuste('momento', { cuando: cuando.value.trim(), hora: hora.value || '20:00' });
  cuando.onchange = guardarMomento;
  hora.onchange = guardarMomento;
  return fila('Mi momento', m.cuando ? `Cuando ${m.cuando}` : 'Sin definir',
    h('p', 'Esta aplicación no manda notificaciones. Ayuda más atarla a algo que ya haces cada día.'),
    h('div.campo', h('label', { for: 'cuando' }, 'Cuando…'), cuando),
    h('p.nota', '…abro Preguntas diez minutos.'),
    h('div.campo', h('label', { for: 'hora' }, 'Más o menos a las'), hora),
    h('button.secundario', {
      type: 'button',
      onclick: async () => {
        await guardarMomento();
        descargar('preguntas-mi-momento.ics', eventoDiario({
          cuando: cuando.value.trim(), hora: hora.value || '20:00', dia: ctx.hoy, id: 'mi-momento@preguntas',
        }), 'text/calendar');
        avisar('Abre el archivo descargado para añadirlo a tu calendario.');
      },
    }, 'Llevarlo a mi calendario'));
}

function temas(ctx) {
  const usados = (id) => [...ctx.ix.vivas.values()].filter((p) => p.temaId === id).length;
  const nuevo = h('input', { type: 'text', maxlength: 40, placeholder: 'Tema nuevo', 'aria-label': 'Tema nuevo', autocomplete: 'off' });
  const guardarTema = async (t) => { await guardar({ temas: [{ ...t, modificada: Date.now() }] }); };
  return fila('Temas', ctx.ix.temas.map((t) => t.nombre).join(', '),
    h('ul.pila', ctx.ix.temas.map((t) => {
      const campo = h('input', { type: 'text', value: t.nombre, maxlength: 40, 'aria-label': `Nombre del tema ${t.nombre}` });
      campo.onchange = async () => {
        const nombre = campo.value.trim();
        if (!nombre) { campo.value = t.nombre; return; }
        t.nombre = nombre;
        await guardarTema(t);
        avisar('Tema guardado.');
      };
      return h('li.tema', campo, h('button.texto', {
        type: 'button', 'aria-label': `Quitar el tema ${t.nombre}`,
        onclick: async () => {
          const n = usados(t.id);
          await guardarTema({ ...t, borrada: Date.now() });
          await mostrar();
          avisar(n ? `Tema quitado. ${plural(n, 'pregunta quedó', 'preguntas quedaron')} sin tema.` : 'Tema quitado.', 'Deshacer', async () => { await guardarTema(t); await mostrar(); });
        },
      }, 'Quitar'));
    })),
    h('form.tema', {
      onsubmit: async (e) => {
        e.preventDefault();
        const nombre = nuevo.value.trim();
        if (!nombre) return;
        if (ctx.ix.temas.some((t) => t.nombre.toLowerCase() === nombre.toLowerCase())) { avisar('Ya tienes ese tema.'); return; }
        await guardarTema({ id: nuevoId(), nombre, orden: ctx.datos.temas.length, borrada: null });
        await mostrar();
      },
    }, nuevo, h('button.secundario', { type: 'submit' }, 'Añadir')));
}

function apariencia(ctx) {
  const valores = { apariencia: ctx.ajuste('apariencia', 'oscuro'), letra: ctx.ajuste('letra', 'normal') };
  const grupo = (clave, titulo, opciones) => h('div.campo', h('span.rotulo', titulo),
    h('div.fichas', { role: 'radiogroup', 'aria-label': titulo }, opciones.map(([valor, nombre]) => h('label.ficha',
      h('input', {
        type: 'radio', name: clave, checked: valores[clave] === valor,
        onchange: async () => {
          valores[clave] = valor;
          window.aplicarTema(valores.apariencia, valores.letra);
          await guardarAjuste(clave, valor);
        },
      }), nombre))));
  const palabras = h('input', { type: 'checkbox', checked: ctx.ajuste('palabras', true) });
  palabras.onchange = () => guardarAjuste('palabras', palabras.checked);
  const nombres = { oscuro: 'Oscuro', claro: 'Claro', sistema: 'Como el aparato', normal: 'letra grande', grande: 'letra más grande', enorme: 'letra enorme' };
  return fila('Apariencia', `${nombres[valores.apariencia]}, ${nombres[valores.letra]}`,
    grupo('apariencia', 'Color', [['oscuro', 'Oscuro'], ['claro', 'Claro'], ['sistema', 'Como el aparato']]),
    grupo('letra', 'Tamaño de letra', [['normal', 'Grande'], ['grande', 'Más grande'], ['enorme', 'Enorme']]),
    h('label.casilla', palabras, h('span', 'Mostrar el origen de una palabra al cerrar cada sesión')));
}

function acerca() {
  return fila('Cómo decide qué toca', '1, 3, 7, 16 y 35 días',
    h('p', 'Según tu calificación, cada pregunta vuelve en 1, 3, 7, 16 o 35 días. Si te ausentas y al volver aún la sabes, ese tiempo cuenta a tu favor.'),
    h('p', '«Retomar» abre la pregunta que dejaste pendiente. «Tengo 10 minutos» sirve un repaso; si no hay, la pendiente.'),
    h('p', 'Si una no sale, la vez siguiente te da otra. Tras cinco repasos seguidos, o diez si hay muchos esperando, sirve la pendiente: siempre entra algo nuevo.'),
    h('p', 'Va primero la que más lleva esperando. Solo al volver tras varios días empieza por una que probablemente todavía recuerdas.'),
    h('p.nota', 'Sin cuentas, sin rastreadores y sin conexión a ningún servidor.'));
}
