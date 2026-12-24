// Los tres pasos de una sesión (responder, revisar, cerrar) y la despedida.

import { h, svg, areaDeTexto, dialogo, guardarPronto, guardarYa } from '../dom.js';
import { vencidas, camino, abiertas, buscarIgual } from '../cola.js';
import { estadoDeRepaso, previsiones, dominio, estaVencida } from '../repaso.js';
import { relativo } from '../fechas.js';
import { persistir, pasarARevisar, cambiarPaso, calificar, parar, siguientePropuesta, cerrar, empezar } from '../sesion.js';
import { temporizador } from '../temporizador.js';
import { PALABRAS } from '../palabras.js';
import { irSinHistorial, mostrar, sePuedeInstalar, instalar } from '../app.js';
import { arranques, conTrabas, diaDe, escribir, estaCompleta, nombreTema, plural } from './comunes.js';

export function sesion(ctx) {
  const s = ctx.sesion;
  if (!s) return irSinHistorial('inicio');
  return { responder, revisar, cierre }[s.paso](ctx, s);
}

const autoguardar = (s) => guardarPronto('sesion', () => persistir(s));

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
  const ultima = ctx.ix.sesiones.at(-1);
  const padre = ctx.ix.padreDe.get(p.id);
  const delPadre = padre && ctx.ix.intentos(padre).at(-1);

  const area = areaDeTexto({ id: 'respuesta', value: s.texto });
  const lista = h('ul.trabas.nota');
  const avanzar = h('button.principal', { type: 'button' });
  const rotular = () => { avanzar.textContent = s.texto.trim() ? 'Revisar' : 'Todavía no lo sé'; };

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

  const seguir = unaVez(async () => { await pasarARevisar(ctx, s); await mostrar(); });
  avanzar.onclick = seguir;
  rotular();
  pintarTrabas();

  const vista = h('div.pila.responder',
    h('div.cabecera',
      h('button.texto', {
        type: 'button',
        onclick: unaVez(async () => { if (await parar(s)) await mostrar(); else await irSinHistorial('inicio'); }),
      }, 'Parar aquí'),
      temporizador(s.finTemporizador)),
    h('h1.tuya', p.texto),
    previos.length
      ? h('p.nota', `La explicaste ${diaDe(previos.at(-1).fecha)}. Hazlo otra vez sin mirar; al terminar verás las dos para comparar.`)
      : ultima?.siguienteId === p.id && ultima.dondeQuede && h('p.nota', 'Quedaste en: ', h('span.tuya', ultima.dondeQuede)),
    !previos.length && delPadre?.texto && h('details',
      h('summary', 'Lo que explicaste en la pregunta anterior'),
      h('div.bloque', h('p.nota', ctx.ix.vivas.get(padre).texto), conTrabas(delPadre.texto, delPadre.trabas))),
    h('div.campo', h('label', { for: 'respuesta' }, 'Explícalo como si se lo contaras a un niño de 8 años'), area),
    lista,
    h('div.barra-inferior',
      h('button.secundario', { type: 'button', onclick: marcar }, 'Me trabé aquí'), avanzar));
  vista.style.flex = '1';
  vista.alMostrar = () => {
    // En el celular el teclado taparía la pregunta; ahí se toca el campo cuando se quiera.
    if (matchMedia('(pointer: fine)').matches) { area.focus(); area.setSelectionRange(area.value.length, area.value.length); }
  };
  return conAtajo(vista, seguir);
}

// ------------------------------------------------------------------ 2. Revisar

function revisar(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  const previos = ctx.ix.intentos(p.id).filter((i) => i.id !== s.intentoId);
  const anterior = previos.at(-1);
  const estado = estadoDeRepaso(previos);

  const campo = (clave, rotulo, ayuda) => {
    const area = areaDeTexto({ id: clave, value: s[clave], placeholder: ayuda });
    area.addEventListener('input', () => { s[clave] = area.value; autoguardar(s); });
    return h('div.campo', h('label', { for: clave }, rotulo), area);
  };
  const elegir = unaVez(async (valor) => { await calificar(ctx, s, valor); await mostrar(); });

  const vista = h('div.pila.amplia', { 'data-ancha': Boolean(anterior) },
    h('div.cabecera',
      h('button.texto', { type: 'button', onclick: unaVez(async () => { await cambiarPaso(s, 'responder'); await mostrar(); }) }, 'Volver a mi respuesta'),
      temporizador(s.finTemporizador)),
    h('h1.tuya', p.texto),
    h(`div.comparar${anterior ? '.dos' : ''}`,
      h('div.bloque.ahora', h('h2', 'Hoy'),
        s.texto.trim() || s.trabas.length ? conTrabas(s.texto, s.trabas) : h('p.tenue', 'Todavía no lo sabías. Intentarlo primero ayuda a fijar lo que leas ahora.')),
      anterior && h('div.bloque', h('h2', diaDe(anterior.fecha).replace(/^./, (c) => c.toUpperCase())),
        anterior.texto.trim() ? conTrabas(anterior.texto, anterior.trabas) : h('p.tenue', 'Esa vez no lo sabías.'))),
    h('div.pila',
      h('p', 'Ahora sí: consulta y corrige.'),
      campo('correcta', 'Respuesta correcta', 'Pega o escribe lo que te faltaba'),
      campo('fuente', 'Fuente', 'Enlace, libro o página'),
      campo('origen', 'De dónde viene', 'El origen de la palabra o de la idea, si lo encontraste')),
    h('div.pila',
      h('h2', '¿Qué tal lo explicaste?'),
      h('div.calificar', previsiones(estado, ctx.hoy).map((c) => h('button.secundario', { type: 'button', onclick: () => elegir(c.valor) },
        h('b', c.valor), h('span', c.nombre), h('span', c.intervalo === 1 ? 'vuelve mañana' : `en ${c.intervalo} días`))))));
  vista.addEventListener('keydown', (e) => {
    if (/^[1-4]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.closest('textarea, input')) elegir(Number(e.key));
  });
  return vista;
}

// ------------------------------------------------------------------- 3. Cerrar

function cierre(ctx, s) {
  const p = ctx.ix.vivas.get(s.preguntaId);
  s.siguiente ??= siguientePropuesta(ctx, s);
  const heredada = s.siguiente && buscarIgual(ctx.ix, s.siguiente);

  const quede = areaDeTexto({ id: 'quede', value: s.dondeQuede, placeholder: 'Entendí…, me falta…' });
  const siguiente = areaDeTexto({ id: 'siguiente', value: s.siguiente, placeholder: '¿Por qué…?' });
  const enlazar = h('input', { type: 'checkbox', checked: s.enlazar });
  const casilla = h('label.casilla', enlazar, h('span', 'Sale de la pregunta que acabo de trabajar'));
  const error = h('p.error', { hidden: true, role: 'alert' });

  const refrescar = () => { casilla.hidden = !siguiente.value.trim() || Boolean(buscarIgual(ctx.ix, siguiente.value)); };
  quede.addEventListener('input', () => { s.dondeQuede = quede.value; error.hidden = true; autoguardar(s); });
  siguiente.addEventListener('input', () => { s.siguiente = siguiente.value; error.hidden = true; refrescar(); autoguardar(s); });
  enlazar.onchange = () => { s.enlazar = enlazar.checked; autoguardar(s); };
  refrescar();

  const terminar = unaVez(async () => {
    const falla = !s.dondeQuede.trim()
      ? [quede, 'Falta «Dónde quedé». Media frase alcanza: es la pista para volver.']
      : !estaCompleta(s.siguiente) && [siguiente, 'Falta la siguiente pregunta. Es lo primero que verás al volver.'];
    if (falla) {
      error.textContent = falla[1];
      error.hidden = false;
      falla[0].focus();
      return;
    }
    await cerrar(ctx, s);
    await irSinHistorial('listo');
  });

  const usar = (texto) => { escribir(siguiente, texto); siguiente.focus(); siguiente.setSelectionRange(texto.length, texto.length); };
  const notas = s.trabas.filter((t) => t.nota && !buscarIgual(ctx.ix, t.nota));
  const otras = abiertas(ctx.ix).filter((id) => id !== p.id && id !== heredada).slice(0, 3);
  const quedan = vencidas(ctx.ix, ctx.hoy).filter((id) => id !== p.id);

  return conAtajo(h('div.pila.amplia',
    h('div.cabecera',
      s.intentoId
        ? h('button.texto', { type: 'button', onclick: unaVez(async () => { await cambiarPaso(s, 'revisar'); await mostrar(); }) }, 'Corregir la calificación')
        : h('button.texto', { type: 'button', onclick: unaVez(async () => { await cambiarPaso(s, 'responder'); await mostrar(); }) }, 'Seguir respondiendo'),
      temporizador(s.finTemporizador)),
    h('div.pila.junta', h('h1', 'Dos líneas y cierras'), h('p.tenue', 'Se las dejas a quien va a volver: tú.')),
    h('div.campo', h('label', { for: 'quede' }, 'Dónde quedé'), quede),
    h('div.campo', h('label', { for: 'siguiente' }, 'Siguiente pregunta'),
      heredada && h('p.nota', 'Es la que tenías abierta. Déjala o escribe otra.'),
      siguiente, casilla),
    notas.length > 0 && h('div.pila.junta', h('p.nota', 'Lo que te trabó puede ser la siguiente:'),
      h('div.fichas', notas.map((t) => h('button.ficha', { type: 'button', onclick: () => usar(t.nota) }, t.nota)))),
    arranques(siguiente),
    otras.length > 0 && h('details', h('summary', 'Elegir una que ya tienes abierta'),
      h('div.fichas', otras.map((id) => ctx.ix.vivas.get(id).texto).map((t) => h('button.ficha', { type: 'button', onclick: () => usar(t) }, t)))),
    error,
    h('button.principal', { type: 'button', onclick: terminar }, 'Cerrar sesión'),
    s.intentoId && quedan.length > 0 && h('button.texto', {
      type: 'button',
      onclick: unaVez(async () => {
        await guardarYa();
        // Misma sesión, otra pregunta: el cierre se hace una sola vez, al final.
        s.paso = 'responder';
        s.texto = '';
        s.siguiente = null;
        await empezar(ctx, quedan[0]);
        await mostrar();
      }),
    }, `Antes de cerrar, repasar otra (${plural(quedan.length, 'queda', 'quedan')})`)), terminar);
}

// ---------------------------------------------------------------- 4. Despedida

export function listo(ctx) {
  const ultima = ctx.ix.sesiones.at(-1);
  const siguiente = ctx.ix.vivas.get(ultima?.siguienteId);
  if (!siguiente) return irSinHistorial('inicio');
  const [palabra, origen] = PALABRAS[(ctx.ix.sesiones.length - 1) % PALABRAS.length];
  const trabajadas = ultima.preguntaIds
    .map((id) => [ctx.ix.vivas.get(id), ctx.ix.estados.get(id)])
    .filter(([p, e]) => p && e && !estaVencida(e, ctx.hoy));

  return h('div.pila.amplia',
    h('h1', 'Listo. Puedes cerrar la aplicación.'),
    brote(ctx, siguiente.id),
    h('div.pila.junta', h('p.tenue', 'Cuando vuelvas te espera:'), h('p.tuya', siguiente.texto)),
    trabajadas.length > 0 && h('ul.pila.junta.nota', trabajadas.map(([p, e]) => h('li', `«${p.texto}» vuelve ${relativo(e.vence, ctx.hoy)}.`))),
    ctx.ajuste('palabras', true) && h('div.pila.junta.palabra', h('h2', palabra), h('p', origen),
      h('a.texto', { href: '#/nueva' }, 'Me dejó una pregunta')),
    h('div.fila',
      h('a.boton.secundario', { href: '#/inicio' }, 'Ir al inicio'),
      sePuedeInstalar() && h('button.secundario', { type: 'button', onclick: instalar }, 'Instalar en este aparato')));
}

/** El camino hasta la nueva pregunta, dibujado como una rama que acaba de crecer. */
function brote(ctx, id) {
  const ids = camino(ctx.ix, id).slice(-6);
  const paso = 52;
  const x = (n) => 14 + n * paso;
  const alto = 28 + (ids.length - 1) * 20;
  const y = (n) => alto - 14 - n * 20;
  const dibujo = svg('svg', { class: 'brote', viewBox: `0 0 300 ${alto}`, 'aria-hidden': 'true' });
  ids.forEach((_, n) => {
    if (!n) return;
    const nueva = n === ids.length - 1;
    dibujo.append(svg('path', {
      class: `rama${nueva ? ' nueva' : ''}`, pathLength: 1, 'stroke-width': Math.max(2, 8 - n * 1.2),
      d: `M${x(n - 1)} ${y(n - 1)} C${x(n - 1) + 22} ${y(n - 1)} ${x(n) - 18} ${y(n) + 4} ${x(n)} ${y(n)}`,
    }));
  });
  ids.forEach((q, n) => {
    const nueva = n === ids.length - 1;
    const grupo = svg('g', nueva ? { class: 'yema' } : {});
    grupo.append(svg('circle', { class: `n${dominio(ctx.ix.estados.get(q))}`, cx: x(n), cy: y(n), r: 8 }));
    if (nueva) grupo.append(svg('circle', { class: 'sigue', cx: x(n), cy: y(n), r: 12 }));
    dibujo.append(grupo);
  });
  return dibujo;
}
