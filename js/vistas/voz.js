// Panel para grabarse. Lo usan la respuesta («Hablar») y el mensaje del cierre.

import { h, avisar, guardarAlSalir } from '../dom.js';
import { guardar, nuevoId } from '../bd.js';
import { persistir } from '../sesion.js';
import { mantenerEncendida } from '../pantalla.js';
import { callar, duracion, grabar, puedeGrabar, reproductor } from '../voz.js';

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
  let olvidar = () => {};
  let quitada = null; // se puede recuperar mientras no se salga de la pantalla

  const cambiar = async (lista) => {
    s[clave] = lista;
    pintar();
    alCambiar?.();
    await persistir(s);
  };

  const pintar = () => {
    clips.replaceChildren(...s[clave].map((a) => h('span.clip', reproductor(a), h('button.texto', {
      type: 'button', 'aria-label': `Quitar la grabación de ${duracion(a.segundos)}`,
      // La grabación en sí se borra después, cuando ya nadie la menciona.
      onclick: () => { callar(); quitada = a; cambiar(s[clave].filter((x) => x.id !== a.id)); },
    }, 'Quitar'))));
    const cabe = otraVez || !s[clave].length;
    if (quitada && cabe) {
      const recuperar = () => { const a = quitada; quitada = null; cambiar([...s[clave], a]); };
      clips.append(h('span.clip', h('span.nota', { role: 'status' }, 'Grabación quitada.'), h('button.texto', { type: 'button', onclick: recuperar }, 'Recuperarla')));
    }
    clips.hidden = !clips.childElementCount;
    if (!activa) boton.textContent = s[clave].length && otraVez ? otraVez : rotulo;
    boton.hidden = !puedeGrabar() || (!otraVez && s[clave].length > 0);
  };

  const terminar = () => {
    if (!activa) return guardando;
    const grabacion = activa;
    activa = null;
    clearInterval(reloj);
    boton.classList.remove('grabando');
    olvidar();
    // Nunca falla hacia afuera: sin espacio para la grabación, la sesión debe poder seguir.
    guardando = (async () => {
      try {
        const { blob, segundos } = await grabacion.detener();
        if (!blob.size) throw new Error('la grabación quedó vacía');
        const id = nuevoId();
        await guardar({ audios: [{ id, blob, segundos, modificada: Date.now() }] });
        quitada = null;
        await cambiar([...s[clave], { id, segundos }]);
      } catch (error) {
        console.warn('Grabación:', error);
        pintar();
        avisar('No se pudo guardar la grabación. Puede faltar espacio en el aparato. Lo escrito sigue aquí.');
      }
    })();
    return guardando;
  };

  let abriendo = false;
  boton.onclick = async () => {
    if (activa) { await terminar(); return; }
    if (abriendo) return;
    abriendo = true;
    callar();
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
    // Al ocultar la aplicación o cambiar de pantalla: Android puede dormirla enseguida.
    olvidar = guardarAlSalir('voz', terminar);
    mantenerEncendida(() => activa !== null);
    const latir = () => {
      if (!activa) return;
      const t = activa.transcurrido();
      const texto = `Terminar ${duracion(t)}`;
      if (boton.textContent !== texto) boton.textContent = texto;
      boton.style.setProperty('--nivel', activa.nivel().toFixed(2));
      // Llegar al tope o perder el micrófono (por una llamada) también guardan.
      if (!boton.isConnected || !activa.viva() || t >= maximo) terminar();
    };
    latir();
    reloj = setInterval(latir, 120);
  };
  pintar();
  return { boton, clips, terminar: async () => { await terminar(); } };
}
