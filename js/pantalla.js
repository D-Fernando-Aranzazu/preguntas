// Evita que la pantalla se apague mientras piensas con el temporizador o te grabas.
// Si el aparato no lo permite (o está en ahorro de batería), no pasa nada.

/** Mantiene la pantalla encendida mientras `sigue()` sea cierto. */
export function mantenerEncendida(sigue) {
  if (!navigator.wakeLock) return;
  let cerrojo = null;
  let pidiendo = false;
  const revisar = async () => {
    if (!sigue()) {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', revisar);
      cerrojo?.release().catch(() => {});
      return;
    }
    if (cerrojo || pidiendo || document.hidden) return;
    pidiendo = true;
    try {
      cerrojo = await navigator.wakeLock.request('screen');
      cerrojo.onrelease = () => { cerrojo = null; };
    } catch { /* el aparato decidió que no */ }
    pidiendo = false;
  };
  const reloj = setInterval(revisar, 3000);
  document.addEventListener('visibilitychange', revisar);
  setTimeout(revisar, 200);
}
