import test from 'node:test';
import assert from 'node:assert/strict';
import { eventoDiario } from '../js/calendario.js';

test('evento diario con texto escapado y líneas de 75 bytes o menos', () => {
  const t = eventoDiario({ cuando: 'termino el turno, me siento; y cierro el correo de soporte porque ya terminó el día', hora: '20:05', dia: '2026-01-31', id: 'x' });
  assert.match(t, /DTSTART:20260131T200500\r\n/);
  assert.match(t, /DTEND:20260131T201500\r\n/);
  assert.match(t.replaceAll('\r\n ', ''), /turno\\, me siento\\; y cierro/);
  for (const l of t.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, l);
});

test('un evento a las 23:55 termina al día siguiente', () => {
  assert.match(eventoDiario({ cuando: '', hora: '23:55', dia: '2026-01-31', id: 'x' }), /DTEND:20260201T000500/);
});
