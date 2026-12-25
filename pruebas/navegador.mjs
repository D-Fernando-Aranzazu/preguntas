// Recorrido completo en un navegador real. Opcional: necesita Playwright.
//   npm install --no-save playwright && npx playwright install chromium
//   npm run navegador            (con CAPTURAS=carpeta guarda imágenes)

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { servir } from '../herramientas/servidor.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PUERTO = 8123;
const BASE = `http://localhost:${PUERTO}/preguntas/`; // subcarpeta, como en GitHub Pages
let servidor = await servir(PUERTO, '/preguntas/');
const navegador = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errores = [];
const ajenas = [];

async function abrirAparato(opciones, hora) {
  const contexto = await navegador.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota', ...opciones });
  const p = await contexto.newPage();
  p.setDefaultTimeout(4000);
  if (hora) await p.clock.install({ time: new Date(hora) });
  p.on('pageerror', (e) => errores.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  p.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(blob|data):/.test(r.url())) ajenas.push(r.url()); });
  await p.goto(BASE);
  return p;
}

let hechos = 0;
async function paso(nombre, fn) {
  try { await fn(); hechos++; console.log(`  bien  ${nombre}`); } catch (e) {
    console.log(`  MAL   ${nombre}\n${e.stack}`);
    process.exit(1); // los pasos dependen unos de otros
  }
}
const foto = (p, nombre) => process.env.CAPTURAS && p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` });
const boton = (p, name) => p.getByRole('button', { name });
const ve = (p, texto) => p.getByText(texto).first().waitFor();
// Se compara con el ancho del aparato: innerWidth crece junto con el desborde y no lo delata.
const sinDesborde = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= p.viewportSize().width, 'hay desplazamiento horizontal');

/** Abre filas de Ajustes, que vienen plegadas. */
async function abrir(p, ...titulos) {
  for (const titulo of titulos) {
    const fila = p.locator('details.ajuste', { hasText: titulo }).first();
    await fila.waitFor();
    if (!await fila.evaluate((d) => d.open)) await fila.locator('summary').click();
  }
}

/** Repite una comprobación asíncrona hasta que se cumpla (waitForFunction no espera promesas). */
async function hasta(p, comprobar) {
  for (let i = 0; i < 40; i++) {
    // Leer el archivo justo mientras se reescribe falla: se vuelve a intentar.
    if (await p.evaluate(comprobar).catch(() => false) === true) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no se cumplió: ${comprobar}`);
}

const nota = (p, n) => p.locator('.calificar button').nth(n - 1);

/** Deja marcadas las primeras `cuantas` ideas; sin número, todas. */
async function marcarIdeas(p, cuantas = Infinity) {
  await boton(p, /No lo sabía/).waitFor();
  const casillas = await p.locator('.idea input').all();
  for (const [n, c] of casillas.entries()) await c.setChecked(n < cuantas);
}

async function cerrarSesion(p, quede, siguiente) {
  // Tras un repaso la pista es opcional y viene plegada.
  await boton(p, 'Cerrar sesión').waitFor();
  if (!await p.getByLabel('Dónde quedé').isVisible()) await p.getByText('Dejar otra pista').click();
  await p.getByLabel('Dónde quedé').fill(quede);
  if (siguiente !== undefined) {
    if (!await p.getByLabel('Siguiente pregunta').isVisible()) await boton(p, 'Poner otra pregunta').click();
    await p.getByLabel('Siguiente pregunta').fill(siguiente);
  }
  await boton(p, 'Cerrar sesión').click();
  await ve(p, 'Listo. Puedes cerrar la aplicación.');
}

/** Deja el aparato con esos datos, por el mismo camino que una copia importada. */
async function sembrar(q, datos) {
  await q.goto(`${BASE}#/ajustes`);
  const archivo = JSON.stringify({ app: 'preguntas', version: 2, datos: { temas: [{ id: 'tema-0', nombre: 'Redes', orden: 0 }], ...datos } });
  await q.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(archivo) });
  await boton(q, 'Reemplazar todo').click();
  await ve(q, 'Datos reemplazados');
}

const p = await abrirAparato({ ...devices['Pixel 7'], acceptDownloads: true, permissions: ['microphone'] }, '2026-03-02T19:00:00-05:00');
let copia;

await paso('primera vez: invita a escribir una pregunta propia', async () => {
  await ve(p, '¿Qué te has preguntado últimamente?');
  await foto(p, '01-bienvenida');
  await boton(p, 'Guardar y responder').click();
  await ve(p, 'Escribe la pregunta completa');
  await boton(p, '¿Por qué…?').click();
  await p.keyboard.type('ARP le cree a cualquiera');
  assert.equal(await p.getByLabel('Tu primera pregunta').inputValue(), '¿Por qué ARP le cree a cualquiera?');
  await boton(p, 'Guardar y responder').click();
});

await paso('responder de memoria y marcar dónde me trabé', async () => {
  await p.getByLabel('Explícalo como si').fill('Los computadores gritan en el salón quién tiene esta dirección y le creen al primero que responde');
  await boton(p, 'Me trabé aquí').click();
  await p.getByLabel('¿Qué te faltó justo ahí?').fill('¿Por qué no pide una prueba?');
  await boton(p, 'Marcar').click();
  await ve(p, '[¿1?] ¿Por qué no pide una prueba?');
  assert.match(await p.getByLabel('Explícalo como si').inputValue(), /responde \[¿1\?\] $/);
  await foto(p, '02-responder');
  await sinDesborde(p);
});

await paso('explicar en voz alta: graba, guarda y se puede oír', async () => {
  await p.getByRole('button', { name: 'Hablar', exact: true }).click();
  await boton(p, /^Terminar 0:0/).waitFor();
  await p.waitForTimeout(1500);
  await foto(p, '02b-voz');
  await boton(p, /^Terminar/).click();
  await boton(p, /^Escuchar 0:0\d/).click();
  await boton(p, /^Parar/).first().waitFor();
});

await paso('cerrar la app a mitad no pierde lo escrito', async () => {
  await p.getByLabel('Explícalo como si').press('End');
  await p.keyboard.type('y ya.');
  await p.waitForTimeout(600);
  await p.goto(BASE);
  await ve(p, 'Dejaste la respuesta a medias');
  await p.getByRole('button', { name: /^Retomar/ }).click();
  assert.match(await p.getByLabel('Explícalo como si').inputValue(), /y ya\.$/);
});

await paso('un autoguardado tardío no pisa la sesión nueva ni revive una cerrada', async () => {
  const r = await p.evaluate(async () => {
    const { persistir } = await import('./js/sesion.js');
    const { leerAjustes } = await import('./js/bd.js');
    const { sesionActiva: s } = await leerAjustes(['sesionActiva']);
    const vieja = await persistir({ ...s, preguntaId: 'otra', texto: 'pisado' });
    const actual = await persistir(s);
    return [vieja, actual, (await leerAjustes(['sesionActiva'])).sesionActiva.texto === s.texto];
  });
  assert.deepEqual(r, [false, true, true]);
  // Esa escritura vino de fuera de esta pantalla, como si fuera otra ventana: aquí se avisa
  // en vez de pisarla, y al volver se ve lo último.
  await boton(p, 'Revisar').click();
  await ve(p, 'Esta sesión siguió en otra ventana');
  await boton(p, 'Ver lo último').click();
  await p.locator('.aviso').waitFor({ state: 'detached' });
});

await paso('revisar y calificar; cada botón dice cuándo vuelve', async () => {
  await boton(p, 'Revisar').click();
  await ve(p, 'aquí me trabé: ¿Por qué no pide una prueba?');
  await p.getByLabel('Respuesta correcta').fill('ARP nació en 1982 (RFC 826) para redes de confianza: no autentica.');
  await ve(p, 'vuelve mañana');
  await ve(p, /^En lo escrito no aparece: .*1982/);
  await boton(p, /^Escuchar/).waitFor();
  await marcarIdeas(p);
  await foto(p, '03-revisar');
  await p.getByRole('button', { name: /3\s*Bien/ }).click();
  await ve(p, 'Dos líneas y cierras');
});

await paso('el cierre es obligatorio, incluso al recargar', async () => {
  await boton(p, 'Cerrar sesión').click();
  await ve(p, 'Falta «Dónde quedé»');
  await p.goto(`${BASE}#/inicio`);
  await p.reload();
  await ve(p, 'Dos líneas y cierras');
  await p.getByLabel('Dónde quedé').fill('Entendí el grito; me falta por qué nadie verifica.');
  await boton(p, 'Cerrar sesión').click();
  await ve(p, 'Falta la siguiente pregunta');
  await boton(p, '¿Por qué no pide una prueba?').click();
  assert.ok(await p.getByLabel('Sale de la pregunta').isChecked());
  await foto(p, '04-cierre');
  await boton(p, 'Cerrar sesión').click();
  await ve(p, 'Listo. Puedes cerrar la aplicación.');
  await p.waitForTimeout(3000);
  await foto(p, '05-listo');
});

await paso('la siguiente pregunta queda primera al abrir', async () => {
  await p.goto(BASE);
  await p.getByRole('button', { name: /Retomar.*¿Por qué no pide una prueba\?/s }).waitFor();
  await ve(p, 'Quedaste en');
  await ve(p, 'Sin repasos hoy');
});

await paso('a los 9 días: saludo sin culpa; 10 minutos trae el repaso y Retomar la pendiente', async () => {
  await p.clock.setSystemTime(new Date('2026-03-11T20:00:00-05:00'));
  await p.goto(BASE);
  await ve(p, 'Pasaron 9 días y no perdiste nada');
  assert.equal(await p.locator('.inicio circle.sigue').evaluate((c) => getComputedStyle(c).fill), 'none', 'la yema del inicio va vacía');
  await ve(p, '1 repaso hoy');
  await ve(p, 'Llevas 9 días sin copia');
  await foto(p, '06-inicio');
  await sinDesborde(p);
  await boton(p, /Tengo 10 minutos.*para repasar/).click();
  await p.getByRole('heading', { name: '¿Por qué ARP le cree a cualquiera?' }).waitFor();
  assert.match(await p.getByRole('timer').innerText(), /^(10:00|9:5\d)/);
  // Abrir y salir sin escribir no cambia lo que ofrece cada botón.
  await p.goto(BASE);
  await boton(p, /Tengo 10 minutos.*para repasar/).waitFor();
  await boton(p, /^Retomar/).click();
  await p.getByRole('heading', { name: '¿Por qué no pide una prueba?' }).waitFor();
});

await paso('parar a mitad guarda el borrador y pide cerrar', async () => {
  await p.getByLabel('Explícalo como si').fill('Porque en 1982 todos se conocían');
  await boton(p, 'Parar aquí').click();
  await ve(p, 'Te espera');
  await p.locator('p.tuya', { hasText: '¿Por qué no pide una prueba?' }).waitFor();
  await cerrarSesion(p, 'Iba por la confianza de los años 80.');
  await p.goto(`${BASE}#/retomar`);
  assert.equal(await p.getByLabel('Explícalo como si').inputValue(), 'Porque en 1982 todos se conocían');
});

await paso('10 minutos sigue lo que está a medias, y el temporizador llega a cero sin interrumpir', async () => {
  await p.goto(BASE);
  await boton(p, /Tengo 10 minutos.*para la de arriba/).click();
  assert.equal(await p.getByLabel('Explícalo como si').inputValue(), 'Porque en 1982 todos se conocían');
  await p.clock.fastForward('10:01');
  await ve(p, 'Ya van 10 minutos');
  assert.match(await p.getByRole('timer').innerText(), /^0:00/);
  await boton(p, 'Revisar').click();
});

await paso('sin respuesta correcta con qué comparar, lo más alto es «Bien»', async () => {
  await ve(p, 'Sin una respuesta correcta con qué comparar');
  assert.ok(await nota(p, 4).isDisabled());
  await p.getByRole('heading', { name: '¿Qué tal lo explicaste?' }).click();
  await nota(p, 3).click();
  await ve(p, 'Dos líneas y cierras');
});

await paso('repasar otra antes de cerrar: explica sin mirar y después compara', async () => {
  await boton(p, /repasar otra \(1 queda\)/).click();
  await p.getByRole('heading', { name: '¿Por qué ARP le cree a cualquiera?' }).waitFor();
  await ve(p, 'Esta vez, con un ejemplo');
  assert.equal(await p.getByText('gritan en el salón').count(), 0, 'la explicación anterior no debe verse');
  await p.getByLabel('Explícalo como si').fill('ARP no tiene forma de comprobar quién responde.');
  await boton(p, 'Revisar').click();
  await ve(p, 'gritan en el salón');
  await ve(p, 'Hace 9 días');
  await ve(p, 'Bien, 1 de 1 idea');
  assert.ok(!await p.getByLabel('Respuesta correcta').isVisible(), 'la respuesta ya escrita se lee como ideas');
  assert.ok(await nota(p, 3).isDisabled(), 'sin marcar ninguna idea no hay «Bien»');
  await marcarIdeas(p, 1);
  await foto(p, '07-comparar');
  await nota(p, 3).click();
  await cerrarSesion(p, 'Ya puedo contar ARP.', '¿Cómo se descubre un ARP falso?');
  await ve(p, 'vuelve en 7 días');
});

await paso('nota por ideas: se marcan, limitan la nota y se corrigen editando la respuesta', async () => {
  await p.clock.setSystemTime(new Date('2026-03-19T20:00:00-05:00'));
  await p.goto(`${BASE}#/retomar`);
  await p.getByRole('heading', { name: '¿Cómo se descubre un ARP falso?' }).waitFor();
  await p.getByLabel('Explícalo como si').fill('Mirando la tabla ARP a ver si algo cambia.');
  await boton(p, 'Revisar').click();
  const correcta = p.getByLabel('Respuesta correcta');
  await correcta.fill('Se vigila la tabla ARP. Dos IP con la misma MAC son sospechosas. El switch puede inspeccionar cada respuesta (DAI). Arpwatch avisa de los cambios.');
  assert.equal(await p.locator('.idea').count(), 4);
  await ve(p, /^No nombraste: .*vigila/);
  await marcarIdeas(p, 1);
  await ve(p, 'Dijiste 1 de 4 ideas. «Bien» pide al menos 2.');
  assert.ok(await nota(p, 3).isDisabled());
  await marcarIdeas(p, 2);
  await ve(p, 'Dijiste 2 de 4 ideas. «Perfecto» es con todas.');
  assert.ok(await nota(p, 3).isEnabled() && await nota(p, 4).isDisabled());
  // Corregir la redacción de una idea conserva su marca; quitar una la saca de la cuenta.
  await correcta.fill('Se vigila la tabla ARP con calma. Dos IP con la misma MAC son sospechosas. El switch puede inspeccionar cada respuesta (DAI). Arpwatch avisa de los cambios.');
  await ve(p, 'Dijiste 2 de 4 ideas');
  await correcta.fill('Se vigila la tabla ARP con calma. Dos IP con la misma MAC son sospechosas. El switch puede inspeccionar cada respuesta (DAI).');
  await ve(p, 'Dijiste 2 de 3 ideas');
  await p.locator('.idea input').nth(1).uncheck();
  await ve(p, 'Dijiste 1 de 3 ideas');
  await foto(p, '03b-ideas');
  await sinDesborde(p);
  await p.waitForTimeout(500);
  await p.reload();
  await ve(p, 'Dijiste 1 de 3 ideas');
  await nota(p, 2).click();
});

await paso('segundo intento: con la respuesta tapada; sobrevive a cerrar la app y no cambia la fecha', async () => {
  await ve(p, 'La respuesta ya está tapada');
  assert.equal(await p.getByText('Dos IP con la misma MAC').count(), 0);
  assert.ok(await boton(p, 'Listo').isDisabled());
  await p.getByLabel('Segundo intento').fill('Vigilo la tabla y desconfío si dos IP');
  await boton(p, 'Ver la respuesta').click();
  await ve(p, 'Dos IP con la misma MAC');
  await boton(p, 'Taparla y seguir').click();
  assert.equal(await p.getByLabel('Segundo intento').inputValue(), 'Vigilo la tabla y desconfío si dos IP');
  await p.getByLabel('Segundo intento').fill('Vigilo la tabla y desconfío si dos IP tienen la misma MAC; el switch también puede inspeccionar.');
  await p.waitForTimeout(500);
  await p.goto(`${BASE}#/inicio`);
  await p.reload();
  await ve(p, 'La respuesta ya está tapada');
  assert.match(await p.getByLabel('Segundo intento').inputValue(), /inspeccionar\.$/);
  await foto(p, '03c-segundo');
  await sinDesborde(p);
  await p.getByRole('button', { name: 'Hablar', exact: true }).click();
  await boton(p, /^Terminar 0:01/).click();
  await boton(p, /^Escuchar/).waitFor();
  await boton(p, 'Listo').click();
  await ve(p, 'Dos líneas y cierras');
  // Volver a corregir la nota no obliga a repetir otra vez.
  await boton(p, 'Corregir la calificación').click();
  await nota(p, 1).click();
  await cerrarSesion(p, 'Me falta la inspección.', '¿De dónde viene la palabra protocolo?');
  await ve(p, 'vuelve mañana');
  const i = await p.evaluate(async () => (await (await import('./js/bd.js')).leerTodo()).intentos.find((x) => x.segundo));
  assert.deepEqual([i.calificacion, i.segundo.audios.length, i.ideas.map((x) => x.dicha)], [1, 1, [true, false, false]]);
  assert.match(i.texto, /^Mirando la tabla/);
  await p.goto(`${BASE}#/pregunta/${i.preguntaId}`);
  await ve(p, 'No lo sabía, 1 de 3 ideas');
  await ve(p, 'Segundo intento, recién leída la respuesta:');
  await foto(p, '03d-detalle');
  await p.goto(`${BASE}#/diez`);
  await ve(p, 'La explicaste hace 8 días');
  await boton(p, 'Parar aquí').click();
  await ve(p, '2 repasos hoy');
});

await paso('compartir desde otra app deja la fuente lista y pide mi pregunta', async () => {
  await p.goto(`${BASE}?titulo=Un%20artículo&texto=<img src=x onerror=alert(1)>&url=https://ejemplo.org/arp`);
  assert.match(await p.getByLabel('De dónde salió').inputValue(), /ejemplo\.org/);
  await p.getByRole('textbox', { name: 'Pregunta', exact: true }).fill('¿Quién inventó ARP?');
  await foto(p, '08-nueva');
  await sinDesborde(p);
  await boton(p, 'De ninguna. Tocar para elegir').click();
  await p.getByPlaceholder('Buscar entre tus preguntas').fill('cree arp');
  await p.locator('dialog .item').click();
  await boton(p, 'Guardar').first().click();
  await boton(p, 'Verla').click();
  await ve(p, 'De dónde salió (1)');
  await ve(p, '<img src=x onerror=alert(1)>');
});

await paso('árbol: ofrece la siguiente, se toca, se filtra, se busca y se ve crecer', async () => {
  await p.getByRole('link', { name: 'Árbol' }).click();
  await ve(p, 'Todas: 5');
  await p.locator('.ficha-pregunta').getByText('¿De dónde viene la palabra protocolo?').waitFor();
  await p.waitForTimeout(500);
  await foto(p, '09-arbol');
  await sinDesborde(p);
  await boton(p, 'Ir a su origen').click();
  await p.locator('.ficha-pregunta').getByText('¿Cómo se descubre un ARP falso?').waitFor();
  const caja = await p.locator('.paisaje').boundingBox();
  await p.touchscreen.tap(caja.x + caja.width / 2, caja.y + caja.height - 60);
  await p.locator('.ficha-pregunta').getByText('¿Por qué ARP le cree a cualquiera?').waitFor();
  await sinDesborde(p);
  await foto(p, '09b-arbol-toque');
  await p.getByText('Tocan hoy: 2').click();
  await p.getByText('Leer las 2 que coinciden').click();
  await p.locator('.lista li').nth(1).waitFor();
  assert.equal(await p.locator('.lista li').count(), 2);
  await p.getByText('Todas: 5').click();
  await p.getByRole('slider').fill('0');
  await ve(p, /^2 de marzo.*: 1 pregunta$/);
  await boton(p, 'Ver crecer').click();
  await p.waitForFunction(() => document.querySelector('.crecer p').textContent === 'Así está hoy');
  await boton(p, 'Buscar').click();
  await p.getByPlaceholder('Buscar').fill('salon');
  await ve(p, 'Leer la que coincide');
  await p.locator('.lista li').first().waitFor();
  assert.equal(await p.locator('.lista li').count(), 1, 'busca también dentro de las explicaciones');
});

await paso('el libro reúne mis explicaciones, asoma lo que toca hoy y se descarga en Markdown', async () => {
  await p.goto(`${BASE}#/libro`);
  await ve(p, /explicaciones en 1 capítulo/);
  await foto(p, '09c-libro');
  const asomos = await p.locator('.asomo').count();
  assert.ok(asomos > 0);
  await boton(p, /^Leer completa/).first().click();
  assert.equal(await p.locator('.asomo').count(), asomos - 1);
  await sinDesborde(p);
  const [md] = await Promise.all([p.waitForEvent('download'), boton(p, 'Llevar a Obsidian').click()]);
  const texto = readFileSync(await md.path(), 'utf8');
  assert.match(texto, /## ¿Por qué ARP le cree a cualquiera\?/);
  assert.doesNotMatch(texto, /\[¿1\?\]/);
  await p.goto(`${BASE}#/arbol`);
  await boton(p, 'Buscar').click();
  await p.getByPlaceholder('Buscar').fill('salon');
});

await paso('borrar se puede deshacer', async () => {
  await p.locator('.lista a').click();
  await boton(p, 'Borrar').click();
  await ve(p, 'Todas: 4');
  await boton(p, 'Deshacer').click();
  await p.getByRole('heading', { name: '¿Por qué ARP le cree a cualquiera?' }).waitFor();
});

await paso('exportar la copia', async () => {
  await p.goto(`${BASE}#/ajustes`);
  await abrir(p, 'Copia de seguridad', 'Mi momento');
  const [descarga] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar copia').click()]);
  assert.equal(descarga.suggestedFilename(), 'preguntas-2026-03-19.json');
  copia = await descarga.path();
  const { datos } = JSON.parse(readFileSync(copia, 'utf8'));
  assert.equal(datos.preguntas.length, 5);
  assert.equal(datos.audios.length, 2);
  assert.ok(datos.audios[0].datos.length > 1000);
  await foto(p, '10-ajustes');
  await sinDesborde(p);
  const [ics] = await Promise.all([p.waitForEvent('download'), boton(p, 'Llevarlo a mi calendario').click()]);
  assert.match(readFileSync(await ics.path(), 'utf8'), /^BEGIN:VCALENDAR/);
});

await paso('sin internet: abre, navega y guarda con el servidor apagado', async () => {
  await p.evaluate(() => navigator.serviceWorker.ready);
  servidor.closeAllConnections();
  await new Promise((r) => servidor.close(r));
  await p.context().setOffline(true);
  await p.goto(BASE);
  await ve(p, 'Tengo 10 minutos');
  await p.reload();
  await p.goto(`${BASE}?texto=sin%20red`);
  assert.match(await p.getByLabel('De dónde salió').inputValue(), /sin red/);
  await p.getByRole('textbox', { name: 'Pregunta', exact: true }).fill('¿Qué es un switch?');
  await boton(p, 'Guardar').first().click();
  await ve(p, 'Pregunta guardada');
  assert.ok(await p.evaluate(() => document.fonts.check('16px Literata')));
  await p.context().setOffline(false);
  servidor = await servir(PUERTO, '/preguntas/');
});

const pc = await abrirAparato({ viewport: { width: 1280, height: 800 } }, '2026-03-20T10:00:00-05:00');

await paso('computador: combinar la copia del celular dos veces no duplica', async () => {
  await pc.getByLabel('Tu primera pregunta').fill('¿Por qué hay capas en OSI?');
  await boton(pc, 'Guardar y responder').click();
  await pc.getByLabel('Explícalo como si').waitFor();
  await pc.keyboard.type('Para repartir el trabajo'); // en el computador el cursor ya está en el campo
  await pc.keyboard.press('Control+Enter');
  await pc.getByRole('heading', { name: '¿Qué tal lo explicaste?' }).waitFor();
  await pc.keyboard.press('2');
  await cerrarSesion(pc, 'OSI a medias.', '¿Quién propuso OSI?');
  for (let i = 0; i < 2; i++) {
    await pc.goto(`${BASE}#/ajustes`);
    await pc.locator('input[type=file]').setInputFiles(copia);
    await boton(pc, 'Combinar con lo que tengo').click();
    await ve(pc, 'Copia combinada');
  }
  await pc.goto(`${BASE}#/arbol`);
  await ve(pc, 'Todas: 7');
  await foto(pc, '11-arbol-pc');
  await boton(pc, 'Buscar').click();
  await pc.getByPlaceholder('Buscar').fill('ARP cree');
  await pc.locator('.lista a', { hasText: 'cree a cualquiera' }).click();
  await pc.getByText('Hoy toca repasarla').click();
  await boton(pc, /^Escuchar/).click();
  await boton(pc, /^Parar/).waitFor(); // la voz viajó dentro de la copia
  await pc.goto(BASE);
  await ve(pc, '¿Quién propuso OSI?');
  await foto(pc, '12-inicio-pc');
});

await paso('reemplazar y deshacer; un archivo ajeno se rechaza', async () => {
  await pc.goto(`${BASE}#/ajustes`);
  await pc.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await ve(pc, 'El archivo no es un respaldo de Preguntas');
  await pc.locator('input[type=file]').setInputFiles(copia);
  await boton(pc, 'Reemplazar todo').click();
  await pc.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await ve(pc, 'Importación deshecha');
  await pc.goto(`${BASE}#/arbol`);
  await ve(pc, 'Todas: 7');
});

await paso('copia en carpeta: se elige una vez y se pone al día sola', async () => {
  // El selector del sistema no se puede automatizar. Se reemplaza por una carpeta real
  // del navegador (OPFS), con los mismos objetos y permisos simulables.
  await pc.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Sincronizada', { create: true });
    const permiso = () => localStorage.getItem('permiso') ?? 'granted';
    FileSystemHandle.prototype.queryPermission = async () => permiso();
    FileSystemHandle.prototype.requestPermission = async () => {
      if (permiso() === 'prompt') localStorage.setItem('permiso', localStorage.getItem('respuesta') ?? 'granted');
      return permiso();
    };
    window.leerCopia = async () => {
      const d = await window.showDirectoryPicker();
      return JSON.parse(await (await (await d.getFileHandle('preguntas-copia.json')).getFile()).text());
    };
    window.escribirCopia = async (texto) => {
      const w = await (await (await window.showDirectoryPicker()).getFileHandle('preguntas-copia.json', { create: true })).createWritable();
      await w.write(texto);
      await w.close();
    };
  });
  await pc.goto(`${BASE}#/ajustes`);
  await pc.reload();
  await abrir(pc, 'Copia en una carpeta');
  await boton(pc, 'Elegir carpeta').click();
  await ve(pc, 'Copia escrita en preguntas-copia.json');
  await ve(pc, 'Está al día');
  await foto(pc, '15-carpeta');
  const c = await pc.evaluate(() => leerCopia());
  assert.equal(c.app, 'preguntas');
  assert.equal(c.datos.preguntas.length, 7);
  assert.equal(c.datos.audios.length, 2);
  assert.equal(c.resumen.preguntas.length, 7);
  assert.ok(!c.datos.ajustes.some((a) => /carpeta/i.test(a.clave)));
  // Guardar una pregunta basta: nadie toca «copiar».
  await pc.goto(`${BASE}#/nueva`);
  await pc.getByRole('textbox', { name: 'Pregunta', exact: true }).fill('¿Qué es Syncthing?');
  await boton(pc, 'Guardar').first().click();
  await hasta(pc, async () => (await leerCopia()).datos.preguntas.length === 8);
});

await paso('copia en carpeta: al reabrir pide permiso solo con un toque, y negarlo no rompe nada', async () => {
  await pc.evaluate(() => { localStorage.setItem('permiso', 'prompt'); localStorage.setItem('respuesta', 'denied'); });
  await pc.goto(`${BASE}#/diez`);
  await pc.getByLabel('Explícalo como si').fill('Una respuesta');
  await boton(pc, 'Revisar').click();
  await marcarIdeas(pc);
  await nota(pc, 3).click();
  await cerrarSesion(pc, 'Bien con esto.', '¿Y qué sigue?');
  assert.equal(await pc.evaluate(async () => (await leerCopia()).datos.preguntas.length), 8, 'sin permiso no se escribe');
  await pc.evaluate(() => { localStorage.setItem('permiso', 'prompt'); localStorage.setItem('respuesta', 'granted'); });
  await pc.goto(BASE);
  await ve(pc, 'La copia en tu carpeta está atrasada');
  await foto(pc, '16-carpeta-atrasada');
  await boton(pc, 'Copiar ahora').click();
  await ve(pc, 'Copia al día');
  assert.equal(await pc.evaluate(async () => (await leerCopia()).resumen.siguientePregunta), '¿Y qué sigue?');
  // El caso de todos los días: se reabre la app y el propio «Cerrar sesión» renueva el permiso.
  await pc.evaluate(() => localStorage.setItem('permiso', 'prompt'));
  await pc.goto(`${BASE}#/diez`);
  await pc.getByLabel('Explícalo como si').fill('Otra respuesta');
  await boton(pc, 'Parar aquí').click();
  await cerrarSesion(pc, 'Cierre con permiso.');
  await hasta(pc, async () => (await leerCopia()).resumen.dondeQuede === 'Cierre con permiso.');
});

await paso('copia en carpeta: nunca pisa datos que aquí no están, ni escribe estando vacía', async () => {
  await pc.evaluate(async () => {
    const c = await leerCopia();
    c.datos.preguntas.push({ ...c.datos.preguntas[0], id: 'de-otro-aparato', texto: '¿Solo en la copia?', padreId: null });
    await escribirCopia(JSON.stringify(c));
  });
  await pc.goto(`${BASE}#/ajustes`);
  await abrir(pc, 'Copia en una carpeta');
  await boton(pc, 'Copiar ahora').click();
  await ve(pc, 'tiene 1 registro que no está en este aparato');
  assert.ok((await pc.evaluate(() => leerCopia())).datos.preguntas.some((q) => q.id === 'de-otro-aparato'));
  await boton(pc, 'Combinar esa copia con lo que tengo').click();
  await boton(pc, 'Combinar con lo que tengo').last().click();
  await ve(pc, 'Copia combinada');
  await hasta(pc, async () => (await leerCopia()).datos.preguntas.length === 10);
  await pc.reload();
  await abrir(pc, 'Copia en una carpeta');
  await ve(pc, 'Está al día');
  // Aplicación recién instalada, misma carpeta: el archivo queda intacto.
  await pc.evaluate(() => new Promise((ok, mal) => {
    const a = indexedDB.open('preguntas');
    a.onsuccess = () => {
      const tx = a.result.transaction(['preguntas', 'intentos', 'sesiones', 'ajustes'], 'readwrite');
      for (const n of tx.objectStoreNames) tx.objectStore(n).clear();
      tx.oncomplete = () => { a.result.close(); ok(); };
      tx.onerror = mal;
    };
  }));
  await pc.reload();
  await abrir(pc, 'Copia en una carpeta');
  await boton(pc, 'Elegir carpeta').click();
  await ve(pc, 'Aún no hay preguntas que copiar');
  assert.equal((await pc.evaluate(() => leerCopia())).datos.preguntas.length, 10);
  // Un fallo al escribir se avisa y no afecta los datos.
  await pc.evaluate(async () => { const t = JSON.stringify(await leerCopia()); sessionStorage.setItem('copia', t); });
  const guardada = await pc.evaluate(() => sessionStorage.getItem('copia'));
  await pc.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(guardada) });
  await boton(pc, 'Reemplazar todo').click();
  await ve(pc, 'Datos reemplazados');
  await pc.evaluate(() => { FileSystemFileHandle.prototype.createWritable = async () => { throw new Error('disco lleno'); }; });
  await boton(pc, 'Copiar ahora').click();
  await ve(pc, 'No se pudo escribir la copia: disco lleno');
  await pc.reload();
  await abrir(pc, 'Copia en una carpeta');
  await boton(pc, 'Copiar ahora').click();
  await ve(pc, 'Copia escrita');
  // Una copia hecha por una versión más nueva tampoco se pisa; una a medio escribir sí se rehace.
  const buena = await pc.evaluate(async () => JSON.stringify(await leerCopia()));
  await pc.evaluate((t) => escribirCopia(t), JSON.stringify({ ...JSON.parse(buena), version: 99 }));
  await boton(pc, 'Copiar ahora').click();
  await ve(pc, 'es de una versión más nueva');
  assert.equal((await pc.evaluate(() => leerCopia())).version, 99);
  await pc.evaluate((t) => escribirCopia(t), buena.slice(0, 200));
  await boton(pc, 'Copiar ahora').click();
  await ve(pc, 'Copia escrita');
  await boton(pc, 'Dejar de copiar').click();
  await boton(pc, 'Elegir carpeta').waitFor();
  assert.equal((await pc.evaluate(() => leerCopia())).datos.preguntas.length, 10, 'dejar de copiar no borra el archivo');
});

await paso('un porqué donde solo me trabé no cuenta, se propone después, y el árbol no lo suma', async () => {
  const q = await abrirAparato({ ...devices['Pixel 7'], reducedMotion: 'reduce' }, '2026-06-01T19:00:00-05:00');
  await q.getByLabel('Tu primera pregunta').fill('¿Por qué reiniciar el router arregla el internet?');
  await boton(q, 'Guardar y responder').click();
  const area = q.getByLabel('Explícalo como si');
  const porque = q.getByRole('button', { name: '¿Y por qué?', exact: true });
  const trabarse = async (nota) => {
    await boton(q, 'Me trabé aquí').click();
    await q.getByLabel('¿Qué te faltó justo ahí?').fill(nota);
    await boton(q, 'Marcar').click();
    await q.locator('.trabas').getByText(nota).waitFor();
  };
  await area.fill('Porque empieza de cero.');
  await porque.click();
  await q.keyboard.type('Porque borra lo que guardaba.');
  await porque.click();
  await trabarse('¿qué guardaba?');
  assert.equal(await q.locator('.llena .nota').innerText(), '1 porqué');
  const escrito = await area.inputValue();
  assert.match(escrito, /\n¿Y por qué\?\n\[¿1\?\] $/);
  await porque.click();
  assert.equal(await area.inputValue(), escrito, 'el hueco no se apila y la marca sigue');
  await boton(q, 'Revisar').click();
  // La marca y su nota no se pierden, y se ve que ahí se acabó.
  await q.locator('.porque').last().getByText('aquí me trabé: ¿qué guardaba?').waitFor();
  await q.locator('.porque').last().getByText('Hasta aquí llegué.').waitFor();
  assert.equal(await q.locator('.porque').first().getByText('Hasta aquí llegué.').count(), 0);

  // Al marcar una idea, su pista se va sin dejar hueco y la casilla no se mueve de sitio.
  await q.getByLabel('Respuesta correcta').fill('Al reiniciar se borra la memoria. La tabla de conexiones vuelve a empezar. Se renueva la dirección.');
  const idea = q.locator('.ideas li').nth(1);
  await idea.getByText(/^No nombraste/).waitFor();
  // Posición en la página, no en la ventana: tocar la casilla puede desplazarla.
  const lugar = (que) => que.evaluate((el) => { const c = el.getBoundingClientRect(); return { arriba: Math.round(c.top + scrollY), abajo: Math.round(c.bottom + scrollY), alto: c.height }; });
  const [antes, casilla] = [await lugar(idea), await lugar(idea.locator('input'))];
  await foto(q, '25-idea-sin-marcar');
  await idea.locator('input').check();
  const [despues, texto] = [await lugar(idea), await lugar(idea.locator('.tuya'))];
  assert.ok(despues.alto < antes.alto - 15, `la idea mide ${despues.alto} y medía ${antes.alto}: quedó el hueco`);
  assert.ok(despues.abajo - texto.abajo < 20, 'bajo el texto solo queda el margen');
  assert.equal((await lugar(idea.locator('input'))).arriba, casilla.arriba, 'la casilla tocada no se mueve');
  await foto(q, '25-idea-marcada');
  await idea.locator('input').uncheck();
  await idea.getByText(/^No nombraste/).waitFor(); // si se arrepiente, la pista vuelve
  await boton(q, /2\s*A medias/).click();
  await boton(q, 'Saltar esta vez').click();
  assert.equal(await q.getByLabel('Siguiente pregunta').inputValue(), '¿Por qué borra lo que guardaba?');
  await boton(q, '¿qué guardaba?').waitFor(); // la nota sigue ofreciéndose aparte
  await cerrarSesion(q, 'Me falta qué guarda.', '¿Qué es una VLAN?');
  assert.doesNotMatch(await q.locator('ul.nota').innerText(), /porqués seguidos/, 'fue uno solo');

  // Una respuesta que es solo la marca no se presenta como explicación.
  await q.goto(`${BASE}#/retomar`);
  await q.getByRole('heading', { name: '¿Qué es una VLAN?' }).waitFor();
  await trabarse('todo');
  assert.ok(await porque.isDisabled());
  await boton(q, 'Todavía no lo sé').click();
  assert.ok(await boton(q, /2\s*A medias/).isDisabled());
  await boton(q, /1\s*No lo sabía/).click();
  await cerrarSesion(q, 'De cero.', '¿Quién inventó el switch?');

  // --- En el árbol, la tarjeta sigue a lo que se busca ---
  await q.goto(`${BASE}#/arbol`);
  const tarjeta = q.locator('.ficha-pregunta');
  const dice = (t) => tarjeta.locator('a.tuya').getByText(t).waitFor();
  await dice('¿Quién inventó el switch?');
  await boton(q, 'Ir a su origen').click();
  await dice('¿Qué es una VLAN?');
  await boton(q, 'Buscar').click();
  const buscar = q.getByPlaceholder('Buscar');
  await buscar.fill('router');
  await dice('¿Por qué reiniciar el router arregla el internet?');
  await tarjeta.getByText('Llegaste a 1 porqué.').waitFor();
  await foto(q, '26-buscar');
  await sinDesborde(q);
  await buscar.fill('zanahoria');
  await tarjeta.getByText('Nada coincide con «zanahoria».').waitFor();
  assert.equal(await tarjeta.locator('a').count(), 0, 'no ofrece una pregunta que no coincide');
  await buscar.fill('');
  await dice('¿Qué es una VLAN?'); // vuelve la que se había tocado
  await q.getByText('Sin responder: 1').click();
  await dice('¿Quién inventó el switch?');
  await q.context().close();
});

await paso('¿Y por qué?: el porqué sin respuesta se vuelve la siguiente pregunta y echa raíces', async () => {
  const q = await abrirAparato({ ...devices['Pixel 7'], permissions: ['microphone'] }, '2026-05-04T19:00:00-05:00');
  await q.getByLabel('Tu primera pregunta').fill('¿Por qué reiniciar arregla tantas cosas?');
  await boton(q, 'Guardar y responder').click();
  assert.ok(await boton(q, '¿Y por qué?').isDisabled(), 'sin respuesta no hay de qué preguntar por qué');
  const area = q.getByLabel('Explícalo como si');
  await area.fill('Porque el programa empieza limpio.');
  await boton(q, '¿Y por qué?').click();
  await q.keyboard.type('Porque la memoria se vacía');
  await ve(q, '1 porqué');
  await boton(q, '¿Y por qué?').click();
  await boton(q, '¿Y por qué?').click(); // dos toques no apilan huecos
  assert.equal(await area.inputValue(), 'Porque el programa empieza limpio.\n\n¿Y por qué?\nPorque la memoria se vacía\n\n¿Y por qué?\n');
  await foto(q, '17-porques');
  await sinDesborde(q);
  // Lo importante cabe en la pantalla sin deslizar.
  for (const nombre of ['Hablar', '¿Y por qué?', 'Me trabé aquí', 'Revisar']) {
    const caja = await q.getByRole('button', { name: nombre, exact: true }).boundingBox();
    assert.ok(caja.y + caja.height <= q.viewportSize().height, `${nombre} queda fuera de la pantalla`);
  }
  await boton(q, 'Revisar').click();
  await ve(q, 'Hasta aquí llegué');
  await foto(q, '18-porques-revisar');
  await q.getByRole('button', { name: /2\s*A medias/ }).click();
  assert.equal(await q.getByLabel('Siguiente pregunta').inputValue(), '¿Por qué la memoria se vacía?');

  // El mensaje hablado basta para cerrar, y espera en el inicio.
  await boton(q, 'O dímelo en voz alta').click();
  await boton(q, /^Terminar 0:01/).click();
  await boton(q, /^Escuchar/).waitFor();
  await foto(q, '19-mensaje');
  await boton(q, 'Cerrar sesión').click();
  await ve(q, 'Listo. Puedes cerrar la aplicación.');
  await q.clock.setSystemTime(new Date('2026-05-12T19:00:00-05:00'));
  await q.goto(BASE);
  await ve(q, 'Pasaron 8 días');
  await boton(q, /^Oír lo que te dejaste dicho 0:0/).click();
  await boton(q, /^Parar/).waitFor();
  await foto(q, '20-volver');
  await q.goto(`${BASE}#/arbol`);
  await q.locator('.ficha-pregunta').getByText('¿Por qué la memoria se vacía?').waitFor();
  await boton(q, 'Ir a su origen').click();
  await ve(q, 'Llegaste a 1 porqué.');
  await foto(q, '21-raices');
  await q.context().close();
});

await paso('cerrar un repaso es un toque, y la pista de lo pendiente se conserva', async () => {
  const q = await abrirAparato({ ...devices['Pixel 7'], permissions: ['microphone'] }, '2026-06-01T19:00:00-05:00');
  const D = 86400000;
  const hoy = new Date('2026-06-01T19:00:00-05:00').getTime();
  const pregunta = (id, texto, mas) => ({ id, texto, temaId: 'tema-0', padreId: null, correcta: '', fuente: '', origen: '', creada: hoy - 30 * D, modificada: hoy - 30 * D, borrada: null, ...mas });
  const intento = (id, preguntaId, dias, calificacion) => ({ id, preguntaId, sesionId: null, fecha: hoy - dias * D, texto: 'algo', trabas: [], calificacion });
  await sembrar(q, {
    preguntas: [pregunta('vieja', '¿Qué es un hash?', { correcta: 'Una huella de tamaño fijo. No se puede devolver.' }), pregunta('abierta', '¿Para qué sirve la sal?'), pregunta('dura', '¿Qué es Kerberos?', { correcta: 'Reparte boletos.' })],
    intentos: [intento('i1', 'vieja', 10, 3), intento('i2', 'dura', 5, 1), intento('i3', 'dura', 4, 1)],
    sesiones: [{ id: 's1', inicio: hoy - 4 * D - 1, fin: hoy - 4 * D, preguntaIds: ['dura'], dondeQuede: 'Entendí la huella; me falta la sal.', siguienteId: 'abierta' }],
  });
  await q.goto(`${BASE}#/diez`);
  await q.getByRole('heading', { name: '¿Qué es un hash?' }).waitFor();
  await q.getByLabel('Explícalo como si').fill('Una huella siempre del mismo tamaño, que no se puede devolver.');
  // Quitar una grabación por accidente tiene vuelta.
  await q.getByRole('button', { name: 'Hablar', exact: true }).click();
  await boton(q, /^Terminar 0:01/).click();
  await boton(q, /^Quitar la grabación/).click();
  await ve(q, 'Grabación quitada.');
  await boton(q, 'Recuperarla').click();
  await boton(q, /^Escuchar/).waitFor();
  await boton(q, 'Revisar').click();
  await marcarIdeas(q);
  await ve(q, 'Dijiste las 2 ideas.');
  await nota(q, 4).click();
  await ve(q, 'Ya puedes cerrar');
  await foto(q, '22-cierre-repaso');
  await boton(q, 'Cerrar sesión').click();
  await ve(q, 'Listo. Puedes cerrar la aplicación.');
  await q.goto(BASE);
  await boton(q, /Retomar.*¿Para qué sirve la sal\?/s).waitFor();
  await ve(q, 'Entendí la huella; me falta la sal.');
  // La que no sale por tercera vez se dice, sin regañar, y se puede saltar el segundo intento.
  await q.goto(`${BASE}#/diez`);
  await q.getByRole('heading', { name: '¿Qué es Kerberos?' }).waitFor();
  await ve(q, 'La explicaste hace 4 días');
  await boton(q, 'Todavía no lo sé').click();
  assert.ok(await nota(q, 2).isDisabled());
  await nota(q, 1).click();
  await foto(q, '23-segundo-vacio');
  await boton(q, 'Saltar esta vez').click();
  await ve(q, 'no salió tres veces seguidas');
  await foto(q, '24-resiste');
  await ve(q, 'Ya puedes cerrar');
  await boton(q, 'Poner otra pregunta').click();
  await ve(q, 'Dos líneas y cierras');
  await q.getByLabel('Siguiente pregunta').fill('¿Qué es un boleto en Kerberos?');
  await boton(q, 'Cerrar sesión').click();
  await ve(q, 'Falta «Dónde quedé»');
  await q.context().close();
});

await paso('nada escrito se pierde al cambiar de pregunta, editar o venir de una sesión vieja', async () => {
  const q = await abrirAparato({ ...devices['Pixel 7'], permissions: ['microphone'] });
  const D = 86400000;
  const hoy = Date.now();
  const pregunta = (id, texto, mas) => ({ id, texto, temaId: 'tema-0', padreId: null, correcta: '', fuente: '', origen: '', creada: hoy - 30 * D, modificada: hoy - 30 * D, borrada: null, ...mas });
  const viejo = { id: 'i0', preguntaId: 'c', sesionId: 's0', fecha: hoy - 1000, texto: 'antes', trabas: [], audios: [], calificacion: 3 };
  await sembrar(q, {
    preguntas: [pregunta('a', '¿Qué es un puerto?'), pregunta('b', '¿Qué es un socket?', { correcta: 'IP y puerto.' }), pregunta('c', '¿Qué es un proxy?')],
    intentos: [{ ...viejo, id: 'i1', preguntaId: 'b', fecha: hoy - 9 * D, sesionId: null }, viejo],
    // Así la dejaba la versión anterior: ya calificada y de vuelta en su respuesta.
    ajustes: [{ clave: 'sesionActiva', valor: { id: 's0', inicio: hoy - 5000, preguntaId: 'c', paso: 'responder', texto: 'antes', trabas: [], audios: [], correcta: '', fuente: '', origen: '', intentoId: 'i0', hechas: ['c'], dondeQuede: '', siguiente: null, enlazar: true } }],
  });
  const guardado = (almacen, id) => q.evaluate(async ([a, i]) => (await (await import('./js/bd.js')).leerTodo())[a].find((x) => x.id === i), [almacen, id]);
  await q.goto(`${BASE}#/sesion`);
  await q.getByLabel('Explícalo como si').fill('antes y algo más');
  await boton(q, 'Parar aquí').click();
  await cerrarSesion(q, 'x y', '¿Qué es un socket?');
  assert.equal((await guardado('intentos', 'i0')).texto, 'antes y algo más');

  // Respuesta pegada sin calificar, y se abre otra pregunta.
  await q.goto(`${BASE}#/retomar/a`);
  await q.getByLabel('Explícalo como si').fill('una puerta');
  await boton(q, 'Revisar').click();
  await q.getByLabel('Respuesta correcta').fill('Un número que separa servicios.');
  await q.goto(`${BASE}#/retomar/b`);
  await q.getByRole('heading', { name: '¿Qué es un socket?' }).waitFor();
  await q.goto(`${BASE}#/retomar/a`);
  await boton(q, 'Revisar').click();
  await q.getByText('Un número que separa servicios.').first().waitFor();
  // Cambiar la fuente con esa pregunta a medio revisar no se deshace al calificar.
  await q.goto(`${BASE}#/editar/a`);
  await q.getByLabel('De dónde salió').fill('un libro de redes');
  await boton(q, 'Guardar cambios').click();
  await q.getByRole('heading', { name: '¿Qué es un puerto?' }).waitFor();
  await q.goto(`${BASE}#/sesion`);
  await marcarIdeas(q);
  await nota(q, 3).click();
  await ve(q, 'Cerrar sesión');
  assert.equal((await guardado('preguntas', 'a')).fuente, 'un libro de redes');

  // La siguiente que se escribió antes de repasar otra sigue ahí, y sale de la primera.
  if (!await q.getByLabel('Siguiente pregunta').isVisible()) await boton(q, 'Poner otra pregunta').click();
  await q.getByLabel('Siguiente pregunta').fill('¿Quién reparte los puertos?');
  await boton(q, /repasar otra/).click();
  await q.getByLabel('Explícalo como si').fill('ip y puerto');
  await boton(q, 'Revisar').click();
  await marcarIdeas(q);
  await nota(q, 3).click();
  await ve(q, 'Sale de «¿Qué es un puerto?»');
  assert.equal(await q.getByLabel('Siguiente pregunta').inputValue(), '¿Quién reparte los puertos?');
  await cerrarSesion(q, 'puertos');
  const hija = await q.evaluate(async () => (await (await import('./js/bd.js')).leerTodo()).preguntas.find((x) => x.texto === '¿Quién reparte los puertos?'));
  assert.equal(hija.padreId, 'a');

  // Tocar «Guardar» con el tema recién escrito: la pregunta espera al tema, aunque tarde.
  await q.goto(`${BASE}#/nueva`);
  await q.getByRole('textbox', { name: 'Pregunta', exact: true }).fill('¿Quién fue Heródoto?');
  await q.locator('summary').first().click();
  await boton(q, 'Otro tema').click();
  await q.waitForTimeout(500); // sin autoguardado pendiente: si no, el envío lo esperaría y taparía la carrera
  await q.getByLabel('Nombre del tema nuevo').fill('Historia');
  await q.evaluate(() => new Promise((listo) => {
    const a = indexedDB.open('preguntas');
    a.onsuccess = () => {
      const almacen = a.result.transaction('temas', 'readwrite').objectStore('temas');
      const hasta = performance.now() + 400;
      const ocupar = () => { if (performance.now() < hasta) almacen.get('x').onsuccess = ocupar; else a.result.close(); };
      ocupar();
      listo();
    };
  }));
  await q.getByRole('button', { name: 'Guardar', exact: true }).tap();
  await ve(q, 'Pregunta guardada');
  const nombre = await q.evaluate(async () => {
    const d = await (await import('./js/bd.js')).leerTodo();
    return d.temas.find((t) => t.id === d.preguntas.find((x) => x.texto === '¿Quién fue Heródoto?').temaId)?.nombre;
  });
  assert.equal(nombre, 'Historia');

  // Una llamada corta el micrófono: lo dicho hasta ahí queda guardado sin tocar nada.
  await q.goto(`${BASE}#/retomar`);
  await q.evaluate(() => {
    const abrir = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { window.flujo = await abrir(c); return window.flujo; };
  });
  await q.getByRole('button', { name: 'Hablar', exact: true }).click();
  await boton(q, /^Terminar 0:01/).waitFor();
  await q.evaluate(() => window.flujo.getTracks().forEach((t) => t.stop()));
  await boton(q, /^Escuchar 0:01/).waitFor();
  await q.context().close();
});

await paso('si no se puede guardar, el texto no se pierde de vista y una grabación fallida no bloquea', async () => {
  const q = await abrirAparato({ ...devices['Pixel 7'], permissions: ['microphone'] });
  await q.getByLabel('Tu primera pregunta').fill('¿Qué pasa sin espacio?');
  await boton(q, 'Guardar y responder').click();
  const area = q.getByLabel('Explícalo como si');
  await area.fill('primero');
  await q.waitForTimeout(500);
  await q.evaluate(() => {
    window.put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function poner(v) { if (this.name === 'audios') throw new DOMException('lleno', 'QuotaExceededError'); return window.put.call(this, v); };
  });
  await q.getByRole('button', { name: 'Hablar', exact: true }).click();
  await boton(q, /^Terminar 0:01/).click();
  await ve(q, 'No se pudo guardar la grabación');
  await q.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('lleno', 'QuotaExceededError'); }; });
  await area.fill('primero y segundo');
  await q.evaluate(() => { location.hash = '#/inicio'; });
  await ve(q, /^No se pudo guardar: /);
  assert.equal(await area.inputValue(), 'primero y segundo');
  assert.equal(await q.evaluate(() => location.hash), '#/sesion');
  await q.evaluate(() => { IDBObjectStore.prototype.put = window.put; });
  await boton(q, 'Revisar').click();
  await ve(q, 'primero y segundo');
  await q.context().close();
  errores.splice(0, errores.length, ...errores.filter((e) => !/QuotaExceeded|lleno|Abort|exception/i.test(e)));
});

await paso('con el teclado abierto se ve lo que se escribe, y la nota cabe con poco ancho', async () => {
  const q = await abrirAparato({ ...devices['Pixel 7'] });
  await q.getByLabel('Tu primera pregunta').fill('¿Se ve lo que escribo con el teclado abierto?');
  await boton(q, 'Guardar y responder').click();
  const seVe = async (campo) => {
    await campo.tap();
    await q.setViewportSize({ width: 360, height: 380 }); // lo que deja libre el teclado
    await campo.pressSequentially('hola');
    await q.waitForTimeout(300);
    const [c, b] = [await campo.boundingBox(), await q.locator('.barra-inferior').boundingBox()];
    assert.ok(b.y - Math.max(c.y, 0) >= 50, `la barra tapa el campo: quedan ${Math.round(b.y - c.y)} px`);
    await q.setViewportSize({ width: 412, height: 839 });
  };
  await seVe(q.getByLabel('Explícalo como si'));
  await boton(q, 'Revisar').click();
  await q.getByLabel('Respuesta correcta').fill('Sí se ve.');
  await q.setViewportSize({ width: 320, height: 600 });
  await q.evaluate(() => window.aplicarTema('oscuro', 'enorme'));
  await sinDesborde(q);
  await q.evaluate(() => window.aplicarTema('oscuro', 'normal'));
  await nota(q, 1).click();
  await seVe(q.getByLabel('Segundo intento'));
  await q.context().close();
});

await paso('temas editables y modo claro', async () => {
  await pc.goto(`${BASE}#/ajustes`);
  await abrir(pc, 'Temas', 'Apariencia');
  await pc.getByLabel('Tema nuevo').fill('Historia');
  await boton(pc, 'Añadir').click();
  await pc.getByLabel('Nombre del tema Historia').waitFor();
  await pc.getByText('Claro', { exact: true }).click();
  await foto(pc, '13-ajustes-claro');
  await pc.goto(`${BASE}#/arbol`);
  await pc.reload();
  assert.equal(await pc.evaluate(() => document.documentElement.dataset.apariencia), 'claro');
  await foto(pc, '14-arbol-claro');
});

await paso('ningún error en consola y ninguna conexión a otro sitio', async () => {
  assert.deepEqual(errores, []);
  assert.deepEqual(ajenas, []);
});

await navegador.close();
servidor.closeAllConnections();
servidor.close();
console.log(`${hechos} pasos bien.`);
