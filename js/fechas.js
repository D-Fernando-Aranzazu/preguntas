// Fechas en días locales. Un repaso vence "un día", no "a una hora":
// por eso todo el algoritmo trabaja con cadenas AAAA-MM-DD en hora local.

/** Convierte un instante (ms o Date) al día local AAAA-MM-DD. */
export function dia(instante = Date.now()) {
  const f = new Date(instante);
  const dos = (n) => String(n).padStart(2, '0');
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
}

/** Número de día absoluto. Usa UTC para que un cambio de horario no corra la cuenta. */
function numero(d) {
  const [a, m, dd] = d.split('-').map(Number);
  return Date.UTC(a, m - 1, dd) / 86400000;
}

export function sumarDias(d, n) {
  return new Date((numero(d) + n) * 86400000).toISOString().slice(0, 10);
}

/** Días que van de `a` hasta `b` (negativo si b es anterior). */
export function diasEntre(a, b) {
  return numero(b) - numero(a);
}

/** Texto humano para un día: "hoy", "mañana", "hace 9 días", "en 16 días". */
export function relativo(d, hoy = dia()) {
  const n = diasEntre(hoy, d);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  return n > 0 ? `en ${n} días` : `hace ${-n} días`;
}

/** "12 de marzo" o "12 de marzo de 2025" si no es del año actual. */
export function fechaLarga(d, hoy = dia()) {
  const [a, m, dd] = d.split('-').map(Number);
  const opciones = { day: 'numeric', month: 'long' };
  if (d.slice(0, 4) !== hoy.slice(0, 4)) opciones.year = 'numeric';
  return new Intl.DateTimeFormat('es-CO', opciones).format(new Date(a, m - 1, dd));
}
