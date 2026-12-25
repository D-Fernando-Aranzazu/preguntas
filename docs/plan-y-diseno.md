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

**Que no parezca aprendido lo que no lo está**

- La nota se apoya en ideas marcadas, no en la sensación. La aplicación no juzga lo escrito: pone las ideas delante y limita las notas altas cuando faltan.
- El segundo intento sirve para irse habiéndola explicado bien una vez, pero no cuenta para la fecha: lo recién leído siempre parece sabido.
- «Firme» exige haber recordado la pregunta un día distinto.
- El libro muestra la mejor explicación y dice cuándo se escribió con la respuesta recién leída.

**Reglas que la descripción dejaba abiertas**

| Caso | Decisión |
|---|---|
| Siempre hay una pendiente, así que los repasos nunca saldrían en «10 minutos» | «Retomar» es la pendiente y «10 minutos», el repaso. El botón dice cuál de los dos toca |
| Una pregunta que no sale volvería todos los días y taparía el resto | No se sirve dos veces seguidas; tras cinco repasos entra la pendiente, o tras diez si hay muchos |
| Varios repasos vencidos | La que más lleva esperando; al volver de una ausencia, primero una que todavía se recuerda |
| Muchos vencidos tras una ausencia | Primero lo que todavía se puede recordar |
| Una respuesta pegada de cuarenta frases | Siete casillas como máximo: por párrafos o por tramos |
| Respondió sin escribir ni grabar | Solo cabe «No lo sabía»; puede volver a su respuesta |
| Calificó 1 o 2 sin pegar la respuesta | No hay segundo intento: no habría qué tapar |
| Cerró la aplicación en el segundo intento | Vuelve ahí, con lo escrito; se puede saltar |
| Tres veces seguidas sin salir | El cierre sugiere preguntar algo más pequeño |
| Cerrar después de un repaso | La pendiente y su pista siguen valiendo: no hay que escribir otra |
| La misma sesión en dos ventanas | Cada escritura sube un número; la ventana atrasada avisa y no pisa |
| No se pudo guardar | La pantalla no cambia y el texto sigue a la vista |
| Dejar de escribir a la mitad | «Parar aquí» guarda el borrador y lleva al cierre; si no hay nada escrito, solo sale |
| Varios repasos seguidos | Son una misma sesión, con un solo cierre |
| Ya había una siguiente pregunta | El cierre la propone; dejarla no crea otra |
| Muchos repasos acumulados | Se dice cuántos hay y «Con uno basta» |
| Borrar una pregunta con hijas | Las hijas pasan a colgar de la anterior |

**Diseño.** Grises neutros y un acento verde liquen. Dos letras con significado: Literata para lo que escribe la persona, Atkinson Hyperlegible para lo que dice la aplicación. El inicio se apoya en el tronco del propio árbol.

**Técnica.** Módulos de JavaScript sin dependencias. La lógica está en funciones puras con pruebas. El nivel de cada pregunta se calcula del historial. Una política de seguridad en `index.html` impide cualquier conexión externa.
