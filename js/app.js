// Arranque y rutas. Cada pantalla vive en js/vistas/ y recibe un contexto `ctx`
// con los datos recién leídos; ninguna guarda estado propio entre visitas.

import { leerTodo } from './bd.js';
import { indexar } from './cola.js';
import { dia } from './fechas.js';
import { avisar, guardarYa, h } from './dom.js';
import { copiar } from './carpeta.js';
import { inicio, diez, retomar } from './vistas/inicio.js';
import { sesion, listo } from './vistas/sesion.js';
import { nueva, editar } from './vistas/formulario.js';
import { arbol } from './vistas/arbol.js';
import { pregunta } from './vistas/pregunta.js';
import { cuaderno } from './vistas/cuaderno.js';
import { repasos } from './vistas/repasos.js';
import { ajustes } from './vistas/ajustes.js';

const RUTAS = { inicio, diez, retomar, sesion, listo, nueva, editar, arbol, cuaderno, pregunta, repasos, ajustes };
const PESTANAS = { inicio: 'inicio', nueva: 'nueva', arbol: 'arbol', cuaderno: 'arbol', pregunta: 'arbol', ajustes: 'ajustes' };

const vista = document.getElementById('vista');
const nav = document.getElementById('navegacion');
let turno = 0;

export async function leerContexto() {
  const datos = await leerTodo();
  const mapa = new Map(datos.ajustes.map((a) => [a.clave, a.valor]));
  const ix = indexar(datos);
  let s = mapa.get('sesionActiva') ?? null;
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
    const [nombre = 'inicio', parametro] = location.hash.replace(/^#\/?/, '').split('/');
    const ctx = await leerContexto();
    if (mio !== turno) return;

    // El cierre es obligatorio: mientras falte, la app vuelve ahí. Capturar una
    // pregunta nueva sí se permite, para no perder una idea.
    if (ctx.sesion?.paso === 'cierre' && !['sesion', 'nueva'].includes(nombre)) {
      irSinHistorial('sesion');
      return;
    }
    const ruta = Object.hasOwn(RUTAS, nombre) ? nombre : 'inicio';
    const contenido = await RUTAS[ruta](ctx, parametro && decodeURIComponent(parametro));
    if (mio !== turno || !contenido) return;

    const enfocada = ruta === 'sesion' || ruta === 'listo';
    nav.hidden = enfocada;
    vista.className = [enfocada && 'sin-nav', contenido.dataset.ancha && 'ancha'].filter(Boolean).join(' ');
    vista.replaceChildren(contenido);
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
async function registrarServicio() {
  if (!('serviceWorker' in navigator)) return;
  let recargar = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargar) location.reload(); });
  try {
    const registro = await navigator.serviceWorker.register('sw.js');
    const ofrecer = (sw) => avisar('Hay una versión nueva.', 'Actualizar', async () => {
      await guardarYa();
      recargar = true;
      sw.postMessage('activar');
    }, { fijo: true });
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
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { guardarYa(); return; }
  // La app quedó abierta de un día para otro: los repasos de hoy son otros.
  if (dia() !== diaMostrado) {
    diaMostrado = dia();
    if (/^(#\/(inicio|repasos|arbol)?)?$/.test(location.hash)) mostrar();
  }
});
addEventListener('pagehide', guardarYa);
addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  avisar(`No se pudo guardar: ${e.reason?.message ?? 'error desconocido'}. Copia tu texto antes de salir.`);
});

recibirCompartido();
mostrar();
registrarServicio();
