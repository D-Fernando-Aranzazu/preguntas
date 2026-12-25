// Arranque y rutas. Cada pantalla vive en js/vistas/ y recibe un contexto `ctx`
// con los datos recién leídos; ninguna guarda estado propio entre visitas.

import { leerAjustes, leerTodo } from './bd.js';
import { indexar } from './cola.js';
import { dia } from './fechas.js';
import { avisar, guardarYa, h } from './dom.js';
import { faltaCerrar } from './sesion.js';
import { copiar } from './carpeta.js';
import { inicio, diez, retomar } from './vistas/inicio.js';
import { sesion, listo } from './vistas/sesion.js';
import { nueva, editar } from './vistas/formulario.js';
import { arbol } from './vistas/arbol.js';
import { pregunta } from './vistas/pregunta.js';
import { libro } from './vistas/libro.js';
import { repasos } from './vistas/repasos.js';
import { ajustes } from './vistas/ajustes.js';

const RUTAS = { inicio, diez, retomar, sesion, listo, nueva, editar, arbol, libro, pregunta, repasos, ajustes };
const PESTANAS = { inicio: 'inicio', nueva: 'nueva', arbol: 'arbol', libro: 'arbol', pregunta: 'arbol', ajustes: 'ajustes' };

const vista = document.getElementById('vista');
const nav = document.getElementById('navegacion');
let turno = 0;
let mostrada = '#/inicio'; // la ruta que de verdad está en pantalla
let sesionMostrada = null;

export async function leerContexto() {
  const datos = await leerTodo();
  const mapa = new Map(datos.ajustes.map((a) => [a.clave, a.valor]));
  const ix = indexar(datos);
  let s = mapa.get('sesionActiva') ?? null;
  sesionMostrada = s;
  // Si su pregunta ya no existe (se borró o cambió la copia), esa sesión no se puede seguir.
  if (s && !ix.vivas.has(s.preguntaId)) s = null;
  return {
    datos, ix, sesion: s, hoy: dia(),
    ajuste: (clave, porDefecto) => (mapa.has(clave) ? mapa.get(clave) : porDefecto),
  };
}

export function ir(ruta) {
  if (location.hash === `#/${ruta}`) return mostrar();
  location.hash = `#/${ruta}`;
  return undefined;
}

/** Cambia de ruta sin dejar rastro en el botón Atrás. */
export function irSinHistorial(ruta) {
  history.replaceState(null, '', `#/${ruta}`);
  return mostrar();
}

export async function mostrar() {
  const mio = ++turno;
  try {
    await guardarYa();
  } catch (error) {
    // Cambiar de pantalla borraría lo que no se pudo guardar: se queda donde está.
    if (mio !== turno) return;
    history.replaceState(null, '', mostrada);
    avisarFallo(error);
    return;
  }
  try {
    const [nombre = 'inicio', parametro] = location.hash.replace(/^#\/?/, '').split('/');
    const ctx = await leerContexto();
    if (mio !== turno) return;

    // El cierre es obligatorio: mientras falte, la app vuelve ahí. Capturar una
    // pregunta nueva sí se permite, para no perder una idea.
    if (faltaCerrar(ctx.sesion) && !['sesion', 'nueva'].includes(nombre)) {
      irSinHistorial('sesion');
      return;
    }
    const ruta = Object.hasOwn(RUTAS, nombre) ? nombre : 'inicio';
    const contenido = await RUTAS[ruta](ctx, parametro && decodeURIComponent(parametro));
    if (mio !== turno || !contenido) return;

    const enfocada = ruta === 'sesion' || ruta === 'listo';
    nav.hidden = enfocada;
    vista.className = [enfocada && 'sin-nav', 'ancha' in contenido.dataset && 'ancha'].filter(Boolean).join(' ');
    vista.replaceChildren(contenido);
    // Al empezar a responder, un aviso de antes taparía los botones.
    if (ruta === 'sesion' && !mostrada.startsWith('#/sesion')) document.querySelector('.aviso')?.remove();
    mostrada = location.hash || '#/inicio';
    ofrecerVersion?.();
    for (const a of nav.children) {
      if (a.hash === `#/${PESTANAS[ruta]}`) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    scrollTo(0, 0);
    contenido.alMostrar?.();
    // Si hay carpeta y permiso vigente, la copia se pone al día sola y en silencio.
    if (ctx.ajuste('carpeta')) copiar();
    if (!contenido.contains(document.activeElement)) {
      const titulo = contenido.querySelector('h1');
      if (titulo) { titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); }
    }
  } catch (error) {
    console.error(error);
    nav.hidden = false;
    vista.replaceChildren(h('div.pila',
      h('h1', 'No se pudo abrir esta pantalla'),
      h('p', 'Tus datos siguen guardados en este aparato. Vuelve a cargar la aplicación.'),
      h('p.nota', String(error?.message ?? error)),
      h('button.principal', { type: 'button', onclick: () => location.reload() }, 'Volver a cargar')));
  }
}

// --- Texto compartido desde otra app de Android (ver share_target en el manifest) ---
function recibirCompartido() {
  const q = new URLSearchParams(location.search);
  const partes = ['titulo', 'texto', 'url'].map((k) => q.get(k)?.trim()).filter(Boolean);
  if (partes.length) sessionStorage.setItem('compartido', [...new Set(partes)].join('\n'));
  if (location.search) history.replaceState(null, '', location.pathname + (partes.length ? '#/nueva' : location.hash));
}

// --- Instalación ---
let invitacion = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitacion = e; });
addEventListener('appinstalled', () => { invitacion = null; protegerDatos(); });
// Ya instalada, pide al navegador que nunca borre los datos por falta de espacio.
const protegerDatos = () => navigator.storage?.persist?.().catch(() => false);
if (matchMedia('(display-mode: standalone)').matches) protegerDatos();
export const sePuedeInstalar = () => invitacion !== null;
export async function instalar() {
  const i = invitacion;
  invitacion = null;
  await i?.prompt();
  mostrar();
}

// --- Sin conexión ---
let ofrecerVersion = null; // espera a que no haya una sesión en pantalla
const enSesion = () => /^#\/(sesion|nueva)/.test(mostrada);
async function registrarServicio() {
  if (!('serviceWorker' in navigator)) return;
  let recargar = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargar) location.reload(); });
  try {
    const registro = await navigator.serviceWorker.register('sw.js');
    const ofrecer = (sw) => {
      ofrecerVersion = () => {
        if (enSesion()) return;
        ofrecerVersion = null;
        avisar('Hay una versión nueva.', 'Actualizar', async () => {
          await guardarYa();
          recargar = true;
          sw.postMessage('activar');
        }, { fijo: true });
      };
      ofrecerVersion();
    };
    if (registro.waiting && navigator.serviceWorker.controller) ofrecer(registro.waiting);
    registro.addEventListener('updatefound', () => {
      const sw = registro.installing;
      sw?.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) ofrecer(sw);
      });
    });
  } catch (error) {
    console.warn('Sin modo sin conexión:', error);
  }
}

addEventListener('hashchange', () => {
  // Un aviso sin acción pertenece a la pantalla anterior.
  document.querySelector('.aviso:not(:has(button))')?.remove();
  mostrar();
});
let diaMostrado = dia();
/** Al volver a la aplicación, lo que se ve debe seguir siendo cierto. */
async function alVolver() {
  // Quedó abierta de un día para otro: los repasos de hoy son otros.
  const otroDia = dia() !== diaMostrado && /^#\/(inicio|repasos|arbol)?$/.test(mostrada);
  // O la sesión avanzó en otra ventana: seguir escribiendo aquí la pisaría.
  const { sesionActiva } = await leerAjustes(['sesionActiva']);
  const firma = (s) => (s ? `${s.id} ${s.preguntaId} ${s.rev ?? 0}` : '');
  const otraVentana = /^#\/(inicio|sesion)?$/.test(mostrada) && firma(sesionActiva) !== firma(sesionMostrada);
  diaMostrado = dia();
  if (otroDia || otraVentana) mostrar();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) guardarYa().catch(avisarFallo); else alVolver(); });
addEventListener('focus', alVolver);
addEventListener('pagehide', guardarYa);
function avisarFallo(error) {
  if (error?.name === 'SiguioEnOtraVentana') {
    avisar(error.message, 'Ver lo último', mostrar, { fijo: true });
    return;
  }
  console.error(error);
  // Los errores de la base de datos vienen en inglés; casi siempre es falta de espacio.
  const causa = error?.name === 'QuotaExceededError' ? 'no queda espacio en el aparato'
    : error instanceof DOMException ? 'el aparato no pudo escribir; puede faltar espacio' : error?.message || 'error desconocido';
  avisar(`No se pudo guardar: ${causa}. Copia tu texto antes de salir.`);
}
addEventListener('unhandledrejection', (e) => { e.preventDefault(); avisarFallo(e.reason); });

recibirCompartido();
mostrar();
registrarServicio();
