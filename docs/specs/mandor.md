# Mandor — estado actual

Fecha: 2026-12-12. Hitos H1 a H13 cerrados.

Única spec de lo construido. Dice qué hay y por qué es así. Paquetes, gates, fronteras, lint y
tests viven en `CONTRIBUTING.md` y aquí no se repiten. Lo que falta: [pendiente.md](pendiente.md).
Cómo se revisa: [../revision.md](../revision.md). Si esta página choca con el código, gana el
código y se corrige la página.

## Producto

Dos apps de escritorio, una base de código. Mandor Realtime (`apps/async`) para conexiones que
quedan abiertas; Mandor Request (`apps/sync`) para peticiones con respuesta. Una CLI, `mandor`
(`apps/cli`, paquete npm `@usemandor/cli`), lista los workspaces de las dos y corre las colecciones
de Request en una terminal o en CI: [§CLI](#cli).

Lo que no cambia nunca:

- Local primero. Un origen conectado es opcional y `Local` no se borra. **Trinquete**: nada que
  hoy funciona en local pasa a exigir remoto.
- El usuario nunca ve git: ni la palabra, ni una ruta, ni un botón de push. Ve **orígenes**.
- Sin cuenta, sin backend propio, sin telemetría (ni anónima, ni de errores, ni opt-out).
- Dos instaladores con versiones independientes: `realtime-vX.Y.Z`, `request-vX.Y.Z`.
- Solo `apps/*` elige app.
- Dos responsabilidades y nada más: un valor que el usuario marcó secreto en una variable de
  entorno nunca llega al remoto, y ninguna ejecución maliciosa ocurre por culpa de Mandor. Lo
  demás es decisión del usuario: nada bloquea, nada regaña. Vara: lo que Postman, Bruno e
  Insomnia dejan pasar, pasa.

## Hitos cerrados

| Hito                                               | Dejó                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Lo prueba (e2e)                                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| H1 Rebanada vertical                               | WebSocket de punta a punta: abrir, enviar, leer, guardar en disco                                                                                                                                                                                                                                                                                                                                                                                                                                  | `realtime-road`                                                                                                                     |
| H2 Workbench                                       | Rejilla de grupos, pestañas de cualquier tipo, lateral, paleta, sesión restaurada                                                                                                                                                                                                                                                                                                                                                                                                                  | `workbench-path`, `group-layout`, `chrome-shape`                                                                                    |
| H3 Colecciones, entornos, variables                | Árbol de colecciones, entornos, `{{var}}`, secretos                                                                                                                                                                                                                                                                                                                                                                                                                                                | `collection-path`, `environment-connection`, `globals`                                                                              |
| H4 Async completo                                  | Socket.IO v2 a v4 con acks, AsyncAPI entra y sale, reconexión, grabación, schema por mensaje                                                                                                                                                                                                                                                                                                                                                                                                       | `socketio-path`, `asyncapi-*`, `reconnect-path`, `schema-editor`                                                                    |
| H5 Sync (absorbió H6)                              | HTTP, GraphQL, OpenAPI, Postman, HAR, curl, snippets, historial, cookies, OAuth; instaladores con fuses                                                                                                                                                                                                                                                                                                                                                                                            | `request-road`, `request-send`, `graphql`, `import-*`, `har`, `curl-and-snippets`, `history`, `oauth-and-cookies`                   |
| H7 Orígenes y conflictos                           | Orígenes conectados, sincronización, merge de tres vías, pestaña de conflicto                                                                                                                                                                                                                                                                                                                                                                                                                      | `two-machines-one-origin`                                                                                                           |
| H8 Robustez                                        | Memoria plana, entrada hostil topada, arranque con presupuesto, updater por canales beta y estable, respuesta validada por esquema                                                                                                                                                                                                                                                                                                                                                                 | `startup-budget`, `release-memory`, `workload-memory`, `typing-budget`, `faults`, `unreadable-file`; workflow `update-e2e`          |
| H9 Colecciones completas                           | Colección y carpeta guardan docs, variables, auth y cabeceras; globales pasan al origen; una carpeta entra y sale sola                                                                                                                                                                                                                                                                                                                                                                             | `folder-exchange`, `folder-variables`, `folder-settings`, `folder-auth-headers`                                                     |
| H10 Scripts                                        | Scripts en sandbox antes y después de cada envío, aprobados por máquina                                                                                                                                                                                                                                                                                                                                                                                                                            | `scripts`, `script-attacks`, `script-memory`, `installed-smoke`                                                                     |
| H11 Nombre, marco y scripts                        | El producto se llama Mandor; la ventana es un marco con tres tarjetas, superposiciones sólidas; scripts con `mandor.`, editor con tipos y contexto, bombilla que convierte Postman, Insomnia y Bruno                                                                                                                                                                                                                                                                                               | `chrome-shape`, `script-editor`                                                                                                     |
| H12 CLI y MCP                                      | `mandor` corre colecciones de Request en terminal y CI, con reportes JSON y JUnit; un MCP por stdio y una skill para el agente de quien usa Mandor; sale a npm como `@usemandor/cli`                                                                                                                                                                                                                                                                                                               | sin e2e: `apps/cli/tests/unit-node` (`run-command`, `mcp-server`)                                                                   |
| H13 GraphQL en las dos apps                        | Request crea, edita, guarda y envía requests GraphQL como tipo propio; Realtime abre conexiones GraphQL sobre WebSocket, con operaciones y suscripciones; el esquema, su documentación y el editor se escriben una vez                                                                                                                                                                                                                                                                             | `graphql-request` (Request), `graphql-connection` (Realtime)                                                                        |
| H14 Docs en el export y variables de script        | Al exportar una colección se eligen los servidores y los docs que van dentro, en la app y con `mandor export --doc`; lo que fija un script sale en ese envío, se queda en esta máquina y se puede quitar; escribir en la URL o en el texto masivo de Params no pierde lo que ahí no se ve                                                                                                                                                                                                          | `export-beside`, `script-variables` (las dos), `params-keep-rows` (Request)                                                         |
| H15 Confianza profesional                          | Una reconexión no repite escrituras y la conexión revive sola; cada fallo dice qué pasó; cada formato de intercambio vuelve igual o declara lo que pierde; la CLI dice qué comprobó; el archivo de workspace es un contrato publicado, con JSON Schema, corpus de conformidad, `mandor validate` y `mandor schema`; copiar diagnóstico                                                                                                                                                             | `reconnect-path`, `graphql-write-once` (Realtime), `graphql-variables`, `copy-diagnostics` (Request), `mandor-round-trip` (las dos) |
| H16 Edición, conexiones fiables, contratos y CI/CD | Cada editor con su barra de controles; Request envía QUERY y la URL sale como se escribe, codificada una sola vez; la conexión de Realtime obedece al último abrir o cerrar y dice por qué cayó; Socket.IO manda y recibe eventos enteros, con el ACK tardío enlazado; una respuesta GraphQL da el mismo veredicto pese lo que pese; importar no pierde nada; `mandor export`, con `--check` para el pipeline; el repo vive en `usemandor/mandor`, con cola de fusión, y la web en `usemandor.com` | `dialed-address`, `socketio-path` (Realtime), `request-send` (Request)                                                              |

Entre hitos, sin número: ejemplos de respuesta en Request (`request-examples`), ids opacos en
disco, intercambio de workspace con Insomnia y Bruno (`workspace-exchange`), tabla clave-valor
ventaneada (`long-environment`).

## Diferencias entre apps

**Sin fila aquí, es compartido** y se registra en las dos apps en el mismo PR. Lo que queda en una
sola app cita su fila en el PR. Fila nueva = decisión nueva, con motivo.

| Eje                       | Realtime (async)                                                                                                                                                                                | Request (sync)                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Unidad de trabajo         | conexión: sesión larga con estado                                                                                                                                                               | request: transacción sin estado                                                                                                     |
| Pestaña                   | la conexión **es** la pestaña; no se cierra viva                                                                                                                                                | el request se abre y se cierra libre                                                                                                |
| Dueño del estado          | `main`: el socket vive fuera del renderer                                                                                                                                                       | efímero; solo el historial persiste                                                                                                 |
| Iniciativa                | ambos lados hablan cuando quieren                                                                                                                                                               | solo el cliente inicia                                                                                                              |
| Correlación               | no existe por defecto; hay que fabricarla                                                                                                                                                       | intrínseca: la respuesta es de su request                                                                                           |
| Item de colección         | mensaje sin destino, frame entero, de WebSocket o de Socket.IO; se monta en la conexión que lo sirve                                                                                            | request con destino propio                                                                                                          |
| Botón de enviar           | primero en la barra del editor: el mensaje no tiene destino propio                                                                                                                              | en la barra de la URL, junto al destino                                                                                             |
| Params y URL              | son dos dueños: la URL dice lo suyo y los params encendidos se le suman al conectar                                                                                                             | la barra muestra la URL con las filas encendidas, y escribir en ella edita esas filas; las apagadas y las vacías siguen en su sitio |
| `{{var}}` resuelve contra | el entorno propio de la conexión; sin él, el de la ventana                                                                                                                                      | el entorno de la ventana                                                                                                            |
| Cancelar                  | desconectar, y se decide si reconecta                                                                                                                                                           | abortar; no hay nada que reconectar                                                                                                 |
| Fin de la operación       | no hay: ventana de espera y timeout                                                                                                                                                             | la respuesta, o el timeout                                                                                                          |
| Volumen                   | miles de mensajes por sesión; búfer acotado                                                                                                                                                     | decenas de entradas, cada una completa                                                                                              |
| Reintento                 | reconexión con backoff, política de sesión. Al volver, solo se reanuda una suscripción; una query o una mutación en curso se da por perdida y se dice                                           | reintento de petición                                                                                                               |
| Documento estándar        | AsyncAPI                                                                                                                                                                                        | OpenAPI                                                                                                                             |
| GraphQL                   | conexión GraphQL sobre WebSocket (`graphql-transport-ws`; `graphql-ws` con `auto`); la operación es un item sin destino que sale por la conexión activa, y su actividad se agrupa por operación | request de tipo propio sobre HTTP, con su pestaña, destino y respuesta                                                              |
| GraphQL mal escrito       | no sale: una query que no parsea o variables que no son objeto hacen que el servidor cierre la conexión entera                                                                                  | sale como está escrito; el servidor contesta el error                                                                               |
| Panel al lado del item    | actividad: lista, filtros y detalle del marco                                                                                                                                                   | respuesta: body, cabeceras, cookies, tiempos; el historial es superficie aparte                                                     |
| Vista previa de pestaña   | nunca: abre mantenida                                                                                                                                                                           | un clic abre en vista previa                                                                                                        |
| Pestaña suelta            | no hay                                                                                                                                                                                          | request suelto con «Guardar en…» y pegado de curl                                                                                   |
| Ejemplos de respuesta     | no hay: un flujo no tiene una respuesta                                                                                                                                                         | hijos del request en el lateral, con pestaña propia                                                                                 |
| Intercambio de colección  | AsyncAPI entra y sale                                                                                                                                                                           | OpenAPI, Postman, HAR y un curl pegado entran; OpenAPI y Postman salen                                                              |
| Intercambio de workspace  | Mandor, Insomnia, Bruno, con conexiones WebSocket; Postman no entra                                                                                                                             | Mandor, Postman, Insomnia, Bruno, con requests HTTP                                                                                 |
| Ajustes de carpeta        | docs y variables; auth y cabeceras viven en la conexión                                                                                                                                         | docs, variables, auth y cabeceras, heredadas por los requests                                                                       |
| Scripts                   | a nivel conexión, tres eventos; salen como línea de la actividad                                                                                                                                | colección, carpeta y request, dos eventos; salen en Tests y Consola                                                                 |
| Snippets de código        | no hay                                                                                                                                                                                          | `@mandor/codegen`                                                                                                                   |
| Retención en ajustes      | entradas de actividad por conexión, aplicadas al momento                                                                                                                                        | envíos y días del historial; main poda en el próximo envío                                                                          |
| CLI (`mandor`)            | `ls` lista sus workspaces; `run` no: un socket espera escenarios                                                                                                                                | `ls` y `run`                                                                                                                        |

La URL se escribe y se guarda como se teclea; se codifica al enviar y una sola vez (un `%XX` pasa
tal cual). «Codificar la URL al enviar» viene encendido, es un valor de la app y cada request o
conexión puede cambiarlo. Apagado, las filas de la query y los params de path salen como están
escritos y solo se codifica lo que no cabe en una petición HTTP. La credencial en la query va
codificada siempre.

Tres trampas que no se unifican: el ack de Socket.IO es un par enlazado en la actividad, no un
request; la suscripción GraphQL es transporte de Realtime; gRPC, cuando entre, entra en Realtime
aunque sea unary.

En Realtime toda conexión abre vacía y vuelve a quedar vacía al cerrar lo montado. El transporte
decide qué monta: cada tipo de item lo sirve uno solo. `message` sale por WebSocket, `socketio` por
Socket.IO y `operation` por GraphQL, que además deja escribir una suelta; cada uno lleva en
Colecciones la marca de su conexión. Un mensaje de Socket.IO sale como el evento que guarda o, si
no guarda ninguno, con el nombre del item: el archivo solo escribe `event` cuando difiere del
nombre, y lo recibido se reconoce con la misma regla. Cada conexión conserva lo montado en cada
transporte al cambiar de uno a otro. Abrir un ítem desde Colecciones lo monta en la conexión de la
pestaña de delante si la sirve; si no, en su pestaña propia cuando ya está abierta, en otra
conexión abierta que la sirva o, sin ninguna, en una pestaña propia. Esa pestaña es su ficha: el
nombre, la descripción, el schema o las variables y el texto, que se leen y se editan en el mismo
sitio y se guardan solos. La de un mensaje cambia además su tipo: la dirección escrita pasa de
canal a evento o al revés, el archivo pierde las claves del tipo anterior y la conexión que lo tenía
montado sin cambios propios se vacía. Desde la ficha no se envía: «Abrir aquí» lo monta en una de
las conexiones que sirven, las que tienen pestaña primero, o en una nueva, y la ficha se cierra.
Montar otro ítem encima o cerrar lo montado con cambios hace la misma pregunta que cerrar la
pestaña, con el nombre del ítem; una operación suelta solo se puede descartar o conservar. Sin
cambios propios, lo montado sigue al archivo del ítem; con cambios, gana el borrador. Borrado el
ítem, lo montado se queda.

El editor de GraphQL se escribe una vez para las dos apps: revisa las variables contra la operación
que corre, que es la que eligió el cursor o la primera con nombre, y nombra la operación junto a
enviar cuando el documento trae varias. Un problema en las variables se marca en el editor y nunca
frena el envío; plegadas, la banda dice cuántas variables hay escritas.

En Realtime cada operación viva muestra la hora en que empezó, y su botón de detener la nombra. Un
evento que llega después de detener conserva el nombre de su operación y se marca así: la
conexión recuerda las últimas operaciones terminadas, solo su id y su nombre. La actividad dice,
en una línea al principio, cuántos eventos anteriores dejó de guardar al pasar sus topes, que no
cambian. Pedir el schema con la conexión cerrada, cayendo o esperando reconectar dice que hay que
conectar: conectar corre scripts y abre un socket, y eso lo decide el usuario.

En Realtime, con el socket abierto y la dirección editada después (URL, params encendidos, entorno,
transporte, namespace o ruta del motor), la barra dice «dirección anterior» y ofrece reconectar a
la nueva. Si solo cambió lo que acompaña a la dirección (headers, `auth` de la conexión o de
Socket.IO, opciones de GraphQL, transporte del motor y versión de Socket.IO, subprotocolos), dice
«configuración anterior» y su tooltip nombra qué cambió, sin valores. La ventana compara
plantillas, no valores: lo que se marcó contra lo que dice el documento hoy, sin resolver
variables, así que un secreto no se pinta. Editar no reconecta y el envío no se bloquea: sale por
el socket que está abierto. Con el socket conectando o reconectando el botón de reconectar se
ofrece igual: la píldora dice el estado real del socket y el botón, el cambio.

En Realtime, un payload escrito como JSON sale por Socket.IO como el valor que escribe (objeto,
lista, número o `null`), igual que lo manda cualquier cliente de Socket.IO; uno de tipo texto sale
como texto, y uno de JSON que no se lee como JSON sale como el texto que es. La actividad guarda lo
escrito.

Cada línea de la actividad de Realtime son cuatro columnas: marca, detalle en una línea, peso y
hora; el nombre del evento, la duración y «tardía» los dicen el tooltip y la banda del detalle. El
color de la marca dice solo qué es la línea: violeta lo recibido, azul lo enviado y su respuesta,
verde la conexión abierta, rojo lo que falló y gris lo demás, desconectar incluido.

Lo que llega por Socket.IO llega entero: un evento sin argumentos aparece como «sin datos», uno con
varios muestra la lista como JSON (los bytes de cada uno, por su tamaño) y dice cuántos eran, y el
callback con el que un servidor pide respuesta no cuenta como dato. Un ACK que el servidor llama
sin datos confirma la espera. Si lo llama después de que venciera, la respuesta se enlaza con su
envío por los últimos 64 plazos vencidos que la conexión recuerda, lleva el tiempo real y se marca
«tardía»; la fila de «sin respuesta» no se toca, porque la actividad es un registro y no un
estado. Socket.IO no tiene latido propio que ajustar: el protocolo lo negocia con el servidor, y
el diálogo de ajustes no ofrece keepalive para esa conexión (lo que ya había guardado se conserva).
El límite de tamaño de mensaje es por evento y corta también por polling.

Cada fallo tiene un código, y el código elige la frase traducida; el detalle (la línea y la
columna de un error de sintaxis) viaja como mensaje. Un GraphQL que no sale dice si fue por las
variables, por la sintaxis o por una suscripción por HTTP. Una dirección que el tipo de conexión
no admite dice qué esquemas valen, y una que no se lee como URL pide arreglarla. Un envío que
escribió y se cortó (cierre o timeout total) dice que el servidor pudo aplicar el cambio solo si
pudo: un método fuera de GET, HEAD, OPTIONS y QUERY, o una mutación GraphQL; uno que no llegó a salir no
lo dice. Nada se bloquea: el error aparece al intentar.

## Disco

Un repo por app (`Mandor/realtime/local/`, `Mandor/request/local/`). Un item, un archivo YAML;
docs en Markdown con `title` en front matter.

```txt
mandor.yaml
workspaces/<id>/
  workspace.yaml
  environments/<id>.yaml
  connections/<id>.yaml            solo Realtime
  collections/collections.yaml     orden
  collections/<id>/collection.yaml
  collections/<id>/<id>.yaml       item
  collections/<id>/<id>/folder.yaml
  docs/<id>.md
  graphql-schemas/<id>.yaml        esquema guardado: su nombre; el SDL, tal cual llegó, en <id>.graphql
.mandor/                           privado: historial, cookies, sesión, referencias de secretos
```

- **Ids opacos**: `newId()` de `@mandor/schema`, 12 caracteres, acuñado solo por main y por una
  importación. Renombrar reescribe `name` o `title`; el archivo no se mueve. La interfaz nunca
  pinta ruta, segmento ni id.
- Escritura atómica (temporal + rename), por turnos por archivo, con vigía que recarga lo escrito
  por fuera. Lectura con `yaml` de eemeli: conserva comentarios.
- `.mandor/` se ignora desde el `git init`, nunca entra a un commit y, si llega de un remoto, se
  aparta y se restauran los locales. La regla vive también en `.git/info/exclude`, donde ningún
  cambio traído la quita.
- La sesión guarda la rejilla y las pestañas de cada workspace: cambiar de workspace aparta las del
  que se deja y devuelve las del que entra. Los sockets siguen como estaban, salvo que una conexión
  automática sin marcar se marca al verse su pestaña, y que dos conexiones con el mismo id no quedan
  vivas a la vez: entrar en un workspace cierra la del otro. Las páginas de la app y los ajustes se
  quedan en la ventana; una pestaña cerrada de un workspace se reabre solo en él.

## Intercambio

La ida y vuelta por el formato propio es exacta. Cada formato ajeno declara lo que no guarda; un
test falla si pierde algo sin declararlo.

- **Importar** (las dos apps). Lo que se arrastra o se elige, archivos o una carpeta, entra en una
  lista: una fila por documento, leída sola en un worker, marcada. Una carpeta con archivo raíz de
  un formato (`bruno.json`, `opencollection.yml`) es un documento; fuera de ella, cada archivo que
  algún formato lee es uno, y el que no es de nadie no aparece. Lo que no se puede leer dice por
  qué bajo su nombre y no se marca. Lo que ya está en el workspace lo dice su fila, que elige
  actualizar, reemplazar o copiar. «Importar» cierra el diálogo y la cola, que es de main, sigue
  sola: la tarjeta la cuenta, se puede detener u ocultar en la barra de estado, y lo que falló
  queda bajo «Sin importar» con Reintentar. Pulsado con documentos por leer, espera a que se lean;
  si alguno no se pudo leer, la hoja se queda y lo dice, y lo mismo si lo elegido pasa del tope.
  No hay informe ni recuento al final; las vistas releen con `repo:changed`, y solo las colecciones
  que cambiaron. Cerrar el diálogo olvida lo que no se pidió importar; lo que esperaba al detener
  vuelve a la lista, marcado. Por la puerta de workspace, los documentos sin workspace propio de
  una tanda entran juntos en uno nuevo, con el nombre de la carpeta o del primer documento.
- **Lo que entra con una colección.** Todo lo que trae el documento: sus colecciones y, en el
  workspace, sus entornos, sus conexiones y sus variables globales. Un entorno o una conexión que
  ya está, con el mismo nombre y todo lo que dice el documento, no entra otra vez; si el nombre lo
  tiene otro con otro contenido, el que llega se llama `Nombre (Documento)`. Actualizar no pisa lo
  que una persona cambió de lo que dice el documento, y deja lo que añadió: la huella de una
  conexión cubre todo lo que el documento dice de ella. Un entorno nunca se quita, ni al reemplazar
  ni con `--prune`: guarda valores que no están en ningún documento. Un OpenAPI no trae entornos por
  esta puerta, porque su `baseUrl` chocaría con el que esté puesto: sus requests llevan la dirección
  del primer servidor, y la fila dice cuántos había. La conexión de un AsyncAPI entra lista para
  abrirse: la dirección con los valores que trae el documento (`serverVariablesFilled` los nombra)
  y la primera de sus formas de autenticarse que Mandor tiene, por rellenar. Un AsyncAPI es el mismo
  de una versión a otra por su `id` o, si no lo trae, por su título, como un OpenAPI.
- **La cola** prepara tres documentos a la vez, cada uno aparte del árbol, y coloca uno entero o
  nada cuando ya entraron los de delante: las colecciones quedan en el orden de la lista, pese lo
  que pese cada documento. Uno de más de 64 MiB se lee y se escribe solo, sin otro a la vez, para
  que varios enormes no sumen su memoria. El historial los recoge cuando no queda ninguno por
  escribir, un commit por documento: git tarda más en guardar uno que en entrar el siguiente. Un
  cierre antes de eso no pierde nada; la próxima apertura los recoge.
- **Exportar** (las dos apps). El diálogo es la hoja de importar: selector de formato (solo si hay
  más de uno), filtro, un botón que pliega o despliega todo y el árbol de lo que sale, marcado de
  entrada en un workspace y, en una colección, sin docs ni conexiones. Lo que el formato no lleva
  queda vetado, con el motivo en un tooltip. Cambiar de formato conserva filtro, plegado y lo
  desmarcado, por ruta de nombres. Un documento solo se escribe con el diálogo esperando. Con dos o
  más, elegido el sitio, el diálogo se cierra y la tarjeta «Exportando» cuenta, con una fila por
  documento, se puede detener u ocultar en la barra de estado y al terminar avisa. Detener no deja
  ni la carpeta; lo que falla queda bajo «Sin exportar» con Reintentar, que escribe lo mismo en el
  mismo sitio sin preguntar. Repetir en la misma carpeta escribe otra al lado. Un export a la vez,
  sin informe ni rutas. Las tarjetas de importar y exportar se apilan en la misma esquina.
- Cada formato de `interop-formats` lleva su libro de pérdidas (`tests/conformance/losses/`): lo
  que no guarda, con la nota que el diálogo de exportación le dice al usuario. Una nota nueva es una
  clave de `interop-core` con su texto en inglés y en español.
- **Lo que acompaña a una colección.** Un formato declara en `beside` qué toma del workspace junto
  a una colección: OpenAPI, entornos y docs; AsyncAPI, conexiones y docs. El diálogo los ofrece en
  las ramas «Servidores» y «Docs», encima de la colección, y el archivo lleva solo lo marcado. Los
  entornos empiezan marcados, porque sin su dirección el documento no dice dónde está la API; docs
  y conexiones, no: son del workspace y nadie los pidió. La selección no se guarda: la receta que se
  repite es el comando de la CLI.
- **Docs en la descripción** (`docInDescription`). Cada doc es una sección de `info.description`,
  detrás de la descripción de la colección: su título como `#` y su texto debajo, con los títulos
  un nivel más abajo si alguno quedaría a la altura del suyo. Ningún texto toca al siguiente
  (`interop-core/src/markdown/`): las referencias se escriben donde se usan, las notas al pie
  llevan el número del doc y un bloque de código o un comentario sin cerrar se cierra. Un enlace o
  una imagen `mandor://` deja sus palabras y pierde la dirección. Se edita el texto por la posición
  de cada nodo: lo que nadie cambia sale como se escribió. Al importar vuelve como descripción de
  la colección, no como docs.
- **Servidores de OpenAPI.** Salen de la url de cada request, no de un nombre fijo: con lo que
  empieza (`{{baseUrl}}`, un host escrito) hay un server por cada entorno marcado que le da valor.
  Si varios comienzos conviven, `{{baseUrl}}` va en la raíz y los demás en su operación. Lo escrito
  viaja en `x-mandor-url` y vuelve igual.
- **Variables: se dejan o se interpretan.** `keep`, de fábrica, escribe cada variable como la norma
  la nombra (`{var}`) con su valor por `default`; `resolve` escribe el valor del entorno elegido. En
  los dos, una secreta, apagada o sin definir queda por su nombre y el resumen la dice, igual que una
  dinámica (`{{$uuid}}`), que solo tiene valor al enviar. `resolve` alcanza también guías y
  descripciones. Se elige en el diálogo, con `mandor export --variables` y en `export_document`.
- **Operaciones de OpenAPI.** La descripción de una colección o carpeta va en su `tag`; cada response
  lleva, por orden, el texto escrito, la descripción de su único ejemplo, los nombres que alguien puso
  a sus ejemplos o la frase de su estado; `example` sale con su tipo. Un request admite `summary` y
  `operationId`; sin el primero vale su nombre, salvo que sea la ruta, y sin el segundo sale uno del
  método y la ruta, único en el documento, que al importar no se guarda. Un body que solo es JSON al
  resolver sus variables sale como texto y se dice. El archivo es JSON si se llama `.json`.
- **Contrato de OpenAPI.** Un modelo de título repetido, y cada `$defs`, sale una vez en
  `components/schemas`; dos distintos con un título llevan `Order` y `Order2`. Las respuestas llevan las
  cabeceras de sus ejemplos, salvo las de una sola transmisión (`Date`, `Connection`,
  `Content-Length`…), que la ventana avisa; un 204 no lleva `content`. El nombre que la app pone a un
  ejemplo no describe su respuesta. El nombre de un
  request vuelve tal como lo escribió la persona, repetido o no: viaja en `x-mandor-name` cuando el
  import no lo leería solo, y el número con que el documento distingue dos iguales no sale. Postman, Insomnia y Bruno no tienen sitio para `summary`
  ni `operationId`: el export lo avisa. El `Content-Type` del request decide el tipo del
  body, los formularios salen con schema y `required` sale si el body se envía, salvo
  `bodyRequired: false`. Las listas de la query dicen `explode`. Todo nombre de la ruta se declara. Las
  carpetas anidadas son tags `A / B`, que empiezan por la colección si hay varias, y el import las
  rehace. `auth: none` sale `security: []`. Varios schemas de un código se unen con `anyOf`. Un ejemplo
  que una variable sin resolver deja fuera de su schema no se escribe, y se avisa.
- **Conexiones en AsyncAPI.** Cada una sale como server, con el protocolo de su dirección ya resuelta
  y, sin entorno propio, uno por cada entorno que le dé valor. `x-mandor-connection` guarda la url
  escrita, su entorno, sus variables (de una secreta, solo el nombre) y sus ajustes; headers y query
  van además en el binding `ws`, y el namespace de Socket.IO en `pathname`. Cada operación lleva
  `x-mandor-name`. Importar un documento de Mandor devuelve conexiones, entornos y mensajes, los que
  llegan incluidos, y exportarlo otra vez da el mismo documento. No viajan credenciales, scripts,
  reconexión, plazos ni la verificación del certificado; lo dice el diálogo.
- **Mensajes.** Lo que un documento AsyncAPI no tiene cómo decir va en una extensión que solo lee
  Mandor: `x-mandor-transport` si el servidor del canal no deja claro el transporte, y
  `x-mandor-payload` con el texto del payload cuando como valor no sería el mismo: una variable sin
  comillas, un número que no cabe en 53 bits, `10.00`, JSON a medio escribir. Un payload JSON
  compacto vuelve con sangría. Dos conexiones, dos mensajes o dos schemas distintos con el mismo
  nombre salen numerados (`(2)`); el que dos mensajes comparten sale una vez. Un schema que no es
  JSON válido no sale, y la lista lo dice (`schemaUnreadable`), aquí y en OpenAPI.
- Reimportar un OpenAPI encuentra cada item por la clave que el documento le dio: su
  `operationId` si lo trae, si no `MÉTODO /ruta`. La clave viaja en el origen del item
  (`origin.key`); no entra a la huella, y un cambio de `summary`, o un item que una persona
  renombró o movió, sigue siendo ese item: se actualiza donde está, sin alta ni baja. Una clave
  solo coincide con la de su mismo documento (`sourceId`); un item sin clave, importado antes, se
  encuentra por ruta como siempre y gana la clave al reimportarse. Si dos items comparten clave
  (una copia hecha en la app) gana el de la ruta que el documento traía, si no el primero por
  ruta, y cada item responde a un solo recurso. Carpetas, entornos y conexiones no llevan clave.
- Un archivo roto, cortado o con un byte cambiado se lee o termina en el error de lectura de su
  formato, nunca en otra cosa. Un BOM o los finales de línea de Windows no son roturas: se lee lo
  mismo que sin ellos. El lector de curl contesta `invalid`, nunca lanza.
- El archivo de workspace (`.mandor.yaml`), formato 1, se lee con `workspaceDocumentSchema`: los
  tipos de item de cada app y el cuerpo de cada tipo. Las claves desconocidas se ignoran; un valor
  de otro tipo o un tipo de item desconocido rechaza el archivo entero, antes de escribir nada, y
  cada problema trae su ruta, su línea y su columna. Lo que el archivo dice, la importación lo
  hace: las etiquetas de un item son las de su `tags` y una clave `tags` dentro del `body` no
  entra; un doc se nombra como lo enseñará la app, por el `title` del front matter de su texto o
  por el nombre de su archivo, y el `title` del archivo se acepta y no se usa.
  Una petición GraphQL que un build anterior guardó como petición HTTP (body `graphql`, en la
  petición o en un ejemplo) es parte del contrato como forma vieja: se comprueba tal como está
  escrita, con su clave desconocida avisada como cualquier otra, y la importación la convierte como
  el disco.
- El contrato del archivo de workspace vive en `packages/interop-formats/contract/workspace/<revisión>/`
  y se publica tal cual (Prettier no lo toca): `workspace.schema.json` (JSON Schema Draft 7, sale de
  `workspaceDocumentSchema` con `npm run contract`), `examples/` (lo que cada app escribe, el
  archivo que un tercero copia) y `conformance/` (archivos válidos e inválidos y `cases.json`,
  que dice de cada uno si es válido y dónde empieza su primer problema). Un test corre el corpus
  por `parseMandorDocument` y por Ajv sobre el JSON Schema: si no dan el mismo veredicto, se
  arregla el esquema zod, no el caso.
- Cada app tiene su e2e `mandor-round-trip`: siembra la muestra completa, la exporta desde el
  diálogo, la importa en un workspace nuevo y compara las carpetas de los dos en disco, archivo a
  archivo, con los nombres que ve el usuario en vez de los ids que cada importación acuña. Lo que
  la app exporta se compara además con la muestra misma, sin sus valores secretos, entrada por
  entrada: un campo que el escritor del disco pierde falta en los dos lados de la primera
  comparación, y en esta no.

## Variables, secretos y auth

- Precedencia, del más fuerte al más débil: `script › carpeta (la más honda primero) › entorno
activo › colección › globales del origen › dinámicas`. No hay variables de workspace.
- Rige un solo entorno: el propio (solo una conexión de Realtime lo tiene), si no el de la ventana
  (se elige y se quita en la barra de título), si no el por defecto del workspace, si no ninguno; un
  id que ya no existe cuenta como no elegido. Cambiar el de la ventana no corta sockets: la barra dice
  «dirección anterior» y ofrece reconectar. Cambiar el de una conexión la reabre solo si cambia el
  que rige.
- Una variable sin definir queda como texto literal. Presupuesto por resolución (profundidad 10,
  100 000 expansiones, 16 MiB), compartido por los campos de una petición o conexión y por las
  variables que ve un script; lo que sobra queda literal.
- Secreto = variable de entorno marcada. Valor en `safeStorage`, referencia en `.mandor/`, cadena
  vacía en el YAML. Todo lo que cruza al log, a la grabación o a una exportación pasa por la
  redacción; una exportación, contra todo secreto que guarda la máquina, se haya usado hoy o no.
  Lo que cruza a la ventana también, salvo el trabajo propio que recibe para editar (documentos,
  colecciones, mensajes, conexiones, entornos, globales, auth, conflictos, schema guardado,
  cookies, ajustes de red, el curl que se pega y la sesión con sus borradores), que llega como
  está en disco: tapado, el siguiente guardado escribiría `[redacted]` encima. Un token escrito a
  mano en una cabecera es texto normal y sincroniza.
  Un valor que alguien escribe a mano en un secreto, fuera de la app, pasa a `safeStorage` y el
  archivo se commitea sin él; si `safeStorage` no lo toma, el archivo no se commitea.
- Auth: mismos esquemas en las dos apps; cambia dónde se aplican (conexión en Realtime; request,
  carpeta o colección en Request). OAuth con PKCE por loopback y client credentials, por la misma
  red que los envíos.

## Orígenes

Origen = repo git que el usuario no ve. Sincronizar trae, fusiona en tres vías por valor
(`@mandor/merge`) y envía. Lo que no fusiona solo abre una pestaña de conflicto con una pregunta
por diferencia. Nunca `push --force`. URL de origen: `https:`, `ssh:`, `file:` o forma scp, sin
host ni usuario que empiece con guion.

- Los commits de Mandor no se firman ni corren hooks, sea cual sea la configuración de git de la
  persona.
- Al abrir un origen se repara lo que dejó un cierre a medias: se aborta un merge abierto (con sus
  registros de conflicto) y se borran los locks de git de más de un minuto. Al salir, y al
  reiniciar para actualizar, se esperan las escrituras, los commits y el turno de cada repo, 15 s
  como mucho.
- Un origen que pide iniciar sesión solo abre la ventana del sistema si la persona lo pidió: al
  añadirlo, al abrirlo por primera vez o con «Comprobar conexión». La sincronización y la
  comprobación al abrir la página no preguntan a nadie: fallan y lo dicen.
- Lo que alguien escribe por fuera de la app se ve sin recargar: colecciones, docs, entornos,
  conexiones, la auth del workspace y los orígenes que añade otro proceso. La primera escritura se lee
  al momento y una ráfaga se junta, para no releer sin descanso un workspace grande. Una edición sin
  guardar de la persona gana. Entra en el historial tras 1,5 s de calma, con un
  commit por archivo que lo nombra. Si esperan más de 20 a la vez (una carpeta copiada, una rama
  cambiada a mano) van juntos, hasta 500 por commit: git tarda lo mismo con uno que con cientos, y
  guardar, exportar y sincronizar esperan ese turno.
- La app, la CLI y el MCP escriben en el mismo repo: quien encuentra el índice de git tomado espera y
  reintenta, y la lista de orígenes se escribe por turnos entre procesos. Dos que añaden a la vez el
  mismo origen dejan uno.
- Una llamada de red sin un byte durante 60 s se abandona, también en el ayudante http de git y en
  ssh, salvo que la persona tenga su propio comando de ssh. Un https que no termina de negociarse
  espera el límite de curl.
- Un commit que git rechaza se reintenta solo a los 2, 10 y 30 s; después espera al siguiente
  flush. Tras un fallo de sincronización, los commits y el intervalo no acortan la espera del
  reintento; el foco de la ventana sí.

## Scripts

Diseño público en `SCRIPTS.md` y `SECURITY.md`. Lo esencial:

- QuickJS (WASM) en un `worker_threads`; el broker vive en main. Nunca `vm` ni `eval`.
- Aprobación por máquina: `sha256(origen, workspace, nivel, evento, texto)` en `userData`. Un
  script que llega de otro (sincronización, importación) no corre hasta aprobarlo aquí. «Confiar
  en este workspace» (banda del script, diálogo de los que quedaron fuera y Configuración →
  Scripts) deja correr todos los suyos, también los que lleguen después: una clave más del mismo
  archivo, `sha256(origen, workspace)`; se quita en Configuración o al olvidar las aprobaciones.
- Regla de destino: un script no manda a un host que el item no nombra.
- Lo que un script fija vive aparte, por origen, workspace y entorno: nunca se escribe en el
  entorno, no sincroniza y va por encima de todo lo escrito. Entre scripts gana la última escritura.
  Sale ya en ese envío. En las apps sigue al reabrir (`script-variables.json` en `userData`, un
  texto cifrado con `safeStorage` por lugar; sin llavero, solo memoria); en la CLI y el MCP dura la
  corrida. Se borra con su workspace, origen o entorno, y lo que un envío ya en vuelo traiga después no entra.
  Un nombre que se edita a mano en el entorno suelta el suyo; en globales, colección o carpeta, no.
- Un nombre marcado secreto lo sigue siendo cuando lo fija un script, y un `{{secreto}}` dentro de lo
  que un script fijó queda literal. La fila del entorno, la de globales (por el entorno en uso)
  y el globo dicen que un script puso otro valor, con el botón que vuelve al escrito.
- Topes en `SCRIPT_LIMITS`: 5 s por script, 30 s y 32 scripts por cadena, 64 MiB, 8 workers,
  10 `sendRequest` por corrida. Dos son ajustes de Configuración → Scripts en las dos apps, con
  el de fábrica por defecto: el tiempo de un script (5, 10, 30 o 60 s, sin contar esperas de red)
  y el body que lee, escribe o manda y el que un `sendRequest` trae (2, 5, 10 o 25 MB). De ellos
  salen, en `runLimitsOf`: la cadena, seis veces el tiempo; la memoria, 24 veces el body y nunca
  menos de 64 MiB; lo que un script entrega, el doble del body y 1 MiB más; la cola de
  `onMessage`, el doble del body y nunca menos de 8 MiB. Los guarda main, que solo los toma de la
  ventana (`scripts:configure`); la memoria se fija al arrancar un worker, así que al cambiar se
  cierran los parados. La CLI y el MCP corren con los de fábrica.
- API `mandor.`: `variables`, `request`, `response`, `test`, `expect`, `sendRequest`; en Realtime,
  `socket` y `message`. Lo que un momento no muestra no existe en sus tipos.
- `mandor.response.to`: las aserciones de respuesta del chai de Postman, con sus mismos mensajes
  (`status`, `header`, `body`, `jsonBody`, `jsonSchema`, `be.success`, `be.notFound`, `be.json`…).
  `responseTime` y `responseSize` (bytes de cada línea de header más los del body) afirman el
  número si se llaman, y leídas siguen sobre él: `responseTime.below(500)`. `jsonSchema` lo
  comprueba el worker con `@mandor/validate`, que solo se carga si el script nombra `jsonSchema`.
  La bombilla escribe `pm.response.to…` en `mandor.` si cada palabra existe; otra queda marcada.
- Editor: los tipos de su momento con la ayuda en el idioma de la ventana, más su contexto
  (variables, headers y una muestra de la respuesta) en la completación y el texto gris.
- Importar de Postman, Insomnia o Bruno deja cada script en su momento, tal como vino, sin
  aprobar; los tests de Bruno se suman al script de después de la respuesta. Exportar los escribe
  tal cual.
- Lo de otra app se subraya con su nombre; la bombilla lo escribe en `mandor.` (la línea o el
  script entero) con las tablas de `script/src/dialects/`. Nunca al importar, guardar ni exportar.
- La cadena de scripts, la red, la auth y el envío viven en `@mandor/runner`, puro: las apps y la
  CLI le pasan lo suyo (aprobaciones, llavero, navegador, jars). En la CLI corren sin aprobación:
  escribir `mandor run` es el consentimiento, como `bru run`; `--no-scripts` los salta.
- Fuera de v1: runner de colección en la ventana, `setNextRequest`, datasets, visualizador,
  módulos, `unset`, scripts de workspace, scripts por mensaje en Realtime.

## CLI

`mandor`: un proceso Node (≥22.19) sin Electron. Vite en modo SSR lo arma en `dist/mandor.mjs`
con el worker de scripts al lado; todo `@mandor/*` y las librerías van dentro. Textos en inglés.
Se instala de npm, `@usemandor/cli`, y lleva al lado `LICENSE` y `THIRD-PARTY-NOTICES.txt` con lo que
empaqueta (`write-notices.mjs node`); se publica como en §Publicación.

- **Dónde lee.** Corre desde cualquier carpeta y lee los orígenes que las dos apps muestran en la
  máquina: `origins.json` de cada una, en la carpeta de datos del sistema calculada como la arma
  Electron. `--origin <nombre>` deja uno. En una máquina sin la app, como un CI,
  `--repo <carpeta>`, repetible.
- **`ls [dirección]`**: árbol con guías de workspaces, colecciones, carpetas y requests, con
  método, tags e id, de las dos apps.
- **`init [carpeta] --app request|realtime [--name]`**: un repo vacío como el que crea la app
  (`mandor.yaml`, `.mandor/` ignorado). No pisa uno que ya existe ni commitea.
- **`run <dirección>`** (o `--id`): los requests bajo la dirección, en el orden del lateral. La
  dirección son los nombres de la app unidos por `/`, y un nombre guarda su propio `/`
  (`Payments/Orders/GET /orders/{id}`); ambigua, sale 2 con los candidatos. También sale 2 si no
  llega a ningún request, o si es de Realtime: sus mensajes van por una conexión de la app. Lo
  que un script fija pasa al siguiente request y a ninguna otra corrida; cookies en memoria.
  `--env` (si no existe, sale 2 con los que hay y por qué no se leyó cada archivo roto),
  `--var`, `--tags`, `--exclude-tags`, `--bail`, `--strict`, `--no-scripts`, `--insecure`,
  `--cacert`.
  `--out` se comprueba antes del primer envío. Un cuerpo grande va a una carpeta temporal de la
  corrida y se suelta al acabar su request; la carpeta se va al acabar la corrida o al salir el
  proceso a mitad, y un disco que falla a mitad de un cuerpo no tumba el proceso.
- **Reporte para personas**, por defecto: encabezado, spinner en el request que corre, línea con
  método, nombres, estado con su texto y tiempo; tests, error y consola de scripts debajo; al
  cerrar, los fallos repetidos y los totales, y cuántos requests no comprobó ningún test
  (`not verified`; el paso que pasó sin comprobación lleva `○` y no `✓`). Nunca pregunta. Sin TTY, con `CI` o con
  `TERM=dumb`, no redibuja; sin TTY o con `NO_COLOR`, sin color. La línea viva mide columnas
  (CJK y emoji valen dos) y nunca se parte; cada aviso sale una vez por corrida. A la terminal
  solo llegan colores y saltos, ninguna secuencia que traiga el texto de una corrida.
- **Para programas y CI**: `--json`, un documento en stdout (el resultado zod de `runner`, con
  `reportVersion: 1` arriba) y nada más. `--out <carpeta>` escribe `mandor-results.json` y
  `mandor-junit.xml`; `--reporter` deja uno. Los tres informes leen el veredicto del runner y
  cuentan lo mismo: pasados, fallados y `unverified`. JUnit cuenta el fallo de `--strict` en su
  suite y en el total, avisa `not verified` en el `system-out` del request, y cada suite lleva como
  `properties` el `verified` y el `scriptsSkipped` de su request (JUnit solo admite propiedades
  dentro de una suite); nunca `<skipped>`, porque el request corrió.
  `reportVersion` sube solo si se quita un campo o cambia su sentido; añadir uno no lo sube.
- **Qué es pasar**: un request pasa si respondió y ningún test falló. Uno sin tests pasa aunque
  responda 500: nadie lo comprobó, y el informe lo cuenta como no comprobado (`verified` falso en
  su paso, `totals.unverified`). `--strict` falla el request que ningún test comprobó si
  responde 400 o más (`failure: status`) o con errores de GraphQL dentro de su 200
  (`failure: graphql-errors`); con tests mandan los tests. Cada respuesta se juzga además contra
  el ejemplo de su estado (body por su schema y `Content-Type`); la terminal, `--json` y JUnit lo
  cuentan, y solo `--strict` falla el request por una diferencia (`failure: contract`). Un 200 de GraphQL cuyo cuerpo se
  guardó en disco (más de 1 MiB) se lee igual para buscar `errors`, hasta 16 MiB; por encima no se
  lee y la respuesta lleva `graphqlUninspected`: «sin revisar» no es «sin errores», así que
  `--strict` falla ese paso si ningún test lo comprobó (`failure: graphql-unread`). `--strict` con `--no-scripts` sale 2
  antes de enviar nada: sin scripts no corre ningún test y todo request sin comprobar fallaría. Un
  paso de GraphQL lleva el `operationName` que se envió.
- **Código de salida**: 0 nada falló (un request sin tests pasa, y la corrida dice cuántos); 1 un
  request o un test falló, o un archivo no se leyó, y con `--strict` también un request sin tests
  con estado de 400 o más, con errores de GraphQL o con una respuesta de GraphQL demasiado grande
  para revisar, o una respuesta que difiere de su ejemplo; 2
  comando mal escrito, o dirección que no coincide o no llega a ningún request; 130 Ctrl+C,
  SIGTERM o SIGHUP (la terminal se cerró): la corrida dice lo que corrió, y otro comando cortado antes de escribir no escribió
  nada. Un segundo Ctrl+C sale en el acto. Si quien lee la salida cierra la tubería, el código
  no cambia.
- **Secretos**: un valor llega solo de `--var nombre=valor` o de `MANDOR_VAR_<NOMBRE>`; nunca del
  disco, `safeStorage` es del escritorio. Ningún reporte lo imprime: cada texto se redacta antes
  de cortarse o escaparse, y otra vez en la última mano, la salida estándar y el archivo de
  reporte. `--var` y `MANDOR_VAR_*` son de la persona (nivel `handed` de `vars`): sobre todo lo
  que dan los archivos y bajo lo que fija un script. Un secreto suyo no lo lee ningún script ni
  viaja a un destino que un script movió; el destino que mueve `--var` conserva su auth. Bajo un
  nombre marcado como secreto en el entorno o en los globales, lo que entrega `--var` es secreto.
- **Red**: proxy de `HTTP(S)_PROXY` y `NO_PROXY`; autoridades del runtime más
  `NODE_EXTRA_CA_CERTS`. `--cacert` suma las suyas a las incluidas y, como en la app, deja fuera
  `NODE_EXTRA_CA_CERTS` en esa corrida. `--cacert` e `--insecure` valen para todo envío: los
  requests, sus tokens de OAuth y lo que envían sus scripts. No lee los ajustes de red de la app.
- **OAuth**: client credentials y refresh, con caché en memoria; quien espera un token que otro
  ya pidió no hereda su cancelación, y cada origen pide el suyo. El código con PKCE necesita
  navegador: el request falla con `auth-interactive`.
- **`import <archivo> --workspace <nombre o id>`**: el mismo import de la app (`buildImportPlan`
  y `applyImportPlan` de `store-fs`), por la puerta «colección»: el workspace dice la app y la
  app, qué formatos valen. Un formato que solo crea workspaces sale 2 con la app que lo importa.
  Entran las altas y las actualizaciones; lo editado a mano desde el último import, lo que choca
  con algo ajeno y lo que el documento ya no trae quedan fuera, y el reporte dice por qué.
  `--prune` quita lo último, salvo lo que una persona editó desde que se importó, que el reporte
  dice como `edited`, y los entornos; `--dry-run` cuenta sin escribir; `--json`, un documento. Un
  secreto importado queda con nombre y sin valor. Sale 1 si una entrada no se escribió.
- **`export <dirección> --format <formato>`**: lo que la app exporta, sacado de un workspace de
  la máquina (`workspaceDataOf` de `store-fs` y los códecs de `interop-formats`), con la misma
  dirección que `run` (`--id`, `--tags`, `--exclude-tags`) y cada documento redactado antes de
  escribirse: un secreto nunca sale. El formato lo escribe la app del workspace (Request:
  openapi, postman, insomnia, bruno, mandor; Realtime: asyncapi, insomnia, bruno, mandor); otro
  sale 2 con los que sí escribe. Sin `--out` el documento va a stdout y lo que se cuenta, a
  stderr; `--out` es un archivo, o una carpeta (si existe o el formato escribe varios archivos).
  Se ajusta con `--title`, `--doc-version` (solo openapi y asyncapi), `--env`, `--doc` y
  `--connection` (repetibles, por nombre o id; un doc, por título o archivo; salen en el orden
  pedido) y `--without` (`scripts`, `examples`, `docs`, `environments`, `variables`). Una colección
  lleva solo los docs y conexiones que se nombran; un workspace los lleva todos, o solo los
  nombrados. Lo que no cabe en el documento se nombra por stderr, y en la respuesta de la tool. Un nombre que nadie tiene, o algo sin sitio en el formato, sale 2. La página para leer
  la hace un visor de fuera (`npx @redocly/cli build-docs`), no Mandor. **Salida estable**:
  el mismo workspace da los mismos bytes cada vez, sin fecha ni id sorteado; `--check` se apoya
  en eso: no escribe, compara bytes con lo que hay en `--out` y sale 1 nombrando cada archivo que
  falta o difiere. Sale 2 si falta `--out` con `--check`, el formato no es el de la app o no hay
  nada que exportar.
- **`validate <archivo>`**: dice si un archivo de workspace (`.mandor.yaml`) cumple el formato,
  leído como lo leen las apps (`parseMandorDocument`): lo que pasa aquí se importa. Lee ese
  archivo y nada más, con el tope de tamaño del import: ni red, ni orígenes, ni secretos, y no
  escribe. Cada problema sale como `archivo:línea:columna  severidad  ruta  mensaje`. Una clave
  que el formato no lista es un aviso (las apps la dejan fuera); `--strict` la vuelve error.
  `--json` imprime
  `{ reportVersion: 1, valid, formatVersion, app, problems }`, con `severity`, `path`, `message`,
  `line` y `column` en cada problema. Sale 0 sin errores, 1 con alguno, 2 si el archivo falta, es
  una carpeta o el comando está mal escrito, 130 si lo cortan.
- **`schema [--out <archivo>]`**: imprime el JSON Schema del archivo de workspace que esta CLI
  escribe, o lo guarda en `--out` (hace la carpeta). Es, byte a byte, el archivo versionado del
  contrato. Un JSON Schema dice la forma y lo que un patrón o un `const` pueden decir (un secreto
  solo en un entorno, la ruta de un body), y no lo demás (el nombre de un doc, la url de una
  conexión según su transporte, el orden de las esperas de un reintento): eso lo comprueba
  `mandor validate`, y el esquema lo avisa en su descripción.
- **Tres numeraciones**, que no se derivan una de otra: `formatVersion`, el entero que el archivo
  declara (hoy 1; las apps 0.1.0, anteriores al contrato, escriben un 2 en el mismo archivo, y
  ese 2 se rechaza como formato más nuevo); la revisión del contrato, un semver (`1.0.0`)
  que nombra el schema y el corpus de ese formato y se mueve con él; y la versión de la app, la
  de su release.
- **Commit**: lo que la CLI escribe en un origen de la máquina queda en un commit, con el
  armador de mensajes de la app y solo la carpeta del workspace: con la app cerrada nadie más
  lo commitea, y la sincronización espera un árbol limpio. Si git lo rechaza, queda escrito y
  el reporte lo avisa; la app lo toma al abrir. Un bloqueo que un git muerto dejó (vacío, de más de un
  minuto; con contenido, de más de diez) lo quita la primera escritura que lo encuentra, aquí y en la app. En una carpeta de `--repo`, git es del job.
  Nunca empuja: empuja la app.
- **`tool [nombre] [json | - | --input archivo]`**: cualquier tool del servidor MCP desde la terminal
  o un script, con sus mismas flags, alcance, rechazos y secretos ocultos. Sin nombre las lista;
  `--help` dice qué pide cada una. JSON por stdout, lo demás por stderr. Sale con 0, con 1 si
  `passed` es falso, con 2 si el comando o el JSON están mal o falta una flag, con 3 si la tool
  rechaza y con 130 si se cancela; Ctrl+C corta el envío, el socket o el clonado. `--batch` lee una
  llamada por línea y responde una por línea: la que falla no tapa a las demás. Una escritura que llega
  al disco y no al historial sale con 0 y lo avisa por stderr.
- **`--app request|realtime`** en `mcp` y `tool` deja las tools de esa app y las comunes.
- **Permiso**: `mcp` y `tool` aceptan `--permission write|send|test|test-secrets`, de fábrica
  `write`: leer y escribir; además enviar; además correr scripts y tests; además leer `MANDOR_VAR_*`.
  Las flags `--allow-*` dicen lo mismo de una en una; mezclarlas con él es un error.
- **`mcp`**: servidor MCP por stdio (`@modelcontextprotocol/server`, solo en `apps/cli`) para
  un agente: `claude mcp add mandor -- npx -y @usemandor/cli mcp`. Sirve los orígenes de las dos
  apps, `--origin` o `--repo`, releídos en cada llamada. Sin ningún origen en la máquina arranca
  igual y cada tool pide abrir Mandor una vez; un `--origin` o `--repo` mal escrito falla al
  arrancar. Stdout es del protocolo; lo que se avisa a una persona va a stderr. Los mensajes de
  las tools hablan al agente: nunca le piden una flag ni un comando.
    - Orígenes: `list_origins` y `add_origin`, con url https, ssh, scp o `file:`, o una carpeta
      absoluta. Clona donde lo haría la app y sin abrir ventanas. Un repo vacío se inicia; un contenido
      ajeno, una copia de trabajo o una url con una credencial se rechazan sin dejar nada.
    - Leer: workspaces, árbol de colecciones, item, entornos, conexiones y docs. De una variable
      secreta, nombre y marca: el valor nunca sale, ni el que un archivo traiga a mano.
    - Registrar: todo lo que una persona edita en las dos apps. Workspaces, entornos, globales, ajustes
      y auth de colecciones y carpetas, requests con sus ejemplos y schemas, schemas de GraphQL, docs,
      conexiones, mensajes, mover y reordenar; importar y exportar un documento. Lo enviado se valida
      con el esquema con que la app lee sus archivos, y el error nombra el campo; uno que no existe se
      rechaza con el parecido, y si Mandor se actualizó con la sesión abierta, pide reiniciarla. Un JSON
      en una línea se guarda con un campo por línea, sin tocar números, claves ni variables;
      `keepFormat` lo deja como llegó. `fields` lee solo una parte de un item o carpeta, y `move_node`
      mueve varios de un padre. Un test falla si un
      campo de un archivo no tiene tool ni excepción con su motivo.
    - Una variable secreta se crea y se edita solo por su nombre: el agente nunca escribe ni lee su
      valor, no marca como secreta una que ya lo tiene ni quita la marca. Un archivo con el valor de un
      secreto escrito a mano no se reescribe, y el commit de un import lleva solo lo que su plan cambia.
    - Borrar: items y conexiones en lote; una carpeta, solo vacía; un workspace, repitiendo su nombre.
    - Ejecutar, solo con `--allow-execute` (sin él las tools no se listan): `send_request`
      envía un request y responde estado, headers, body (cortado a 32 KB de UTF-8 sin partir
      un carácter, con tamaño; binario o grande, solo tamaño y tipo) y tests; `run_collection`
      corre colección, carpeta o request, con tags, bail y `strict`, y responde cada paso sin
      body, con `verified`, `failure` y `operationName`, y `totals.unverified`: suelta cada
      respuesta al contarla, y de un script saltado guarda nombre, nivel, evento y tamaño, no su
      código. `send_request` añade `verified`, los `graphqlErrors` si los hay y `graphqlUninspected` si la
      respuesta de GraphQL era demasiado grande para revisar; cada descripción
      dice qué es `passed`. Sin `--allow-scripts` no corre ningún test y todo request queda sin
      comprobar. El destino es el que el item tiene escrito. Un
      token de OAuth se pide una vez por servidor, no en cada llamada. `variables` del agente
      valen solo para ese envío, por encima del entorno, pero resuelven como lo que fija un
      script: un nombre marcado secreto sigue secreto, y un destino que muevan no recibe ningún
      secreto ni token. Uno marcado secreto en cualquier entorno del workspace y dado en
      `variables` sale solo a un host que un entorno, una global o `--var` nombra. Los que no salieron
      van en `secretsWithheld`, con el porqué en `secretsHint`; `request` dice lo que salió de verdad,
      con los secretos tapados. Un host con una variable sin valor no se envía, y la nombra.
      `MANDOR_VAR_*` se lee solo con `--allow-secrets-env`: sin él un secreto no tiene valor y
      `{{nombre}}` sale tal cual. Scripts solo con `--allow-scripts`; sin él no corren y la
      respuesta los lista en `skippedScripts`. Las dos flags sin `--allow-execute` son error de
      uso. El runner devuelve la respuesta con todo secreto de la sesión oculto en cualquier
      grafía de eco (escapado, base64, url). Cancelar la llamada corta lo que está en vuelo.
    - Contrato: `send_request` y `run_collection` comparan cada respuesta con el schema del ejemplo de
      su estado y responden `matches`, `differs` con los campos, `undocumented` o `no-schema`; con
      `strict`, la que difiere falla. `saveExample` guarda la respuesta real como ejemplo, con los
      secretos tapados y sin cookies ni headers de sesión.
    - El contrato compara también el `Content-Type` (el tipo, sin parámetros) y, sin cambiar el
      veredicto, nombra `undocumentedFields`, `missingHeaders` y `sentBody` (el body enviado contra
      `bodySchema`). Una escritura que guarda un schema que no es JSON Schema o un ejemplo que no
      cumple el suyo responde `schemaErrors` o `exampleMismatches`; se guarda igual.
    - Un mensaje guardado dice quién lo envía con `direction` en su body: `incoming` si es el servidor;
      sin la clave, el cliente. Lo escriben el import de AsyncAPI y las tools de mensajes, y el export
      lo convierte en `action`. La app no los distingue: se pueden enviar, también con `test_connection`.
    - `export_document` exporta un workspace o, con `id`, una colección, carpeta o request, y filtra con
      `tags` y `excludeTags` como `mandor export`. Con `id` solo salen los docs y las conexiones que se
      nombran.
    - `test_connection` abre una conexión guardada de Realtime como la app, envía mensajes u operaciones
      guardados, devuelve cada marco con su dirección y su tiempo y cierra siempre. Responde con el mismo
      veredicto que `send_request`, reuniendo los tests de `onBeforeConnect`, `onConnect` y `onMessage`.
      Con `onMessage` termina tras 2 s de silencio. Cancelar una de Socket.IO que ya abrió su motor se
      despide del servidor antes de cortar, en 2 s como mucho.
    - Ids `<workspace>/<ruta>`. Todo lo leído lleva el hash de su archivo (sha256, 16 hex) y
      toda edición o borrado lo pide (`expectedHash`): si el archivo cambió desde la lectura, no
      se escribe nada y el agente lee otra vez. En un lote de borrado, si uno cambió no se borra
      ninguno y un id repetido se rechaza: todo se comprueba y se borra dentro de los turnos de
      sus repos. `delete_folder` cuenta en disco lo que guarda la carpeta y responde con su
      nombre.
    - Cada cambio es un commit en un origen de la máquina, con solo sus rutas y el mensaje de la
      app; las escrituras van en serie por repo, y un import planea, escribe y guarda en el
      mismo turno. Si el agente cierra su extremo, las que ya tienen su turno terminan antes de
      salir y las que esperaban no empiezan. Una tool de una app sobre un workspace de la otra
      se rechaza diciendo qué guarda ese workspace. Los hints salen de una tabla por tipo de tool
      (`TOOL_HINTS`): las que quitan algo o envían llevan `destructiveHint`; las que leen,
      `readOnlyHint`; solo las que envían, `openWorldHint`.
- **Plugin y skill `mandor`**: para el agente de quien usa Mandor, no para desarrollarlo. Viven en
  `plugins/mandor/`. La skill es un `SKILL.md` corto (reglas, mapa de tools, el ciclo registrar,
  enviar, comprobar y corregir, cómo leer un veredicto, permisos) y una referencia por trabajo en
  `references/`. El plugin de Claude Code la trae junto al servidor `npx -y @usemandor/cli mcp` y
  pregunta el permiso; `.claude-plugin/marketplace.json` lo ofrece como `usemandor/mandor`. Para otros
  agentes, `npx skills add usemandor/mandor` la encuentra por `skills.sh.json`, y las skills de
  desarrollo de `skills/` llevan `metadata.internal`, así que no las ofrece. La release de la CLI no
  publica una versión que `plugin.json` no diga. La CLI no
  instala nada en carpetas del usuario: `mandor --help` y `mandor mcp --help` terminan con cómo
  hacerlo. Las pruebas ejecutan en orden cada ejemplo de la skill contra el servidor, exigen que nombre
  cada tool y ninguna inventada, y que el plugin no salga de su carpeta.

## Límites vigentes

Decididos por el usuario. No se reabren; lo que choque con uno se pregunta.

Un límite que puede parar el trabajo de alguien es un ajuste (sección Límites de Configuración,
compartida; el del historial y el de la actividad, en la suya) con el valor de la tabla por
defecto: subirlo es decisión suya y nada avisa por hacerlo. Los internos no son ajustes.

| Límite                                  | Valor                                                                                                                                                                                                          |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Import en worker                        | 60 s por documento (ajuste: 30 s–10 min) y 1024 MB de memoria, o cinco veces su peso si es más                                                                                                                 |
| Lo elegido para importar                | 256 MiB por archivo (ajuste: 64–500 MB; en la ventana rechaza solo su documento) y 1 GiB por tanda (ajuste: 512 MB–4 GB), medido antes de leer; la fila o la hoja dice cuál se pasó. CLI y MCP, los de fábrica |
| `readFileText`                          | rechaza más de 64 MiB                                                                                                                                                                                          |
| Archivos abiertos a la vez              | 32                                                                                                                                                                                                             |
| Respuesta de Request por defecto        | 50 MiB                                                                                                                                                                                                         |
| Formatear y colorear un body o un marco | hasta 5 MiB (ajuste: 1–50)                                                                                                                                                                                     |
| Volcado hex                             | primer 1 MiB, con aviso (ajuste: 1–10)                                                                                                                                                                         |
| Historial de Request                    | 500 entradas y 30 días por defecto (ajustes: 100–5000, 7–365), 1 GiB de bodies por workspace (ajuste: 256 MB–5 GB); inline hasta 64 KiB                                                                        |
| Cookies                                 | 180 por dominio, 3300 por jar, 4096 B por cookie                                                                                                                                                               |
| Actividad de Realtime en ventana        | 500 entradas por defecto (ajustes: 200–2000), 2 MiB (ajuste: 2–50); main entrega hasta 2000 y ese peso                                                                                                         |
| Operaciones terminadas recordadas       | 50 por conexión, solo id y nombre                                                                                                                                                                              |
| Grabación de Realtime                   | cola de 64 MiB; pasado, descarta y escribe una línea de hueco                                                                                                                                                  |
| Socket.IO por polling                   | 16 MiB, o el máximo de mensaje de la conexión si es mayor                                                                                                                                                      |
| Keepalive de Realtime                   | encendido por defecto: ping cada 30 s, caída si no hay pong en 10 s                                                                                                                                            |
| Esquemas GraphQL guardados              | 256 MiB por workspace; al pasarse se borran los menos usados y se vuelven a pedir                                                                                                                              |
| `errors` de una respuesta GraphQL       | se buscan en un body de hasta 16 MiB, guardado o no; más grande, la respuesta dice que no se leyó                                                                                                              |
| Reconexión                              | 500 ms a 8 s, 5 intentos, cuenta a cero tras 5 s abierta; agotados, la conexión se abre otra vez al volver la red                                                                                              |
| `content-encoding` apilados             | 5                                                                                                                                                                                                              |
| Respuesta de token OAuth                | 1 MiB                                                                                                                                                                                                          |
| ReDoS en `pattern`                      | motor lineal de V8 en las ventanas; patrón que no acepta queda fuera y el veredicto lo dice. Main sin motor lineal                                                                                             |
| Cabeceras sensibles en historial        | en claro, como Postman                                                                                                                                                                                         |
| Borrar workspace                        | borra su historial y sus bodies                                                                                                                                                                                |
| YAML con millones de nodos              | sin tope: leerlo cuesta ~500 B de memoria por byte en main; quien escribe en el repo ya es de confianza                                                                                                        |
| Markdown dibujado                       | hasta 256 KiB (ajuste: 256 kB–2 MB) y 128 caracteres de sangría, cita o marcador al abrir una línea; pasado, texto plano                                                                                       |
| Schema de GraphQL                       | 16 MiB (ajuste: 16–128), venga de un servidor o de un archivo; la CLI, fijo                                                                                                                                    |
| Búsqueda en el contenido                | archivos de hasta 1 MiB (ajuste: 1–25) y 500 resultados (ajuste: 500–5000); la lista dice si cortó o saltó archivos                                                                                            |
| Salir y reiniciar para actualizar       | esperan lo pendiente 15 s como mucho                                                                                                                                                                           |
| Actualizador (Windows y AppImage)       | sha512 del mismo release, sin firma de editor; la confianza es la cuenta de GitHub y la aprobación de `release`                                                                                                |

## Repetidos a propósito

`npm run depcruise` avisa de nombres que exporta más de un módulo. Estos se quedan. Un nombre
nuevo en el aviso pide una fila aquí o un nombre distinto.

| Nombre                                                                                                                                     | Dónde                                                                     | Motivo                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createConnection`, `createWorkspace`, `deleteConnection`, `createDoc`, `renameDoc`, `deleteDoc`                                           | `schema`, `store-fs`, features                                            | Mismo verbo en capas distintas: `schema` arma, `store-fs` escribe, la feature lo pide por el bridge                                                |
| `initRepo`                                                                                                                                 | `git`, `store-fs`                                                         | `git` crea o adopta; `store-fs` escribe el esqueleto encima                                                                                        |
| `addOrigin`, `checkOrigin`, `listOrigins`, `removeOrigin`, `renameOrigin`                                                                  | `host`, `repos`                                                           | Los dos lados de la misma llamada al bridge                                                                                                        |
| `retryConnectionNow`, `openSocket`, `OpenTarget`, `stopOperation`, `LiveOperation`                                                         | `transport-async`, Async                                                  | El transporte actúa; la app lo pide por el bridge                                                                                                  |
| `ActivityRecord`                                                                                                                           | `ipc`, `transport-async`                                                  | Espejo: el transporte no importa contratos; lo fija `ws-activity.test-d.ts`                                                                        |
| `HttpResponse`, `SyncResponse`                                                                                                             | `schema`, `transport-sync`                                                | Espejo: `transport-stays-a-leaf`                                                                                                                   |
| `SocketIoVersion`, `tlsOptionsOf`                                                                                                          | `schema`, transportes                                                     | Los transportes son hojas y cada uno escribe la forma que habla                                                                                    |
| `isRecord`                                                                                                                                 | `graphql`, `interop-core`, `validate`                                     | `validate` y `graphql` no dependen de ningún `@mandor/*`                                                                                           |
| `IconName`                                                                                                                                 | `icons`, `ui`                                                             | Reexportación, una definición                                                                                                                      |
| `ImportPlan`, `ImportPlanEntry`, `InteropReport`                                                                                           | `interop-core`, `ipc`                                                     | Reexportación del contrato, una definición                                                                                                         |
| `conflictId`, `ConflictRead`                                                                                                               | `merge`, `store-fs`, `repos`                                              | Tres alturas del mismo choque: archivo, pregunta, pestaña                                                                                          |
| lectores `xOf` (`authOf`, `schemaOf`, `rowsOf`, `textOf`…)                                                                                 | formatos, `interop-core`, `codegen`, `graphql`, `validate`, features, CLI | Internos a su archivo: cada uno lee su propia forma                                                                                                |
| `collectionSchema`, `environmentSchema`, `variableSchema`, `FOLDER_FILE`                                                                   | `interop-formats` (Bruno), `schema`, `store-fs`                           | El esquema de Bruno es interno a su formato                                                                                                        |
| `FormRow`, `ClientCredentialsFields`, `ProxySettings`, `ResponseBody`, `BodyWindow`, `GraphqlOperation`, `RequestScripts`, `VariableTrace` | `ui`, features, Request, `schema`, `ipc`, `vars`                          | El componente se llama como el dato que muestra                                                                                                    |
| `sendItem`                                                                                                                                 | `runner`, Request                                                         | Los dos lados del envío: la ventana lo pide por el bridge y `runner` lo hace en main                                                               |
| `ListedWorkspace`                                                                                                                          | `ipc`, CLI                                                                | El mismo listado en dos bordes: la ventana lo recibe por el bridge, `mandor ls` lo imprime sin la app                                              |
| `runCommand`, `RunOptions`, `RunTarget`                                                                                                    | CLI, `ui`, `script`, `runner`                                             | El subcomando `run` de la CLI, sus opciones y su destino; en los otros, un comando del editor, una corrida del motor y cada request de una corrida |

## Descartado a propósito

Propuestas que se pensaron, o se empezaron, y no entran. Volver a abrir una pide un motivo nuevo.

| Propuesta                                                                                             | Motivo                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Params como JSON: vista o editor del objeto, y también «pegar JSON como filas»                        | Una query es una lista plana de textos y JSON un árbol con tipos. La vista enseña números, booleanos y listas que el servidor recibe como texto, y en una de tres formas de lista que cada framework lee distinto. Sería una cuarta vista del mismo dato, sincronizada para siempre; la tabla y la URL ya lo cubren. Se construyó en la rama `feat/params-como-json` y se dejó: sus arreglos de pérdida de datos se rescataron aparte |
| Archivo de entregas (`--config`), entrega guardada por cliente y página HTML propia en la exportación | Una entrega se repite con un comando de la CLI escrito en el pipeline, y la página la dibuja cualquier visor de OpenAPI con los docs ya dentro. Guardar la selección pide un objeto más en el workspace, y una página propia, mantener un visor que ya existe hecho                                                                                                                                                                   |

## Publicación

Una release sale del botón del workflow `release` (o `gh workflow run release -f app=<request|realtime|cli> -f channel=<beta|stable>`), siempre desde `main`, y nadie la ve hasta que una persona la aprueba. Las apps entregan instaladores; la CLI, un paquete de npm (abajo).

1. **plan**: la versión y las notas salen de los commits que tocan la app o un paquete que ella
   alcanza (`tools/publish/release-plan.mjs`). `feat` sube la minor; `fix` y `build(deps*)`, el
   patch; lo demás no es noticia, y una beta sin noticias se rechaza. Una beta sale de la cabeza de
   `main` (`-beta.<n>` de la estable a la que lleva) o de la versión que se fuerce (`x.y.z`). Una
   estable promueve la última beta: su versión sin sufijo, construida del mismo commit, con las
   notas desde la estable anterior. Si `main` cambió algún workflow desde esa beta, el plan la
   rechaza y pide otra beta: GitHub no deja al token de la corrida publicar sobre un commit cuyos
   workflows ninguna rama guarda tal cual. Ninguna release sale mientras la revisión del contrato
   del archivo de workspace que escribe el commit que construye (`WORKSPACE_CONTRACT_REVISION`,
   leída de ese commit: el de su beta, en una estable) no está en `PUBLISHED_CONTRACT_REVISIONS`
   de `main`: su schema se llama por una dirección que aún no responde.
   Ningún commit sube la versión del manifiesto.
2. **build**: los tres sistemas construyen ese commit. Windows, un instalador por arquitectura.
3. **smoke**: Linux y Windows instalan su instalador, lo abren como esa versión y lo cierran, con
   los tests de `main` (`release-smoke.spec.ts` de cada app).
4. **draft**: `SHA256SUMS`, la atestación de procedencia y un borrador con los instaladores, las
   notas y los archivos de actualización.
5. **publish**: espera la aprobación en el environment `release` (solo `main`). Publicar crea el
   tag `<realtime|request>-v<x.y.z>[-beta.<n>]` sobre el commit y apunta el feed a esa release.
   Rechazarla deja el borrador; la próxima corrida lo reemplaza.

**La CLI** (`app=cli`) planea igual, con los commits de `apps/cli` y de los paquetes que
empaqueta, y en vez de instaladores:

1. **pack**: el commit del plan, con la versión escrita en el manifiesto antes del build (de ahí
   sale `--version`) y sin `devDependencies` ni `scripts` después: el paquete no depende de nada.
2. **smoke package**: Linux y Windows lo instalan con `npm install --global` en el Node mínimo
   del manifiesto, comprueban `mandor --version` y corren `tools/cli/smoke-cli.mjs` contra un
   servidor local, que también exige `LICENSE` y los avisos al lado del programa y prueba el
   programa como proceso: un lector que cierra la tubería, SIGTERM a mitad de un request (donde
   hay señales), ninguna carpeta temporal que quede y `mandor mcp` por stdio con un agente que
   se va con escrituras en cola.
3. **draft package**: el tarball, `SHA256SUMS` y la atestación, en un borrador que nunca es la
   última release del repo: ahí se bajan las apps.
4. **publish package**: tras la aprobación, `tools/publish/npm-publish.mjs` manda a npm el
   tarball del borrador, por OIDC: npm confía en `release.yml` con el environment `release`, no
   hay token guardado y la procedencia sale sola. Estable con dist-tag `latest`; beta con `next`,
   salvo que npm no tenga ninguna estable: entonces también `latest`, porque `npx @usemandor/cli`
   toma ese y se quedaría en la primera beta.
   Una versión que npm ya tiene con los mismos bytes no se reenvía; con otros, falla. Luego
   publica el borrador, que crea el tag `cli-v<x.y.z>[-beta.<n>]`. Sin feed: npm actualiza.

Puerta externa de la CLI, una sola vez y a mano, del dueño en npmjs.com:

1. La organización `usemandor`, dueña del scope `@usemandor`: el scope `@mandor` es de un usuario
   ajeno de npm.
2. La primera versión: npm solo confía en un publicador para un paquete que ya existe. Se corre
   `release` con `app=cli` y `channel=beta`; con el borrador esperando la aprobación, se baja su
   tarball y se publica a mano (`npm publish ./usemandor-cli-<versión>.tgz --tag next --access
public`). Al aprobar, la corrida encuentra esos mismos bytes en npm y solo crea el tag.
3. `npm trust github @usemandor/cli --file release.yml --repo usemandor/mandor --env release
--allow-publish` (npm ≥11.15). Una configuración que no publica en dos días caduca: se crea
   justo antes de la siguiente release de la CLI; si caduca, `npm trust revoke` y otra vez.

- Una release de una app espera a la anterior de la misma app; `feed-rollback` también.
- Los tags de versión y de feed no se mueven ni se borran (ruleset del repo).
- **Entrada a `main`.** Un PR se fusiona encolándolo: «Merge when ready», o la mutación
  `enqueuePullRequest` de GraphQL (`gh pr merge` no encola: pasa por el auto-merge, apagado en el
  repo). La merge queue de GitHub prueba la fusión exacta con Linux, Windows y macOS, y `main`
  solo recibe lo que pasó (ruleset en `.github/rulesets/main.json`; el PR corre Linux, y
  `ci:full` pide la corrida de la cola).
- **Rollback**: `feed-rollback` con la app y una release anterior vuelve a ofrecer sus archivos de
  actualización, con la misma aprobación. Quien no actualizó deja de ver la mala; quien ya la
  tiene la conserva hasta la release siguiente, porque el updater nunca baja de versión. La
  release mala sigue en su página: se arregla con otra.
- Feed fijo por app, `realtime-feed` o `request-feed`: un prerelease que nunca es el último del
  repo y solo guarda los `latest*`, `beta*` y `alpha*.yml`, con la dirección completa de los
  instaladores en el release de su versión. Proveedor `generic`: el `github` lee el último release
  del repo entero, que las dos apps comparten.
- **Repo y dominio.** El repo es `usemandor/mandor`, de la organización `usemandor` (la misma del
  scope npm `@usemandor`), y la web, `https://usemandor.com/`, con el dominio verificado en la
  organización. `joalvm/mandor` no se vuelve a crear nunca: GitHub redirige sus URL al repo
  transferido solo mientras nadie lo haga, y de esa redirección dependen los feeds de las betas ya
  instaladas (`https://github.com/joalvm/mandor/releases/download/<app>-feed`) y los enlaces viejos
  al repo. Los esquemas ya publicados se reeditaron en el dominio nuevo (§Formato publicado).
- Una estable escribe también los archivos de beta: una instalación en beta pasa a ella cuando es
  la más nueva. Una instalación de una beta que nunca eligió canal queda en beta, escrito como si
  lo hubiera elegido.
- Sin certificado todavía. Windows sin firmar. macOS firmado ad hoc (`identity: '-'`, sin hardened
  runtime): en Apple silicon se abre con «Abrir igualmente» en vez de decir que está dañada.
  Squirrel.Mac solo instala apps con Developer ID, así que en macOS el updater avisa y abre los
  releases (`manual-only`), como desde el deb. `installers` comprueba la firma ad hoc en el PR.
- Límite de confianza del updater (Windows y AppImage): comprueba el sha512 que publica el mismo
  release, sin firma de editor ni clave propia. La confianza descansa en la cuenta de GitHub y en
  la aprobación del environment `release`; es decisión tomada, no un hueco pendiente.

## Web

Sitio público en GitHub Pages, con el dominio `https://usemandor.com/` en la raíz.
Estático y sin JavaScript: `tools/site/build-site.mjs` une `site/layout.html`, `site/i18n.json` y
las páginas de `site/pages/<idioma>/`, y llena las descargas de cada app y sistema con los releases
del repo. Los idiomas son las claves de `i18n.json`, en su orden: el primero (inglés) en `/`, cada
otro en `/<código en minúsculas>/`, todos con las mismas páginas.

- Landing (las dos apps, los archivos, la CLI y las descargas) y legales: privacidad, términos,
  licencias y avisos de terceros, marcas y seguridad. Contacto solo por GitHub. La documentación
  es un sitio aparte (abajo), enlazado desde la cabecera, el pie y la landing.
- Las direcciones que la documentación reemplazó (`docs`, `request-guide`, `realtime-guide`,
  `cli-guide`, `install` y `open-format`) siguen respondiendo en cada idioma: `moved.mjs` escribe
  en cada una una página que lleva a la de la documentación (`meta refresh` y `canonical`), fuera
  del sitemap.
- Sumar un idioma: una clave en `i18n.json` con `language.name` (en su propia lengua),
  `language.dir` (`ltr` o `rtl`) y `language.locale` (el de Open Graph, `en_US`), y
  `site/pages/<código>/` con las páginas del inglés. El build añade el `hreflang`, el
  `og:locale`, la entrada del menú de idiomas, el `dir` y su sitio en el sitemap; los cortes,
  flechas y campos del hero se reflejan en `rtl`, y chino, japonés, coreano, hindi, árabe y afines
  toman su fuente, sin tracking negativo.
- Para buscadores, el build escribe `robots.txt` (todo permitido, con el sitemap) y `sitemap.xml`
  (cada página en cada idioma, con sus alternates y `x-default` al inglés; sin fecha, que nada
  del checkout dice cuándo cambió una página). Cada página lleva `canonical`, `og:url`,
  `hreflang` y `og:locale`; la landing, además, JSON-LD (`Organization`, `WebSite` y las dos
  apps como `SoftwareApplication` gratuita, AGPL), escrito desde objetos con el texto de su
  idioma (`seo` en `i18n.json`). La 404 lleva `noindex` y ninguna dirección propia. Título de
  60 caracteres o menos, descripción de 70 a 160, ninguno repetido.
- `tools/tests/site/` prueba el build: mismas páginas en cada idioma, `hreflang` y menú completos,
  un idioma `rtl` añadido, enlaces y anclas que existen, un `h1`, sin `style=` ni más script que
  el JSON-LD, `robots.txt` y sitemap, JSON-LD, límites de título y descripción, `alt` en cada imagen
  y la 404 fuera del sitemap y con `noindex`.
- `pages.yml` lo publica en un push a `main` que toca el sitio, el contrato del archivo de
  workspace o la lista de sus revisiones publicadas, tras un `release` que termina bien (descargas
  nuevas) o a mano.

### Documentación

Sitio aparte, para `https://docs.usemandor.com/` (la dirección es una sola constante, `DOCS_URL`
en `tools/site/build-docs.mjs`). Fuente en `site/docs/`; el build escribe en `site/out/docs/`,
con su `canonical`, `hreflang`, sitemap, robots y 404. La landing ya la enlaza y `pages.yml`
todavía no la publica: tiene que estar en línea antes de publicar la landing.

- `nav.json` es la única lista: de ella salen las secciones de arriba, los grupos de la izquierda,
  las migas y anterior/siguiente. Una página prevista y sin escribir se nombra sin enlace.
- Cada página abre con una frase que dice qué hace y cierra con «Siguiente paso». Un comando
  grande se divide en guía, opciones e informes.
- JavaScript propio y del mismo sitio (CSP `script-src` y `connect-src` `'self'`): buscador por
  idioma con `Ctrl+K` y `/` sobre un índice por sección que escribe el build, botón de copiar y
  marca de la sección en «En esta página». Sin JavaScript todo lo demás se lee igual.
- Las pruebas de `tools/tests/site/` fallan si un flag de `mandor run` o un campo de
  `send_request`, `run_collection` o `test_connection` falta en su página en un idioma, o si la
  página nombra uno que no existe.

### Formato publicado

La carpeta del contrato y lo que lleva están en §Intercambio; aquí, cómo sale a la web y cómo
cambia.

- **Dónde.** Cada revisión publicada se copia, byte a byte, a
  `https://usemandor.com/schemas/workspace/<revisión>/`, que es la dirección del `$id` de su
  `workspace.schema.json`. `schemas/index.json` lista cada una (`revision`, `formatVersion`,
  `schema` y `sums`, con direcciones absolutas) y nombra la última en `latest`. La página
  `reference/workspace-file` de la documentación dice qué es el archivo, cómo validarlo y qué
  versión lee cada app.
- **Tres números, ninguno deriva de otro.** El `formatVersion` que el archivo declara
  (`BUNDLE_FORMAT`, un entero); la revisión del contrato, un semver propio (patch corrige
  descripciones y ejemplos, minor añade claves opcionales o un tipo de ítem: un archivo que no lo
  usa se lee igual que antes, major es un `BUNDLE_FORMAT` nuevo y su primer número es el formato
  que describe); y la versión de cada app.
- **Un id no se repite.** Desde la revisión `1.1.1` (un parche: cambia la descripción y entran
  casos inválidos, la forma del schema no), en las listas de `environments`, `connections` y
  `graphqlSchemas` el `id` es único, y en `docs` el `name`, sin distinguir mayúsculas: cada uno es
  el nombre de un archivo, y en Windows y macOS `Staging` y `staging` son el mismo. Un archivo que
  repite uno se rechaza entero al leer (`refuseRepeatedIds`, en `schema`), nombrando el valor y la
  línea de la segunda aparición: aceptarlo escribiría la segunda entrada sobre el archivo de la
  primera. Un JSON Schema no puede decir «único por campo», así que sus casos van marcados
  `schemaCannotSay`.
- **Congelado.** Una revisión que está en `PUBLISHED_CONTRACT_REVISIONS` no se edita. Una sola vez
  se tocó: al pasar la web a `usemandor.com`, `1.0.0` y `1.1.0` cambiaron su `$id` a la dirección
  nueva y cada `CHANGELOG.md` lo dice; ningún otro byte cambió y los sha256 fijados son los de esa
  reedición. `1.1.1` nació en la dirección nueva. Su
  `SHA256SUMS` lo escribe `npm run contract` mientras la revisión no está en la lista, y
  `frozen-revision.test.ts` compara cada archivo con él: un byte cambiado, un archivo de más o de
  menos falla, y una entrada que no es archivo ni carpeta (un enlace) también. Como la lista vive
  en la carpeta que avala, el test fija además el sha256 de cada `SHA256SUMS` publicado: cambiar
  un archivo y su línea juntos sigue fallando. Lo que cambia es otra revisión, en otra dirección. El sitio sirve solo las
  revisiones de la lista, no cada carpeta: la que aún se escribe no sale.
- **Ejemplos.** Mientras la revisión está abierta, su ejemplo completo es lo que el formato
  escribe de la muestra de conformidad, y es el mismo archivo que el caso completo del corpus.
  Publicada, guarda los ejemplos con que salió: la muestra es dato de test y sigue creciendo, y
  un ejemplo mejor es una revisión que alguien decide publicar, nunca una que la muestra obliga.
- **Una revisión nueva.** Se sube `WORKSPACE_CONTRACT_REVISION`; se copian los casos de
  `conformance/` de la anterior y se ajustan, con su `cases.json`; `npm run contract` escribe el
  schema, los ejemplos y las sumas; se copia el `LICENSE` y se escribe el `CHANGELOG.md`, que abre
  con `# <revisión> `; se añade a `PUBLISHED_CONTRACT_REVISIONS` y el sha256 de su `SHA256SUMS`
  a `frozen-revision.test.ts`; y se actualizan en
  `site/docs/pages/<idioma>/reference/workspace-file.html` la dirección del schema y la tabla de
  lo que lee cada app (un test exige que la página nombre el schema de la última revisión).
- **Licencia.** El schema, los ejemplos y los casos de conformidad van con Apache-2.0 (el
  `LICENSE` de cada revisión), no con la AGPL de las apps: es un contrato que un tercero copia.

## Licencia y marca

AGPL-3.0-only, con CLA para contribuir. Nombres y logos fuera de la licencia (`TRADEMARKS.md`).
Marca Mandor: `Mandor Realtime` y `Mandor Request`, carpeta de datos `Mandor/`. Acento teal en Realtime y naranja en Request, por `data-accent`. `appId` `com.mandor.async` y
`com.mandor.sync`.

## Diseño

Manda el código: tokens en `packages/ui/src/styles/` (`scales.css` es la verdad de las alturas),
componentes en `packages/ui`, glifos y perfil de dibujo en `packages/icons` y su README. `npm run
design` comprueba marcado y tokens. Estándar de interfaz e iconos: skills `ui-design` e
`iconography`.

- Marco y tarjetas: la ventana es `surface-frame` y cada zona una `Card` (`surface-card`) con hueco
  de 8 y radio de 10. Request y Realtime parten su item en tres tarjetas con nombre (destino,
  request o mensaje, respuesta o actividad); lo que se parte dentro de una tarjeta sigue pegado.
  Las dos de abajo nacen a mitades; la línea arrastrada se recuerda y doble clic la devuelve.
- Páginas de Workspaces y Orígenes: cabecera, barra (filtro por nombre, orden o estado y vista),
  y las mismas entradas como lista o como tarjetas, con la cuenta al pie. La vista y el orden se
  recuerdan por página; el filtro no. Orígenes lleva `Local` primero y el resto por nombre. Bajo
  640 px de panel las acciones bajan de la descripción y la lista pierde la columna del dato.
- Barra de botones del editor: una columna de botones a un lado del editor, vertical y de un solo
  `Toolbar` (las flechas la recorren, Tab la cruza de una vez). Va a la derecha o a la izquierda
  según el ajuste `editor.railSide`, el mismo en las dos apps y en todos los editores; sin
  proveedor va a la derecha y sin menú. Mide por su propio ancho, por contenedor: 28, 32 o 36 px
  de botón, con hueco y radio que salen de él. Tooltips y paletas se abren hacia el editor, nunca
  sobre la barra. Se mueve de lado desde Ajustes o con clic derecho sobre ella. En GraphQL la
  barra es una sola, de alto completo, con el botón de la documentación al final. La query y las
  variables van primero, con 65 de 100, y la documentación detrás: al lado, en el opuesto a la
  barra, desde 400 px de hueco; debajo si no. Su nombre y su buscador comparten línea cuando
  caben, los resultados flotan sin tapar la barra y sin schema solo está la forma de obtenerlo.
  El body de la respuesta de Request la usa para formato, vista previa, ajuste de líneas, copiar y
  guardar; al pie lleva una línea con cuánto llegó y «Cargar más», que desaparece cuando el body
  está entero y ordenado.
  Las docs la llevan sin banda propia encima y cada vista ofrece solo a dónde se puede ir: leyendo,
  «Editar»; escribiendo, «Leer» y «Vista previa» al lado, que se enciende y apaga (Ctrl+K V). Lo que
  el sitio añade, como enviar en la descripción de Realtime, va primero.
  Formatear y las generaciones entre texto y schema están siempre en su sitio cuando tocan al tipo
  de texto, y se apagan sin nada sobre qué actuar: texto en blanco, schema que no compila o payload
  que no se lee como JSON. Apagado sigue al alcance del teclado y su tooltip dice por qué.
- Pestañas de la rejilla: inactiva sin relleno, activa con `surface-tab-active`, nunca acento.
  Arrastrar solo acopla en el contenido de un grupo, entero o una mitad, con un velo que lo deja
  ver; la barra solo ordena, con una línea donde quedaría la pestaña, y no se marca ningún sitio
  donde soltar no cambie nada o no pueda cumplirlo. El borde de la rejilla no es destino.
- Foco sin anillo exterior: `data-focus-frame` recolorea un borde propio de 1 px. Un control se
  rellena (`surface-control`) con borde transparente que el foco recolorea y el error pinta.
- Densidad y animaciones son preferencias de apariencia (`data-density`, `data-motion`). Compacta
  pone hueco y radio a 0; el movimiento reducido quita escala y desplazamiento y conserva el
  fundido.
- Lo que flota es sólido: diálogos de una superficie con radio 12 y 24 px de aire por los cuatro
  lados, menús y capas con radio 10, y avisos con radio y sombra de menú. Ajustes es una lista, sin
  cajas.
- Un aviso tiene la misma forma flotando y en la campana: icono del tono, título, detalle en gris,
  `×N`, y en la línea del título la acción y el cierre. Flotan de a tres como mucho, en columna de
  380 px, en la esquina que diga Ajustes (abajo a la derecha si no se toca; al cambiarla sale uno
  de muestra), dentro de la tarjeta del panel, a 8 px de su línea, sin tapar las barras de título,
  de pestañas ni de estado; si en esa esquina hay tarjetas, encima de ellas, salvo mientras un
  diálogo las tapa. El cuarto saca al más viejo. El de error no se cierra solo; los demás, a los 4
  o 6 s, y el tiempo se detiene con el puntero o el foco dentro. La campana lista errores y advertencias, enteros, con su hora y «Borrar todo»;
  abierta, retira los flotantes y lo nuevo entra en la lista.
- Ajustes iguales en las dos apps: General (interfaz: idioma, preguntar antes de cerrar sin guardar,
  abrir siempre en pestaña nueva, pestañas cerradas que se recuerdan, posición de los avisos; editor:
  fuente, tamaño, sangría, cierre de llaves, ajuste de línea y lado de la barra de botones), Temas,
  lo propio de cada app (defaults y retención), Límites (los de importar, los de bodies y mensajes y
  los de schemas y búsqueda), Scripts, Proxy, Certificados, Actualizaciones, Atajos y Acerca de.
  Acerca de no lleva título: la marca y el nombre de la app lo encabezan, debajo versión, runtimes,
  sistema y arquitectura, copiar informe, copiar diagnóstico, reportar un problema, sitio y
  licencias.
- Copiar diagnóstico (Acerca de, las dos apps): main compone el texto al pedirlo y la ventana solo
  lo lleva al portapapeles. Lleva versión, runtimes, sistema, idioma, canal de actualización y las
  últimas 200 líneas de `mandor.log`. Quita los secretos de la sesión, también los marcados
  después de escribirse la línea, y la carpeta personal (`~`); la ruta del log no sale de main.
  Nada se envía: la persona lo lee y lo pega donde quiera, por ejemplo en el formulario de bug
  del repo, que el enlace «Reportar un problema» abre en su navegador.
- La línea de estado alterna el diseño de paneles vertical u horizontal (también en la paleta).
  Consola (errores, en gris) y campana (sin leer, en acento) marcan su cuenta de 1 a 9+ en la
  esquina del icono. Barras de 4 px.
- La consola guarda lo que dijo el trabajo del usuario: requests, tests y mensajes de scripts, y
  las importaciones fallidas con sus archivos y el motivo. Los fallos internos de la ventana van
  solo al log, y los avisos solo a la campana.
- Request: pegar un comando curl en la importación abre un request suelto y en la URL rellena el
  que está delante, sin avisos; lo que el request no guarda queda en la consola. En la URL, Ctrl+Z
  justo después devuelve el request entero, y un curl que no se puede leer entra como texto.
- Las acciones de una fila del lateral flotan sobre el final del nombre, como el cierre de una
  pestaña: salen con el puntero o el teclado y no reservan sitio. El menú de una colección o
  carpeta va por grupos: crear, una línea por sección de su pestaña, renombrar y lo de la app,
  borrar.
- Crear un entorno lo abre al momento, vacío, en el diálogo de entornos.

## Idiomas

Inglés (base y respaldo) y español. Un idioma nuevo es solo datos, en las dos apps a la vez:

1. Carpeta `packages/i18n/src/lang/<código>/` con los mismos temas que `en/`. Cada idioma dice
   todas las claves del inglés; una variante regional (`pt-BR` junto a `pt`) solo las que cambia.
   Los plurales llevan las formas que `Intl.PluralRules` da a ese idioma (`_one`, `_few`,
   `_many`, `_other`…). El generador exige las que alcanza un número pequeño; la que falte cae
   en `_other`.
2. Una fila en `INTERFACE_LANGUAGES` (`packages/schema/src/preference/interface-languages.ts`),
   con su nombre en su propio idioma y su dirección (`ltr` o `rtl`). El selector de Ajustes, la
   preferencia y la ventana la leen de ahí. Un test compara la tabla con las carpetas.
3. `npm run i18n` regenera el registro tipado.
4. Si Monaco trae ese idioma (`monaco-editor/nls/lang/<código>.js`), una entrada en `BUNDLES` de
   `packages/ui/src/editor/editor-messages.ts`. Sin ella, los textos del editor quedan en inglés.

Lo que ya está resuelto:

- La raíz lleva `lang` y `dir`. Radix (menús, pestañas, deslizadores) lee la dirección de
  `TextDirection`. El layout usa propiedades lógicas, y `npm run design` rechaza un lado físico
  (`ml-`, `right-`, `text-left`, `border-left`…).
- Lo que dibuja la hoja de estilos hacia un lado (fundidos, el interruptor, las guías del árbol,
  el giro de los chevrons) sale de `--mandor-inline-sign`, `--mandor-side-start` y
  `--mandor-to-inline-end`. Divisores, la barra lateral y las columnas de tabla miden el puntero
  y las flechas desde el borde donde empieza el texto. La rejilla de paneles queda de izquierda a
  derecha en todos los idiomas.
- Un glifo que apunta a lo largo de la línea lleva `mirrored` en `icon-sources.json` y se espeja
  en RTL: chevron izquierdo y derecho, enviar, barra lateral y ajuste de línea. Reproducir,
  descargar o un reloj no se espejan.
- Números, tamaños, duraciones y horas salen por `Intl` en el idioma de la ventana
  (`formatNumber` de `@mandor/i18n`). Los símbolos de unidad (`B`, `kB`, `ms`, `s`) quedan
  literales en todos.
- `packages/ui/src/styles/scripts.css`: CJK, índicas, tailandés y árabe ponen a 0 el
  multiplicador `--mandor-tracking` del tracking de cada escalón, y traen su fuente detrás de
  Inter por `:lang()`. Una escritura nueva que no esté en esa lista añade ahí su pila.
