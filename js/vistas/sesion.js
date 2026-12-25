// Los pasos de una sesión (responder, revisar, repetir si no salió, cerrar) y la despedida.

import { h, areaDeTexto, dialogo, guardarPronto } from '../dom.js';
import { vencidas, abiertas, buscarIgual, pistaDe } from '../cola.js';
import { DOMINIOS, estadoDeRepaso, previsiones, dominio, estaVencida, seResiste } from '../repaso.js';
import { faltantes } from '../comparar.js';
import { conservarMarcas, medir, partirEnIdeas } from '../ideas.js';
import { mejorExplicacion, sinMarcas } from '../libro.js';
import { retoPara } from '../retos.js';
import { paisaje } from '../paisaje.js';
import { pedirPermiso } from '../carpeta.js';
import { MAX_MENSAJE, MAX_SEGUNDOS, reproductor } from '../voz.js';
import { cavar, porqueAbierto, profundidad } from '../porques.js';
import { panelDeVoz } from './voz.js';
import { relativo } from '../fechas.js';
import {
  SiguioEnOtraVentana, persistir, pasarARevisar, cambiarPaso, calificar, terminarSegundo, parar, seguirCon, siguientePropuesta, cerrar, hayRespuesta,
} from '../sesion.js';
import { temporizador } from '../temporizador.js';
import { PALABRAS } from '../palabras.js';
import { irSinHistorial, mostrar, sePuedeInstalar, instalar } from '../app.js';
import { arranques, diaDe, escribir, estaCompleta, explicacion, intentoCompleto, plural, resultado } from './comunes.js';

export function sesion(ctx) {
  const s = ctx.sesion;
  if (!s) return irSinHistorial('inicio');
  return { responder, revisar, repetir, cierre }[s.paso](ctx, s);
}

const autoguardar = (s) => guardarPronto('sesion', async () => { if (!await persistir(s)) throw new SiguioEnOtraVentana(); });

/** Ctrl+Enter hace lo mismo que el botón principal, para el computador. */
function conAtajo(el, accion) {
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); accion(); }
  });
  return el;
}

/** Evita que un doble toque guarde dos veces. */
function unaVez(fn) {
  let enCurso = false;
  return async (...a) => {
    if (enCurso) return;
    enCurso = true;
    try { await fn(...a); } finally { enCurso = false; }
  };
}

// ---------------------------------------------------------------- 1. Responder

function responder(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  const previos = ctx.ix.intentos(p.id);
  const pista = pistaDe(ctx.ix, p.id);
  const padre = ctx.ix.padreDe.get(p.id);
  // Si la anterior también toca hoy, leerla aquí arruinaría su repaso.
  const delPadre = padre && !estaVencida(ctx.ix.estados.get(padre), ctx.hoy) && mejorExplicacion(ctx.ix.intentos(padre))?.intento;

  const reto = retoPara(previos);

  const area = areaDeTexto({ id: 'respuesta', value: s.texto });
  const lista = h('ul.trabas.nota');
  const avanzar = h('button.principal', { type: 'button' });
  const porque = h('button.ficha', { type: 'button' }, '¿Y por qué?');
  const hondura = h('span.nota');
  const rotular = () => {
    avanzar.textContent = hayRespuesta(s) ? 'Revisar' : 'Todavía no lo sé';
    // Sin una primera respuesta no hay de qué preguntar por qué.
    porque.disabled = !s.texto.trim();
    const n = profundidad(s.texto);
    hondura.textContent = n ? plural(n, 'porqué', 'porqués') : '';
  };
  const voz = panelDeVoz(s, { clave: 'audios', rotulo: 'Hablar', otraVez: 'Hablar más', maximo: MAX_SEGUNDOS, alCambiar: rotular });

  // Baja un nivel: abre un porqué al final y deja ahí el cursor. Si no hay respuesta,
  // el hueco queda a la vista y al cerrar se propone como la siguiente pregunta.
  porque.onclick = () => {
    escribir(area, cavar(area.value));
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
    porque.scrollIntoView({ block: 'nearest' });
  };

  area.addEventListener('input', () => { s.texto = area.value; rotular(); autoguardar(s); });

  const pintarTrabas = () => lista.replaceChildren(...s.trabas.map((t) => h('li',
    h('span', `[¿${t.n}?] ${t.nota || 'sin nota'}`),
    h('button.texto', {
      type: 'button',
      'aria-label': `Quitar la marca ${t.n}`,
      onclick: () => {
        s.trabas = s.trabas.filter((x) => x !== t);
        escribir(area, area.value.replace(` [¿${t.n}?]`, '').replace(`[¿${t.n}?]`, ''));
        pintarTrabas();
      },
    }, 'Quitar'))));

  const marcar = async () => {
    // La marca queda dentro del texto, justo donde estaba el cursor.
    const cursor = area.selectionEnd;
    const nota = await dialogo((cerrarDialogo) => {
      const campo = h('input', { type: 'text', id: 'nota-traba', maxlength: 200, autocomplete: 'off' });
      return h('form.pila', { onsubmit: (e) => { e.preventDefault(); cerrarDialogo(campo.value.trim()); } },
        h('div.campo', h('label', { for: 'nota-traba' }, '¿Qué te faltó justo ahí?'), campo),
        h('p.nota', 'Una frase corta. Al cerrar la puedes volver pregunta.'),
        h('button.principal', { type: 'submit' }, 'Marcar'),
        h('button.texto', { type: 'button', onclick: () => cerrarDialogo() }, 'Cancelar'));
    });
    if (nota === undefined) { area.focus(); return; }
    const n = Math.max(0, ...s.trabas.map((t) => t.n)) + 1;
    s.trabas = [...s.trabas, { n, nota }];
    const antes = area.value.slice(0, cursor);
    const marca = `${antes && !/\s$/.test(antes) ? ' ' : ''}[¿${n}?] `;
    escribir(area, antes + marca + area.value.slice(cursor).replace(/^ /, ''));
    pintarTrabas();
    area.focus();
    area.setSelectionRange(cursor + marca.length, cursor + marca.length);
  };

  const seguir = unaVez(async () => { await voz.terminar(); await pasarARevisar(ctx, s); await mostrar(); });
  avanzar.onclick = seguir;
  rotular();
  pintarTrabas();

  const vista = h('div.pila.responder',
    h('div.cabecera',
      h('button.texto', {
        type: 'button',
        onclick: unaVez(async () => { await voz.terminar(); if (await parar(ctx, s)) await mostrar(); else await irSinHistorial('inicio'); }),
      }, 'Parar aquí'),
      temporizador(s.finTemporizador)),
    h('h1.tuya', p.texto),
    previos.length
      ? h('div.pila.junta', h('p.nota', hayRespuesta(previos.at(-1))
        ? `La explicaste ${diaDe(previos.at(-1).fecha)}. Hazlo sin mirar; al terminar verás las dos.`
        : `${diaDe(previos.at(-1).fecha).replace(/^./, (c) => c.toUpperCase())} todavía no la sabías. Prueba sin mirar.`), reto && h('p.reto', reto))
      : pista && dondeQuedaste(pista),
    !previos.length && delPadre && h('details',
      h('summary', 'Lo que explicaste en la pregunta anterior'),
      h('div.bloque', h('p.nota', ctx.ix.vivas.get(padre).texto), explicacion(delPadre))),
    h('div.campo.llena', h('div.fila.entre', h('label', { for: 'respuesta' }, 'Explícalo como si se lo contaras a un niño de 8 años'), hondura), area),
    voz.clips,
    lista,
    h('div.barra-inferior',
      h('div.herramientas', voz.boton, porque, h('button.ficha', { type: 'button', onclick: marcar }, 'Me trabé aquí')),
      avanzar));
  vista.style.flex = '1';
  vista.alMostrar = () => {
    // En el celular el teclado taparía la pregunta; ahí se toca el campo cuando se quiera.
    if (matchMedia('(pointer: fine)').matches) { area.focus(); area.setSelectionRange(area.value.length, area.value.length); }
  };
  return conAtajo(vista, seguir);
}

/** La pista del cierre anterior: escrita, en tu propia voz o ambas. */
export function dondeQuedaste(ultima) {
  const mensaje = ultima.audios?.[0];
  if (!ultima.dondeQuede && !mensaje) return null;
  return h('div.pila.junta',
    ultima.dondeQuede && h('p.quede', h('span', 'Quedaste en: '), ultima.dondeQuede),
    mensaje && h('div', reproductor(mensaje, 'Oír lo que te dejaste dicho')));
}

// ------------------------------------------------------------------ 2. Revisar

function revisar(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  const previos = ctx.ix.intentos(p.id).filter((i) => i.id !== s.intentoId);
  const actual = ctx.ix.intentos(p.id).find((i) => i.id === s.intentoId);
  const anterior = previos.at(-1);
  const estado = estadoDeRepaso(previos);
  const respondio = Boolean(sinMarcas(s.texto) || s.audios?.length);
  s.dichas ??= [];

  const campo = (clave, rotulo, ayuda) => {
    const area = areaDeTexto({ id: clave, value: s[clave], placeholder: ayuda });
    area.addEventListener('input', () => { s[clave] = area.value; autoguardar(s); if (clave === 'correcta') { reunirIdeas(); pintarNotas(); } });
    return h('div.campo', h('label', { for: clave }, rotulo), area);
  };

  // --- La respuesta correcta, partida en ideas ---
  let ideas = partirEnIdeas(s.correcta);
  const lista = h('ul.ideas');
  const guia = h('p.nota');
  const marcables = h('div.pila.junta', guia, lista);
  const pintarIdeas = () => {
    marcables.hidden = !ideas.length;
    guia.textContent = !respondio ? 'Esto es lo que habría que decir.'
      : ideas.length > 1 ? 'Marca lo que sí dijiste, con esas palabras u otras.' : 'Márcala si la dijiste, con esas palabras u otras.';
    lista.replaceChildren(...ideas.map((idea) => {
      if (!respondio) return h('li.tuya', idea);
      const casilla = h('input', { type: 'checkbox', checked: s.dichas.includes(idea) });
      casilla.onchange = () => {
        s.dichas = ideas.filter((x) => (x === idea ? casilla.checked : s.dichas.includes(x)));
        autoguardar(s);
        pintarNotas();
      };
      // Los términos de esa idea que no están en lo escrito: una pista, no un veredicto.
      const faltan = s.texto.trim() ? faltantes(idea, `${p.texto} ${s.texto}`).slice(0, 5) : [];
      return h('li', h('label.idea', casilla, h('span', h('span.tuya', idea),
        faltan.length > 0 && h('span.nota', `${s.audios?.length ? 'En lo escrito no aparece' : 'No nombraste'}: ${faltan.join(', ')}`))));
    }));
  };
  const reunirIdeas = () => {
    const nuevas = partirEnIdeas(s.correcta);
    s.dichas = conservarMarcas(ideas, s.dichas, nuevas);
    ideas = nuevas;
    pintarIdeas();
  };

  // Si ya estaba escrita, la lista basta; el campo solo aparece para corregirla.
  const correcta = campo('correcta', 'Respuesta correcta', 'Pega o escribe lo que habría que decir. Mejor pocas frases.');
  const corregir = h('button.texto', {
    type: 'button',
    onclick: () => { correcta.hidden = false; corregir.remove(); titulo.remove(); correcta.querySelector('textarea').focus(); },
  }, 'Corregir la respuesta');
  const titulo = h('h2', 'Respuesta correcta');
  correcta.hidden = ideas.length > 0;

  // --- La calificación, hasta donde lo dicho la sostiene ---
  const motivo = h('p.motivo', { role: 'status' });
  const botones = h('div.calificar');
  let medida = null;
  const elegir = unaVez(async (valor) => {
    if (valor > medida.tope) return;
    await calificar(ctx, s, valor, ideas.map((texto) => ({ texto, dicha: respondio && s.dichas.includes(texto) })));
    await mostrar();
  });
  const opciones = previsiones(estado, ctx.hoy).map((c) => {
    const marca = h('span.solo-lector');
    const boton = h('button.secundario', { type: 'button', onclick: () => elegir(c.valor) },
      h('b', c.valor), h('span', c.nombre, marca), h('span', c.intervalo === 1 ? 'vuelve mañana' : `en ${c.intervalo} días`));
    return { valor: c.valor, boton, marca };
  });
  botones.append(...opciones.map((o) => o.boton));
  const pintarNotas = () => {
    medida = medir({ total: ideas.length, dichas: s.dichas.length, respondio });
    motivo.textContent = medida.motivo;
    for (const { valor, boton, marca } of opciones) {
      boton.disabled = valor > medida.tope;
      boton.classList.toggle('sugerida', valor === medida.sugerida);
      marca.textContent = valor === medida.sugerida ? ' (sugerida)' : '';
    }
  };
  pintarIdeas();
  pintarNotas();

  const vista = h('div.pila.amplia', { 'data-ancha': Boolean(anterior) },
    h('div.cabecera',
      // Ya calificada, lo respondido queda como fue: se puede corregir la nota, no la respuesta.
      actual
        ? h('button.texto', { type: 'button', onclick: () => elegir(Math.min(actual.calificacion, medida.tope)) }, s.repetida ? 'Volver al cierre' : 'Taparla y seguir')
        : h('button.texto', { type: 'button', onclick: unaVez(async () => { await cambiarPaso(s, 'responder'); await mostrar(); }) }, 'Volver a mi respuesta'),
      temporizador(s.finTemporizador)),
    h('h1.tuya', p.texto),
    // En el celular la respuesta va pegada a lo de hoy, que es con lo que se compara; en el
    // computador, lo de hoy y lo de antes van lado a lado.
    h(`div.comparar${anterior ? '.dos' : ''}`,
      h('div.bloque.ahora', h('h2', 'Hoy'),
        explicacion(s, 'Todavía no lo sabías. Intentarlo primero ayuda a fijar lo que leas ahora.')),
      h('div.pila.respuesta',
        ideas.length > 0 ? titulo : h('p', 'Ahora sí: consulta y corrige.'),
        correcta,
        marcables,
        ideas.length > 0 && corregir),
      anterior && h('div.bloque', h('h2', diaDe(anterior.fecha).replace(/^./, (c) => c.toUpperCase())),
        h('p.nota', resultado(anterior)),
        intentoCompleto(anterior, 'Esa vez no lo sabías.'))),
    h('details', { open: !s.correcta.trim() && Boolean(s.fuente || s.origen) },
      h('summary', s.fuente || s.origen ? 'Ver la fuente y de dónde viene' : 'Anotar la fuente o de dónde viene'),
      h('div.pila',
        campo('fuente', 'Fuente', 'Enlace, libro o página'),
        campo('origen', 'De dónde viene', 'El origen de la palabra o de la idea, si lo encontraste'))),
    h('div.pila',
      h('h2', '¿Qué tal lo explicaste?'),
      motivo,
      botones));
  vista.addEventListener('keydown', (e) => {
    if (/^[1-4]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.closest('textarea, input:not([type=checkbox])')) elegir(Number(e.key));
  });
  return vista;
}

// ------------------------------------------------------- 3. Repetir, si no salió

/**
 * Con la respuesta recién leída y ya tapada, se explica otra vez. No cambia la nota ni la
 * fecha: sirve para irse habiéndola dicho bien una vez. Se puede saltar.
 */
function repetir(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  s.segundo ??= '';
  const area = areaDeTexto({ id: 'segundo', value: s.segundo });
  const listo = h('button.principal', { type: 'button' }, 'Listo');
  const saltar = h('button.texto', { type: 'button' }, 'Saltar esta vez');
  const rotular = () => {
    const hay = Boolean(s.segundo.trim() || s.segundoAudios.length);
    listo.disabled = !hay;
    saltar.hidden = hay;
  };
  const voz = panelDeVoz(s, { clave: 'segundoAudios', rotulo: 'Hablar', otraVez: 'Hablar más', maximo: MAX_SEGUNDOS, alCambiar: rotular });
  area.addEventListener('input', () => { s.segundo = area.value; rotular(); autoguardar(s); });
  const seguir = unaVez(async () => { await voz.terminar(); await terminarSegundo(ctx, s); await mostrar(); });
  listo.onclick = seguir;
  saltar.onclick = seguir;
  rotular();

  const vista = h('div.pila.responder',
    h('div.cabecera',
      h('button.texto', { type: 'button', onclick: unaVez(async () => { await voz.terminar(); await cambiarPaso(s, 'revisar'); await mostrar(); }) }, 'Ver la respuesta'),
      temporizador(s.finTemporizador)),
    h('h1.tuya', p.texto),
    h('p.reto', 'La respuesta ya está tapada. Explícala otra vez, con tus palabras.'),
    h('div.campo.llena', h('label', { for: 'segundo' }, 'Segundo intento'), area),
    voz.clips,
    saltar,
    h('div.barra-inferior.corta', voz.boton, listo)); // una sola fila: con el teclado abierto queda más campo
  vista.style.flex = '1';
  vista.alMostrar = () => { if (matchMedia('(pointer: fine)').matches) area.focus(); };
  return conAtajo(vista, () => { if (!listo.disabled) seguir(); });
}

// ------------------------------------------------------------------- 4. Cerrar

function cierre(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  s.siguiente ??= siguientePropuesta(ctx, s);
  const heredada = s.siguiente && buscarIgual(ctx.ix, s.siguiente);
  // Tras un repaso, lo que se dejó dicho para la pendiente sigue sirviendo: no hay que
  // escribir otra pista, y cerrar es un solo toque.
  const pista = heredada && heredada !== p.id && pistaDe(ctx.ix, heredada);
  const yaCerrable = () => Boolean(pista) && buscarIgual(ctx.ix, s.siguiente) === heredada;

  const quede = areaDeTexto({ id: 'quede', value: s.dondeQuede, placeholder: 'Entendí…, me falta…' });
  const siguiente = areaDeTexto({ id: 'siguiente', value: s.siguiente, placeholder: '¿Por qué…?' });
  const enlazar = h('input', { type: 'checkbox', checked: s.enlazar });
  const deCual = h('span');
  const casilla = h('label.casilla', enlazar, deCual);
  const error = h('p.error', { hidden: true, role: 'alert' });

  // Un minuto basta: es una pista, no otra explicación.
  const mensaje = panelDeVoz(s, {
    clave: 'mensaje', rotulo: 'O dímelo en voz alta', maximo: MAX_MENSAJE, clase: 'secundario', alCambiar: () => { error.hidden = true; },
  });

  const comienzos = arranques(siguiente);
  const campoQuede = h('div.campo', h('label', { for: 'quede' }, 'Dónde quedé'), quede, mensaje.boton, mensaje.clips);
  // Con una pista vigente, escribir otra es opcional y queda plegado.
  const otraPista = h('details', { open: Boolean(s.dondeQuede || s.mensaje.length) }, h('summary', 'Dejar otra pista'));
  if (pista) otraPista.append(campoQuede);
  const refrescar = () => {
    const texto = siguiente.value.trim();
    casilla.hidden = !texto || Boolean(buscarIgual(ctx.ix, texto));
    const origen = ctx.ix.vivas.get(s.padreSiguiente);
    deCual.textContent = origen && origen !== p ? `Sale de «${origen.texto}»` : 'Sale de la pregunta que acabo de trabajar';
    comienzos.hidden = Boolean(texto); // ya no hacen falta: el botón de cerrar queda más cerca
  };
  quede.addEventListener('input', () => { s.dondeQuede = quede.value; error.hidden = true; autoguardar(s); });
  siguiente.addEventListener('input', () => { s.siguiente = siguiente.value; error.hidden = true; refrescar(); autoguardar(s); });
  enlazar.onchange = () => { s.enlazar = enlazar.checked; autoguardar(s); };
  refrescar();

  const terminar = unaVez(async () => {
    await mensaje.terminar();
    const falla = !s.dondeQuede.trim() && !s.mensaje.length && !yaCerrable()
      ? [quede, 'Falta «Dónde quedé». Media frase, escrita o hablada, alcanza: es la pista para volver.']
      : !estaCompleta(s.siguiente) && [siguiente, 'Falta la siguiente pregunta. Es lo primero que verás al volver.'];
    if (falla) {
      error.textContent = falla[1];
      error.hidden = false;
      falla[0].focus();
      return;
    }
    // Este toque sirve también para renovar el permiso de la carpeta, si se eligió una.
    // El cierre no espera la respuesta ni depende de ella.
    pedirPermiso(ctx);
    await cerrar(ctx, s);
    await irSinHistorial('listo');
  });

  /** Escribe la siguiente pregunta; `de` es la que la provocó, si no fue la última. */
  const usar = (texto, de = null) => {
    mostrarCampo();
    otraPista.open = true;
    s.padreSiguiente = de;
    escribir(siguiente, texto);
    siguiente.focus();
    siguiente.setSelectionRange(texto.length, texto.length);
  };

  // Lo que quedó abierto en esta sesión: atascos con nota y porqués sin responder.
  const hechas = s.hechas.flatMap((id) => ctx.ix.intentos(id).filter((i) => i.sesionId === s.id));
  const enJuego = s.intentoId ? hechas : [...hechas, { ...s, preguntaId: p.id }];
  const nuevas = (lista) => [...new Map(lista.filter(([t]) => t && !buscarIgual(ctx.ix, t)).map((x) => [x[0], x])).values()];
  const notas = nuevas(enJuego.flatMap((i) => i.trabas.map((t) => [t.nota, i.preguntaId])));
  const abiertos = nuevas(enJuego.map((i) => [porqueAbierto(i.texto), i.preguntaId])).filter(([t]) => t !== s.siguiente);
  const propuesta = porqueAbierto(s.texto) === s.siguiente && s.siguiente;
  const otras = abiertas(ctx.ix).filter((id) => id !== p.id && id !== heredada).slice(0, 3);
  const quedan = vencidas(ctx.ix, ctx.hoy).filter((id) => id !== p.id);
  const fichas = (lista, alUsar) => h('div.fichas', lista.map(([t, de]) => h('button.ficha', { type: 'button', onclick: () => alUsar(t, de) }, t)));

  // La que ya estaba abierta se lee, no se edita: basta dejarla o pedir otra.
  const campoSiguiente = h('div.campo', { hidden: Boolean(heredada) }, h('label', { for: 'siguiente' }, 'Siguiente pregunta'),
    propuesta && h('p.nota', 'Hasta ahí llegaron tus porqués. Cámbiala si no suena como tuya.'),
    siguiente, casilla, comienzos);
  const espera = heredada && h('div.pila.junta', h('h2', 'Te espera'), h('p.tuya', s.siguiente),
    pista && dondeQuedaste(pista),
    h('button.texto', { type: 'button', onclick: () => usar('') }, 'Poner otra pregunta'));
  const encabezado = h('div.pila.junta');
  const encabezar = (listo) => encabezado.replaceChildren(
    h('h1', listo ? 'Ya puedes cerrar' : 'Dos líneas y cierras'),
    h('p.tenue', listo ? 'Lo que dejaste abierto sigue esperándote.' : 'Se las dejas a quien va a volver: tú.'));
  encabezar(Boolean(pista));
  function mostrarCampo() {
    encabezar(false); // con otra pregunta, la pista de antes ya no sirve
    campoSiguiente.hidden = false;
    if (espera) espera.hidden = true;
  }

  return conAtajo(h('div.pila.amplia',
    h('div.cabecera',
      s.intentoId
        ? h('button.texto', { type: 'button', onclick: unaVez(async () => { await mensaje.terminar(); await cambiarPaso(s, 'revisar'); await mostrar(); }) }, 'Corregir la calificación')
        : h('button.texto', { type: 'button', onclick: unaVez(async () => { await mensaje.terminar(); await cambiarPaso(s, 'responder'); await mostrar(); }) }, 'Seguir respondiendo'),
      temporizador(s.finTemporizador)),
    encabezado,
    s.intentoId && seResiste(ctx.ix.intentos(p.id)) && h('p.reto', 'Esta ya no salió tres veces seguidas. Suele servir preguntar algo más pequeño: ¿qué parte falta?'),
    pista ? [espera, campoSiguiente, otraPista] : [campoQuede, espera, campoSiguiente],
    abiertos.length > 0 && h('div.pila.junta', h('p.nota', 'Hasta aquí llegaron tus porqués. Puede ser la siguiente:'), fichas(abiertos, usar)),
    notas.length > 0 && h('div.pila.junta', h('p.nota', 'Lo que te trabó puede ser la siguiente:'), fichas(notas, usar)),
    otras.length > 0 && h('details', h('summary', 'Elegir una que ya tienes abierta'),
      fichas(otras.map((id) => [ctx.ix.vivas.get(id).texto]), usar)),
    error,
    h('button.principal', { type: 'button', onclick: terminar }, 'Cerrar sesión'),
    s.intentoId && quedan.length > 0 && h('button.texto', {
      type: 'button',
      onclick: unaVez(async () => { await mensaje.terminar(); await seguirCon(ctx, s, quedan[0]); await mostrar(); }),
    }, `Antes de cerrar, repasar otra (${plural(quedan.length, 'queda', 'quedan')})`)), terminar);
}

// ---------------------------------------------------------------- 5. Despedida

export function listo(ctx) {
  const ultima = ctx.ix.sesiones.at(-1);
  const siguiente = ctx.ix.vivas.get(ultima?.siguienteId);
  if (!siguiente) return irSinHistorial('inicio');
  const [palabra, origen] = PALABRAS[(ctx.ix.sesiones.length - 1) % PALABRAS.length];
  const trabajadas = ultima.preguntaIds.filter((id) => ctx.ix.vivas.has(id)).map((id) => {
    const intentos = ctx.ix.intentos(id);
    const antes = dominio(estadoDeRepaso(intentos.filter((i) => i.sesionId !== ultima.id)));
    const estado = ctx.ix.estados.get(id);
    const dichos = intentos.filter((i) => i.sesionId === ultima.id).at(-1);
    return { p: ctx.ix.vivas.get(id), hondo: profundidad(dichos?.texto ?? ''), estado, subio: dominio(estado) > antes && antes > 0 };
  }).filter(({ estado }) => estado && !estaVencida(estado, ctx.hoy));

  // El árbol crece delante de ti: solo lo que cambió en esta sesión.
  const arbol = paisaje(ctx.ix, { siguiente: siguiente.id, clase: '.bajo' });
  const primero = arbol.momentos.findIndex((m) => m >= ultima.inicio);

  const vista = h('div.pila.amplia',
    h('h1', 'Listo. Puedes cerrar la aplicación.'),
    arbol.el,
    h('div.pila.junta', h('p.tenue', 'Cuando vuelvas te espera:'), h('p.tuya.grande', siguiente.texto)),
    trabajadas.length > 0 && h('ul.pila.junta.nota',
      trabajadas.map(({ p, estado, subio, hondo }) => h('li', `«${p.texto}» ${subio ? `subió a ${DOMINIOS[dominio(estado)].toLowerCase()} y ` : ''}vuelve ${relativo(estado.vence, ctx.hoy)}.`
        + (hondo > 1 ? ` Bajaste ${hondo} porqués seguidos.` : '')))),
    ctx.ajuste('palabras', true) && h('div.pila.junta.palabra', h('h2', palabra), h('p', origen),
      h('a.texto', { href: '#/nueva' }, 'Me dejó una pregunta')),
    h('div.fila',
      h('a.boton.secundario', { href: '#/inicio' }, 'Ir al inicio'),
      sePuedeInstalar() && h('button.secundario', { type: 'button', onclick: instalar }, 'Instalar en este aparato')));
  vista.alMostrar = () => { if (primero >= 0) arbol.animar(primero - 1, 2600); };
  return vista;
}
