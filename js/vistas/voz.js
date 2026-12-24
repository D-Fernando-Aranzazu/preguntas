// Panel para grabarse. Lo usan la respuesta («Hablar») y el mensaje del cierre.

import { h, avisar } from '../dom.js';
import { borrarAudio, guardar, nuevoId } from '../bd.js';
import { persistir } from '../sesion.js';
import { mantenerEncendida } from '../pantalla.js';
import { duracion, grabar, puedeGrabar, reproductor } from '../voz.js';

/**
 * @param {object} s sesión activa; las grabaciones quedan en s[clave]
 * @param {{clave: string, rotulo: string, otraVez?: string, maximo: number, clase?: string, alCambiar?: () => void}} opciones
 *   Sin `otraVez` solo se admite una grabación: el botón se esconde al tenerla.
 * @returns {{boton: HTMLElement, clips: HTMLElement, terminar: () => Promise<void>}}
 */
export function panelDeVoz(s, { clave, rotulo, otraVez, maximo, clase = 'ficha', alCambiar }) {
  s[clave] ??= [];
  const clips = h('div.fila');
  const boton = h(`button.${clase}.voz`, { type: 'button' });
  let activa = null;
  let reloj = 0;
  let guardando = null;

  const pintar = () => {
    clips.replaceChildren(...s[clave].map((a) => h('span.clip', reproductor(a), h('button.texto', {
      type: 'button', 'aria-label': `Quitar la grabación de ${duracion(a.segundos)}`,
      onclick: async () => {
        s[clave] = s[clave].filter((x) => x.id !== a.id);
        await persistir(s);
        await borrarAudio(a.id);
        pintar();
        alCambiar?.();
      },
    }, 'Quitar'))));
    clips.hidden = !s[clave].length;
    if (!activa) boton.textContent = s[clave].length && otraVez ? otraVez : rotulo;
    boton.hidden = !puedeGrabar() || (!otraVez && s[clave].length > 0);
  };

  const terminar = () => {
    if (!activa) return guardando;
    const grabacion = activa;
    activa = null;
    clearInterval(reloj);
    boton.classList.remove('grabando');
    guardando = (async () => {
      const { blob, segundos } = await grabacion.detener();
      if (blob.size) {
        const id = nuevoId();
        s[clave] = [...s[clave], { id, segundos }];
        await guardar({ audios: [{ id, blob, segundos, modificada: Date.now() }] });
        await persistir(s);
      }
      pintar();
      alCambiar?.();
    })();
    return guardando;
  };

  let abriendo = false;
  boton.onclick = async () => {
    if (activa) { await terminar(); return; }
    if (abriendo) return;
    abriendo = true;
    try {
      const grabacion = await grabar();
      // Si mientras se pedía el micrófono se cambió de pantalla, no se graba nada.
      if (!boton.isConnected) { grabacion.detener(); return; }
      activa = grabacion;
    } catch (error) {
      avisar(error.name === 'NotAllowedError'
        ? 'El micrófono está bloqueado para esta aplicación. Actívalo en los permisos del sitio.'
        : 'No se encontró un micrófono disponible.');
      return;
    } finally { abriendo = false; }
    boton.classList.add('grabando');
    mantenerEncendida(() => activa !== null);
    const latir = () => {
      if (!activa) return;
      const t = activa.transcurrido();
      const texto = `Terminar ${duracion(t)}`;
      if (boton.textContent !== texto) boton.textContent = texto;
      boton.style.setProperty('--nivel', activa.nivel().toFixed(2));
      // Salir de la pantalla, ocultar la app o llegar al tope también guardan.
      if (!boton.isConnected || document.hidden || t >= maximo) terminar();
    };
    latir();
    reloj = setInterval(latir, 120);
  };
  pintar();
  return { boton, clips, terminar: async () => { await terminar(); } };
}
