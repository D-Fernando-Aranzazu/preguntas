// Servidor local mínimo para probar en el computador: npm run servir

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2',
};

// `prefijo` imita a GitHub Pages, que publica en /nombre-del-repositorio/.
export function servir(puerto, prefijo = '/') {
  const servidor = createServer(async (pedido, respuesta) => {
    const ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
    try {
      if (!ruta.startsWith(prefijo)) throw new Error('fuera');
      const relativa = normalize(ruta.slice(prefijo.length)) === '.' ? 'index.html' : normalize(ruta.slice(prefijo.length));
      if (relativa.startsWith('..')) throw new Error('fuera');
      const contenido = await readFile(join(raiz, relativa));
      respuesta.writeHead(200, { 'content-type': TIPOS[extname(relativa)] ?? 'application/octet-stream' }).end(contenido);
    } catch {
      respuesta.writeHead(404).end('No encontrado');
    }
  });
  return new Promise((cumplir) => servidor.listen(puerto, '127.0.0.1', () => cumplir(servidor)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const puerto = Number(process.argv[2] ?? 8080);
  await servir(puerto);
  console.log(`Preguntas en http://localhost:${puerto}`);
}
