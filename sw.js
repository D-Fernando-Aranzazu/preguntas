// Service worker: guarda la aplicación completa para abrirla sin internet.
// Las dos constantes las escribe `npm run sellar`; no se editan a mano.

const VERSION = '2c313b0151';
const ARCHIVOS = [
  './',
  'manifest.webmanifest',
  'css/estilos.css',
  'fuentes/atkinson.woff2',
  'fuentes/literata.woff2',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-adaptable-512.png',
  'iconos/icono-monocromo-512.png',
  'iconos/icono.svg',
  'js/app.js',
  'js/bd.js',
  'js/calendario.js',
  'js/carpeta.js',
  'js/cola.js',
  'js/comparar.js',
  'js/dom.js',
  'js/fechas.js',
  'js/ideas.js',
  'js/libro.js',
  'js/paisaje.js',
  'js/palabras.js',
  'js/pantalla.js',
  'js/porques.js',
  'js/ramas.js',
  'js/repaso.js',
  'js/respaldo.js',
  'js/resumen.js',
  'js/retos.js',
  'js/sesion.js',
  'js/tema.js',
  'js/temporizador.js',
  'js/vistas/ajustes.js',
  'js/vistas/arbol.js',
  'js/vistas/comunes.js',
  'js/vistas/formulario.js',
  'js/vistas/inicio.js',
  'js/vistas/libro.js',
  'js/vistas/pregunta.js',
  'js/vistas/repasos.js',
  'js/vistas/sesion.js',
  'js/vistas/voz.js',
  'js/voz.js',
];

const CACHE = `preguntas-${VERSION}`;

self.addEventListener('install', (e) => {
  // cache: 'reload' evita guardar archivos viejos de la caché del navegador.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith('preguntas-') && nombre !== CACHE) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

// La versión nueva espera a que toques "Actualizar": no interrumpe lo que escribes.
self.addEventListener('message', (e) => { if (e.data === 'activar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Toda navegación (también la de compartir, con ?texto=…) abre la misma página.
    const guardado = request.mode === 'navigate' ? await cache.match('./') : await cache.match(request);
    return guardado ?? fetch(request);
  })());
});
