// Temporizador de 10 minutos. Compara con la hora final guardada, así que sigue
// bien aunque el celular duerma la app. No suena ni vibra al terminar.

import { h } from './dom.js';
import { mantenerEncendida } from './pantalla.js';
import { MINUTOS } from './sesion.js';

export function temporizador(fin) {
  if (!fin) return null;
  const cifra = h('span.cifra');
  const barra = h('span.barra');
  const nota = h('p.nota', { hidden: true }, 'Ya van 10 minutos. Termina la frase y cierra, o sigue si quieres.');
  const el = h('div.temporizador', { role: 'timer', 'aria-label': 'Tiempo restante' }, cifra, h('span.riel', barra), nota);
  const pintar = () => {
    const falta = Math.max(0, fin - Date.now());
    const s = Math.ceil(falta / 1000);
    cifra.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    barra.style.transform = `scaleX(${falta / (MINUTOS * 60000)})`;
    if (falta === 0) { nota.hidden = false; clearInterval(reloj); }
  };
  const reloj = setInterval(() => {
    if (!el.isConnected) clearInterval(reloj); else pintar();
  }, 500);
  pintar();
  mantenerEncendida(() => el.isConnected && Date.now() < fin);
  return el;
}
