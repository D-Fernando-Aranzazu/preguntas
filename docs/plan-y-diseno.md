# Plan y decisiones de diseño

**Problema.** Lo difícil no es empezar a estudiar, es retomar. Cada sesión termina dejando una pregunta propia abierta, y volver cuesta un toque.

**Volver por curiosidad, no por presión.** Sin rachas, puntos ni culpa. Lo que invita a volver:

- la pregunta abierta y «Dónde quedé», primero al abrir;
- tras una ausencia, un saludo sin regaño, y el tiempo fuera cuenta a favor en el repaso;
- un árbol que crece hacia arriba con cada pregunta y hacia abajo con cada porqué;
- el origen de una palabra al cerrar cada sesión (se puede apagar);
- capturar una pregunta desde el menú Compartir.

**Dos ideas que sostienen todo**

- *¿Y por qué?* El borde de lo que sabes es la mejor siguiente pregunta. La aplicación te lleva hasta ese borde y lo guarda por ti.
- *Un mensaje para quien vuelve.* Retomar cuesta porque se pierde el hilo; oír tu propia voz diciendo dónde ibas lo devuelve.

**Reglas que la descripción dejaba abiertas**

| Caso | Decisión |
|---|---|
| Siempre hay una pendiente, así que los repasos nunca saldrían en «10 minutos» | Si hoy ya se respondió una pregunta por primera vez, sirve el repaso |
| Dejar de escribir a la mitad | «Parar aquí» guarda el borrador y lleva al cierre; si no hay nada escrito, solo sale |
| Varios repasos seguidos | Son una misma sesión, con un solo cierre |
| Ya había una siguiente pregunta | El cierre la propone; dejarla no crea otra |
| Muchos repasos acumulados | Se dice cuántos hay y «Con uno basta» |
| Borrar una pregunta con hijas | Las hijas pasan a colgar de la anterior |

**Diseño.** Grises neutros y un acento verde liquen. Dos letras con significado: Literata para lo que escribe la persona, Atkinson Hyperlegible para lo que dice la aplicación. El inicio se apoya en el tronco del propio árbol.

**Técnica.** Módulos de JavaScript sin dependencias. La lógica está en funciones puras con pruebas. El nivel de cada pregunta se calcula del historial. Una política de seguridad en `index.html` impide cualquier conexión externa.
