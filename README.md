# Preguntas

Aplicación personal para estudiar a partir de preguntas propias y, sobre todo, para **retomar** después de una pausa. Funciona en Android y en el computador, sin internet después de la primera carga. No tiene cuentas, anuncios, IA ni rastreadores.

## Publicarla gratis en GitHub Pages

Instalar una aplicación web exige que esté en una dirección `https`. GitHub Pages la da gratis.

1. Entra a <https://github.com/new>, ponle de nombre `preguntas`, elige **Public** y crea el repositorio.
2. Toca **uploading an existing file** y arrastra **el contenido** de esta carpeta (que `index.html` quede en la raíz, no dentro de otra carpeta). Confirma con **Commit changes**.
3. Ve a **Settings → Pages**. En *Source* deja **Deploy from a branch**, elige la rama `main`, la carpeta `/ (root)` y guarda.
4. En uno o dos minutos queda en `https://TU-USUARIO.github.io/preguntas/`.

El repositorio público contiene solo el programa. Tus preguntas nunca salen de tu aparato.

Con terminal:

```bash
git remote add origin https://github.com/TU-USUARIO/preguntas.git
git push -u origin main
```

## Instalarla en Android

1. Abre la dirección en **Chrome**.
2. Menú **⋮ → Añadir a pantalla de inicio → Instalar**. También aparece un botón **Instalar en este aparato** en Ajustes y al cerrar una sesión.
3. Ábrela una vez con internet. Desde ahí funciona en modo avión.

Si usas un launcher minimalista:

- Instalada, aparece en la lista como cualquier aplicación. Ponla entre tus favoritas.
- Mantenerla presionada ofrece **Tengo 10 minutos** y **Nueva pregunta**, si tu launcher muestra accesos directos.
- En **Compartir**, desde el navegador u otra aplicación, elige **Preguntas**: guarda el enlace como fuente y te pide la pregunta.

En el computador: Chrome o Edge muestran un icono de instalar en la barra de direcciones.

## Probarla en el computador sin publicarla

Abrir `index.html` con doble clic no sirve: el navegador bloquea los módulos. Hace falta un servidor local:

```bash
npm run servir              # con Node 20 o superior; no instala nada
python3 -m http.server 8080 # o con Python
```

Luego abre <http://localhost:8080>.

## No perder nada

- Los datos viven en IndexedDB, **en cada aparato por separado**. Borrar los datos del navegador o desinstalar puede eliminarlos.
- **Ajustes → Guardar copia** descarga un JSON con todo. A los 7 días sin copia, el inicio lo recuerda en una línea.
- Celular y computador no se sincronizan solos. Para juntarlos, guarda copia en uno, pásala al otro y elige **Combinar**: no duplica, y si editaste lo mismo en ambos gana lo más reciente.
- Actualiza la aplicación en ambos aparatos antes de pasar copias: una versión vieja no abre las de una más nueva.
- Toda importación se puede deshacer desde Ajustes. Eso también revierte lo que hayas escrito después de importar.

## Copia en una carpeta sincronizada

**Ajustes → Copia en una carpeta** mantiene al día un archivo, `preguntas-copia.json`, en una carpeta que eliges una vez. Si esa carpeta la sincroniza Syncthing, la copia llega sola al computador, sin nube.

1. Crea una carpeta en el celular, por ejemplo `Documentos/Preguntas`. Android no permite elegir Descargas ni la raíz del almacenamiento.
2. En la aplicación: **Ajustes → Elegir carpeta** y permite el acceso.
3. Comparte esa carpeta en Syncthing.

Qué esperar:

- Necesita Chrome 132 o posterior. Sin eso, usa **Guardar copia** y mueve el archivo.
- Mientras la aplicación siga abierta se actualiza sola. Al reabrirla, Chrome para Android vuelve a pedir permiso: es una regla del navegador. La pregunta aparece al tocar **Cerrar sesión**; responder **Permitir** es el único toque extra. En el computador, Chrome puede recordar el permiso.
- No se actualiza con la aplicación cerrada.
- Es solo de salida: nunca cambia lo guardado en la aplicación ni borra archivos. Tampoco escribe encima si el archivo tiene datos que faltan en el aparato, ni cuando la aplicación está vacía.
- Usa una carpeta o un aparato por copia. Si celular y computador escriben el mismo archivo, cada uno se detendrá al ver datos ajenos y te ofrecerá combinar.
- El archivo empieza con un `resumen` legible (pregunta, tema, nivel, explicaciones) y sigue con todos los datos. **Importar copia** también lo acepta.
- Contiene todo lo que escribes: no lo subas a un repositorio público.

## Qué hay en cada pantalla

- **Inicio.** **Retomar** abre la pregunta que dejaste pendiente. **Tengo 10 minutos** trae un repaso; el propio botón dice qué va a servir.
- **Responder.** Escribe o toca **Hablar**. La grabación se queda en el aparato (unos 180 KB por minuto, máximo 5 minutos), no se transcribe y va incluida en la copia de seguridad.
- **¿Y por qué?** Baja un nivel más en tu explicación. Donde no sepas seguir, deja el hueco: al cerrar se convierte en tu siguiente pregunta.
- **Revisar.** Pega la respuesta correcta y la aplicación la parte en ideas (por viñetas, líneas u oraciones; si es muy larga, en siete tramos como máximo). Marca las que sí dijiste, con esas palabras u otras. Debajo de cada una aparece qué términos suyos no escribiste: es una pista, compara palabras y no significados. Para corregir una idea, corrige la respuesta.
- **Calificar.** La nota la pones tú, hasta donde lo que marcaste la sostiene: «Lo expliqué perfecto» pide todas las ideas y «Bien», al menos la mitad. Sin una respuesta con qué comparar, lo más alto es «Bien».
- **Segundo intento.** Si no salió (1 o 2) y hay respuesta correcta, se tapa y la explicas otra vez. No cambia la nota ni la fecha, y se puede saltar. Queda guardado junto al primero.
- **Cerrar.** «Dónde quedé» se puede escribir o decir en voz alta (hasta un minuto). Al volver, el inicio te deja oírlo. Después de un repaso basta un toque: la pregunta pendiente y su pista siguen ahí.
- **Repasar.** Cada vez que una pregunta vuelve, pide explicarla de otra forma: con un ejemplo, una comparación, sin palabras técnicas. Si la última vez no salió, solo pide explicarla.
- **Árbol.** Cada pregunta es un nudo. Una yema cerrada está sin responder; cada nivel ganado le saca otro par de hojas, y dominada da fruto. Lo explicado un solo día no pasa de «Tomando forma»: «Firme» es lo que recordaste otro día. Las raíces crecen con cada porqué respondido. Toca una rama para explicarla o preguntar desde ahí, acércate con dos dedos (en el computador, los botones o doble clic), y usa los filtros o la búsqueda para iluminar solo lo que te interesa. **Ver crecer** muestra la historia.
- **Libro** (dentro de Árbol). Tu mejor explicación de cada pregunta (la última que salió bien o el último segundo intento), por capítulos. Lo que toca repasar hoy solo se asoma. Se imprime o se descarga en Markdown, que abre Obsidian.

## Cómo decide qué toca

| Calificación | Efecto | Si es la primera vez |
|---|---|---|
| 1 No lo sabía | vuelve al primer escalón | 1 día |
| 2 A medias | baja un escalón | 1 día |
| 3 Bien | sube un escalón | 3 días |
| 4 Lo expliqué perfecto | sube dos escalones | 7 días |

Escalones: 1, 3, 7, 16 y 35 días. Además:

- **Volver tarde cuenta a favor.** Si tocaba a los 3 días, volviste a los 20 y la sabías, ya superaste el escalón de 16.
- **Repasar antes de tiempo no sube el nivel**, porque recordar algo reciente demuestra poco.
- El nivel no se guarda: se calcula del historial. Por eso combinar copias no lo daña.

**Retomar** abre siempre la pendiente. **Tengo 10 minutos** sirve un repaso vencido y, si no hay, la pendiente. Dos excepciones evitan que lo nuevo deje de salir:

- Un repaso que no salió no se sirve dos veces seguidas si hay otra cosa.
- Tras cinco repasos seguidos sirve la pendiente; si hay más de seis esperando, tras diez.

Entre varios repasos va primero el que más lleva esperando, para que ninguno se quede atrás. La excepción es el primero al volver tras tres días o más: ahí sale el menos atrasado para su intervalo, el que más probablemente todavía se recuerda, porque regresar ya cuesta.

`pruebas/semanas.test.mjs` simula semanas de uso con distintas formas de calificar, de olvidar y de faltar. Comprueba que con una sesión diaria los repasos no pasen de doce en espera en 60 días, que nunca haya más de diez sesiones sin una pregunta nueva y que en medio año ninguna se quede olvidada (lo peor, faltando mucho, fueron 40 días de atraso). `VER=1 node --test pruebas/semanas.test.mjs` muestra las cifras.

## Por qué está hecha así

| Decisión | Apoyo |
|---|---|
| Responder de memoria antes de mirar; repasos espaciados; explicar con palabras propias | Dunlosky et al. (2013), *Improving Students' Learning With Effective Learning Techniques*. Práctica de recuperación y distribuida: utilidad alta. Autoexplicación: moderada. |
| «¿Y por qué?» | Dunlosky et al. (2013): preguntarse el porqué (interrogación elaborativa) tiene utilidad moderada. Rozenblit y Keil (2002), *The misunderstood limits of folk science*: creemos entender las cosas mejor de lo que las entendemos, y se nota al explicarlas paso a paso. |
| Cerrar siempre con una pregunta abierta | [Ghibellini y Meier (2025)](https://doi.org/10.1057/s41599-025-05000-w): hay una tendencia general a **retomar** lo interrumpido. El mismo metaanálisis no encontró que lo inconcluso se **recuerde** mejor; por eso existe «Dónde quedé». |
| «Mi momento»: cuando pase X, abro la aplicación | [Gollwitzer y Sheeran (2006)](https://doi.org/10.1016/S0065-2601(06)38002-1): los planes de ese tipo ayudan a cumplir metas (d = 0,65 en 94 estudios). |
| Explicarla otra vez después de leer la respuesta | Es práctica de recuperación con la respuesta reciente. Por eso no sube la nota: lo que cuenta es recordarla otro día. |
| Sin rachas, puntos ni avisos | Decisión de diseño: una racha rota castiga justo el momento en que más importa volver. |

## Código

Sin dependencias ni compilación.

```
index.html, manifest.webmanifest, sw.js
css/estilos.css
js/
  app.js          arranque, rutas, instalación
  repaso.js       algoritmo de repaso (puro)
  cola.js         qué pregunta sigue (puro)
  ramas.js        forma del árbol (puro)
  comparar.js     términos que faltaron (puro)
  ideas.js        partir la respuesta en ideas y medir lo dicho (puro)
  porques.js      niveles de «¿Y por qué?» (puro)
  libro.js        capítulos y Markdown (puro)
  retos.js        una forma distinta de explicar en cada repaso
  paisaje.js      dibujo animado del árbol
  voz.js          grabar y escuchar
  pantalla.js     no dejar que se apague mientras piensas o hablas
  carpeta.js      copia de salida en una carpeta
  resumen.js      vista legible dentro de la copia (puro)
  respaldo.js     exportar, validar y combinar (puro)
  calendario.js   recordatorio .ics (puro)
  sesion.js       responder → revisar → (repetir) → cerrar
  bd.js           IndexedDB
  dom.js, fechas.js, temporizador.js, palabras.js, tema.js
  vistas/         una por pantalla
pruebas/          algoritmo, cola, ideas, semanas simuladas, respaldo y recorrido en navegador
herramientas/     servidor local y sellado de versión
```

```bash
npm test            # pruebas de la lógica, sin instalar nada
npm run navegador   # recorrido completo en Chromium; necesita Playwright
npm run sellar      # obligatorio tras cambiar un archivo de la aplicación
```

`sellar` actualiza en `sw.js` la lista de archivos y la versión. Sin eso, los aparatos con la aplicación instalada no reciben el cambio; `npm test` avisa si se te olvidó.

Tipografías: Atkinson Hyperlegible Next (Braille Institute) y Literata, ambas con licencia SIL OFL, incluidas en `fuentes/`.
