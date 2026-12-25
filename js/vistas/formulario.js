// Crear y editar preguntas.

import { h, areaDeTexto, avisar, guardarPronto, guardarYa } from '../dom.js';
import { guardar, guardarAjuste, nuevoId } from '../bd.js';
import { buscarIgual, descendientes } from '../cola.js';
import { ir, irSinHistorial } from '../app.js';
import { faltaCerrar, persistir } from '../sesion.js';
import { arranques, elegirPadre, estaCompleta } from './comunes.js';

export function nueva(ctx, padreId) {
  const campos = formulario(ctx, { padreId });
  const vista = h('div.pila.amplia', h('h1', 'Nueva pregunta'), campos);
  vista.alMostrar = campos.enfocar;
  return vista;
}

export function editar(ctx, id) {
  const p = ctx.ix.vivas.get(id);
  if (!p) return irSinHistorial('arbol');
  return h('div.pila.amplia', h('h1', 'Editar pregunta'), formulario(ctx, { p }));
}

export function formulario(ctx, { p = null, padreId = null, primera = false } = {}) {
  const compartido = p ? null : sessionStorage.getItem('compartido');
  const borrador = p ? null : ctx.ajuste('nueva', null);
  const datos = {
    texto: p?.texto ?? borrador?.texto ?? '',
    fuente: p?.fuente ?? compartido ?? borrador?.fuente ?? '',
    padreId: p ? ctx.ix.padreDe.get(p.id) : (ctx.ix.vivas.has(padreId) ? padreId : null),
    temaId: null,
  };
  // El primero que siga existiendo: el suyo, el del padre, el último usado o el primero de la lista.
  datos.temaId = [p?.temaId, ctx.ix.vivas.get(datos.padreId)?.temaId, !p && ctx.ajuste('ultimoTema'), !p && ctx.ix.temas[0]?.id]
    .find((id) => ctx.ix.temas.some((t) => t.id === id)) ?? null;
  if (compartido) sessionStorage.removeItem('compartido');

  const conservar = () => { if (!p) guardarPronto('nueva', () => guardarAjuste('nueva', { texto: datos.texto, fuente: datos.fuente })); };
  const texto = areaDeTexto({ id: 'texto', value: datos.texto, placeholder: primera ? '¿Por qué reiniciar arregla tantas cosas?' : '¿Por qué…?' });
  const fuente = areaDeTexto({ id: 'fuente', value: datos.fuente, placeholder: 'Enlace, libro o frase que la provocó' });
  const error = h('p.error', { hidden: true, role: 'alert' });
  texto.addEventListener('input', () => { datos.texto = texto.value; error.hidden = true; conservar(); });
  fuente.addEventListener('input', () => { datos.fuente = fuente.value; conservar(); });
  if (compartido) conservar();

  // --- Tema ---
  const temas = h('div.fichas', { role: 'radiogroup', 'aria-label': 'Tema' });
  const pintarTemas = () => temas.replaceChildren(
    ...ctx.ix.temas.map((t) => h('label.ficha',
      h('input', { type: 'radio', name: 'tema', checked: t.id === datos.temaId, onchange: () => { datos.temaId = t.id; resumir(); } }), t.nombre)),
    h('button.ficha', { type: 'button', onclick: () => { otro.hidden = false; otro.focus(); } }, 'Otro tema'));
  const otro = h('input', { type: 'text', hidden: true, maxlength: 40, placeholder: 'Nombre del tema', 'aria-label': 'Nombre del tema nuevo' });
  const crearTema = async () => {
    const nombre = otro.value.trim();
    otro.value = '';
    otro.hidden = true;
    if (!nombre) return;
    let t = ctx.ix.temas.find((x) => x.nombre.toLowerCase() === nombre.toLowerCase());
    if (!t) {
      t = { id: nuevoId(), nombre, orden: ctx.datos.temas.length, modificada: Date.now(), borrada: null };
      await guardar({ temas: [t] });
      ctx.ix.temas.push(t);
      ctx.datos.temas.push(t);
    }
    datos.temaId = t.id;
    pintarTemas();
    resumir();
  };
  otro.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); otro.blur(); } };
  // Tocar «Guardar» también saca el cursor de aquí: el envío espera a que el tema exista.
  let creando = Promise.resolve();
  otro.onblur = () => { creando = crearTema(); };
  // Plegado dice lo elegido; así capturar una idea es escribir y guardar.
  const resumen = h('summary');
  const resumir = () => {
    const partes = [ctx.ix.temas.find((t) => t.id === datos.temaId)?.nombre ?? 'Sin tema'];
    if (datos.padreId) partes.push('sale de otra pregunta');
    if (datos.fuente.trim()) partes.push('con fuente');
    resumen.textContent = `${partes.join(', ')}. Cambiar`;
  };
  pintarTemas();

  // --- Pregunta padre ---
  const padre = h('button.secundario', {
    type: 'button',
    onclick: async () => {
      const excluir = p ? new Set([p.id, ...descendientes(ctx.ix, p.id)]) : new Set();
      const elegida = await elegirPadre(ctx, excluir);
      if (elegida !== undefined) { datos.padreId = elegida; pintarPadre(); }
    },
  });
  const pintarPadre = () => {
    padre.replaceChildren(datos.padreId
      ? h('span.tuya', ctx.ix.vivas.get(datos.padreId).texto)
      : 'De ninguna. Tocar para elegir');
    padre.style.textAlign = 'left';
    resumir();
  };
  pintarPadre();

  let enCurso = false;
  const enviar = async (responder) => {
    if (enCurso) return;
    if (!estaCompleta(datos.texto)) {
      error.textContent = 'Escribe la pregunta completa antes de guardarla.';
      error.hidden = false;
      texto.focus();
      return;
    }
    const igual = buscarIgual(ctx.ix, datos.texto);
    if (igual && igual !== p?.id) {
      error.replaceChildren('Ya tienes esa pregunta. ', h('a', { href: `#/pregunta/${igual}` }, 'Verla'));
      error.hidden = false;
      return;
    }
    enCurso = true;
    try {
      if (document.activeElement === otro) otro.blur();
      await creando;
      await guardarYa();
      const ahora = Date.now();
      const registro = {
        correcta: '', origen: '', borrada: null, creada: ahora, ...p,
        id: p?.id ?? nuevoId(), texto: datos.texto.trim(), fuente: datos.fuente.trim(),
        temaId: datos.temaId, padreId: datos.padreId, modificada: ahora,
      };
      await guardar({ preguntas: [registro], ajustes: [{ clave: 'ultimoTema', valor: datos.temaId }] }, p ? [] : ['nueva']);
      // Si esa pregunta está a medio revisar, su sesión ya cargó la fuente anterior y la devolvería.
      if (p && ctx.sesion?.preguntaId === p.id && ctx.sesion.fuente === p.fuente) await persistir(Object.assign(ctx.sesion, { fuente: registro.fuente }));
      if (responder) ir(`retomar/${registro.id}`);
      else if (p) irSinHistorial(`pregunta/${p.id}`);
      else {
        // Con un cierre pendiente la aplicación vuelve a él: «Verla» no llevaría a ninguna parte.
        const verla = faltaCerrar(ctx.sesion) ? [] : ['Verla', () => ir(`pregunta/${registro.id}`)];
        ir('inicio');
        avisar('Pregunta guardada en tu árbol.', ...verla);
      }
    } finally { enCurso = false; }
  };

  const vista = h('form.pila.amplia', { onsubmit: (e) => { e.preventDefault(); enviar(primera); } },
    h('div.campo', h('label', { for: 'texto' }, primera ? 'Tu primera pregunta' : 'Pregunta'), texto, arranques(texto)),
    error,
    h('details', { open: Boolean(p || compartido) }, resumen, h('div.pila.amplia',
      h('div.campo', h('span.rotulo', 'Tema'), temas, otro),
      ctx.ix.vivas.size > (p ? 1 : 0) && h('div.campo', h('span.rotulo', '¿De cuál sale?'), padre),
      h('div.campo', h('label', { for: 'fuente' }, 'De dónde salió'), fuente))),
    p
      ? h('button.principal', { type: 'submit' }, 'Guardar cambios')
      : h('div.pila', primera
        ? h('button.principal', { type: 'submit' }, 'Guardar y responder')
        : [h('button.principal', { type: 'submit' }, 'Guardar'),
          !ctx.sesion && h('button.secundario', { type: 'button', onclick: () => enviar(true) }, 'Guardar y responder ahora')]));
  // Capturar una idea debe ser inmediato: el teclado ya listo.
  vista.enfocar = () => { texto.focus(); texto.setSelectionRange(texto.value.length, texto.value.length); };
  return vista;
}
