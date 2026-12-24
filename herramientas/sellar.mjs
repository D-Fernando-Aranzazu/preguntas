// Escribe en sw.js la lista de archivos y una versión calculada de su contenido.
// Ejecutar `npm run sellar` después de cambiar cualquier archivo de la aplicación:
// sin eso, los celulares con la app instalada no se enteran del cambio.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const CARPETAS = ['css', 'fuentes', 'iconos', 'js'];

export function calcularSello() {
  const deCarpeta = CARPETAS.flatMap((c) => readdirSync(raiz + c, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.endsWith('.txt'))
    .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').slice(raiz.length).replace(/^\//, '')));
  const archivos = ['index.html', 'manifest.webmanifest', ...deCarpeta.sort()];
  const suma = createHash('sha256');
  for (const a of archivos) suma.update(a).update(readFileSync(raiz + a));
  return { version: suma.digest('hex').slice(0, 10), archivos: ['./', ...archivos.slice(1)] };
}

export function sellado(sw, { version, archivos }) {
  return sw
    .replace(/const VERSION = '.*';/, `const VERSION = '${version}';`)
    .replace(/const ARCHIVOS = \[[^\]]*\];/, `const ARCHIVOS = [\n${archivos.map((a) => `  '${a}',`).join('\n')}\n];`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ruta = `${raiz}sw.js`;
  const sello = calcularSello();
  writeFileSync(ruta, sellado(readFileSync(ruta, 'utf8'), sello));
  console.log(`Versión ${sello.version}, ${sello.archivos.length} archivos.`);
}
