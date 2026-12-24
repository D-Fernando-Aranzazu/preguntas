// Recordatorio opcional en el calendario propio. La app no envía notificaciones:
// si las quieres, las pone tu calendario, donde tú mandas.

const escapar = (t) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Parte líneas de más de 75 bytes, como exige el formato iCalendar. */
function plegar(linea) {
  const partes = [];
  let actual = '';
  let bytes = 0;
  for (const c of linea) {
    const n = new TextEncoder().encode(c).length;
    if (bytes + n > 73) { partes.push(actual); actual = ' '; bytes = 1; }
    actual += c;
    bytes += n;
  }
  return [...partes, actual].join('\r\n');
}

/** Evento diario de 10 minutos a la hora local dada ("20:00"). */
export function eventoDiario({ cuando, hora, dia, id }) {
  const compacto = dia.replaceAll('-', '');
  const [hh, mm] = hora.split(':').map(Number);
  const fin = hh * 60 + mm + 10;
  const h2 = (n) => String(n).padStart(2, '0');
  const diaFin = fin >= 1440 ? new Date(Date.UTC(...dia.split('-').map((x, i) => (i === 1 ? x - 1 : +x))) + 86400000)
    .toISOString().slice(0, 10).replaceAll('-', '') : compacto;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Preguntas//ES', 'BEGIN:VEVENT',
    `UID:${id}`, `DTSTAMP:${compacto}T000000Z`,
    `DTSTART:${compacto}T${h2(hh)}${h2(mm)}00`,
    `DTEND:${diaFin}T${h2(Math.floor((fin % 1440) / 60))}${h2(fin % 60)}00`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapar('Preguntas: 10 minutos')}`,
    `DESCRIPTION:${escapar(cuando ? `Cuando ${cuando}, abro Preguntas.` : 'Abre Preguntas y retoma.')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:Preguntas', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(plegar).join('\r\n');
}
