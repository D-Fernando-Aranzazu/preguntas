// Explicar en voz alta. La grabación se hace y se guarda en este aparato: no hay
// transcripción ni servidor, así que nadie más la oye.

import { h, avisar } from './dom.js';
import { leerAudio } from './bd.js';

export const MAX_SEGUNDOS = 300;
const FORMATOS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export const puedeGrabar = () => Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);

export const duracion = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Empieza a grabar. `detener()` se cumple con { blob, segundos }. */
export async function grabar() {
  const flujo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
  const mimeType = FORMATOS.find((f) => MediaRecorder.isTypeSupported(f));
  // 24 kb/s: voz clara en unos 180 KB por minuto.
  const grabador = new MediaRecorder(flujo, { mimeType, audioBitsPerSecond: 24000 });
  const trozos = [];
  const inicio = Date.now();
  let segundos = 0;
  grabador.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
  const fin = new Promise((cumplir) => {
    grabador.onstop = () => {
      flujo.getTracks().forEach((t) => t.stop());
      cumplir({ blob: new Blob(trozos, { type: grabador.mimeType || 'audio/webm' }), segundos: Math.max(1, segundos || (Date.now() - inicio) / 1000) });
    };
  });
  grabador.start(1000);
  return {
    transcurrido: () => (Date.now() - inicio) / 1000,
    detener: () => {
      if (grabador.state !== 'inactive') { segundos = (Date.now() - inicio) / 1000; grabador.stop(); }
      return fin;
    },
  };
}

let sonando = null;

/** Botón para escuchar una grabación guardada. Solo suena una a la vez. */
export function reproductor({ id, segundos }) {
  const rotulo = () => `Escuchar ${duracion(segundos)}`;
  const boton = h('button.secundario.oir', { type: 'button' }, rotulo());
  boton.onclick = async () => {
    const eraEste = sonando?.boton === boton;
    sonando?.parar();
    if (eraEste) return;
    const guardado = await leerAudio(id);
    if (!guardado) { avisar('Esta grabación no está en este aparato.'); return; }
    const url = URL.createObjectURL(guardado.blob);
    const audio = new Audio(url);
    const parar = () => {
      audio.pause();
      URL.revokeObjectURL(url);
      boton.textContent = rotulo();
      if (sonando?.boton === boton) sonando = null;
    };
    sonando = { boton, parar };
    audio.onended = parar;
    audio.ontimeupdate = () => {
      if (!boton.isConnected) parar(); else if (sonando?.boton === boton) boton.textContent = `Parar ${duracion(audio.currentTime)}`;
    };
    boton.textContent = 'Parar';
    try { await audio.play(); } catch { parar(); avisar('Este navegador no puede reproducir la grabación.'); }
  };
  return boton;
}

// --- Para la copia de seguridad: audio ↔ texto base64 ---

export function empacar({ id, blob, segundos, modificada }) {
  return new Promise((cumplir, fallar) => {
    const lector = new FileReader();
    lector.onload = () => cumplir({ id, tipo: blob.type.replaceAll(' ', ''), segundos, modificada, datos: lector.result.slice(lector.result.indexOf('base64,') + 7) });
    lector.onerror = () => fallar(lector.error);
    lector.readAsDataURL(blob);
  });
}

export function desempacar({ id, tipo, segundos, modificada, datos }) {
  const crudo = atob(datos);
  const bytes = Uint8Array.from(crudo, (c) => c.charCodeAt(0));
  return { id, segundos, modificada, blob: new Blob([bytes], { type: tipo }) };
}
