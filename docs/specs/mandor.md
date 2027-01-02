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
| H7 Orígenes y conflictos                           | Orígenes conectados, sincronización, merge de tres vías, página de conflictos                                                                                                                                                                                                                                                                                                                                                                                                                      | `two-machines-one-origin`                                                                                                           |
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
| Pestaña                   | la conexión **es** la pestaña; cerrarla la desconecta y suelta su actividad                                                                                                                     | el request se abre y se cierra libre                                                                                                |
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
| gRPC                      | conexión a un servidor; el mensaje es un item con su método, y las llamadas abiertas se empiezan, se alimentan, se terminan y se cancelan                                                       | unary y streaming del servidor, request de tipo propio (§gRPC en Request)                                                           |
| MQTT                      | transporte de conexión con suscripciones guardadas; el mensaje es un item con topic, QoS y retain, y sale por la conexión activa                                                                | no es un transporte                                                                                                                 |
| STOMP                     | transporte de conexión con suscripciones guardadas y su modo de ack; el mensaje es un item con destination y headers, y sale por la conexión activa                                             | no es un transporte                                                                                                                 |
| Server-Sent Events        | transporte de conexión que solo recibe, sin items que montar                                                                                                                                    | no es un transporte: la respuesta es de su request                                                                                  |
| GraphQL mal escrito       | no sale: una query que no parsea o variables que no son objeto hacen que el servidor cierre la conexión entera                                                                                  | sale como está escrito; el servidor contesta el error                                                                               |
| Panel al lado del item    | actividad: lista, filtros y detalle del marco                                                                                                                                                   | respuesta: body, cabeceras, cookies, tiempos; el historial es superficie aparte                                                     |
| Vista previa de pestaña   | nunca: abre mantenida                                                                                                                                                                           | un clic abre en vista previa                                                                                                        |
| Pestaña suelta            | no hay                                                                                                                                                                                          | request suelto con «Guardar en…» y pegado de curl                                                                                   |
| Ejemplos de respuesta     | no hay: un flujo no tiene una respuesta                                                                                                                                                         | hijos del request en el lateral, con pestaña propia                                                                                 |
| Respuestas compartidas    | no hay: un flujo no tiene una respuesta                                                                                                                                                         | un archivo del workspace que cada request nombra                                                                                    |
| Intercambio de colección  | AsyncAPI entra y sale                                                                                                                                                                           | OpenAPI, Postman, Insomnia, Bruno, HAR y un curl pegado entran; OpenAPI, Postman, Insomnia y Bruno salen                            |
| Intercambio de workspace  | Mandor, Insomnia, Bruno, con conexiones WebSocket; Postman no entra                                                                                                                             | Mandor, Postman, Insomnia, Bruno, con requests HTTP                                                                                 |
| Ajustes de carpeta        | docs y variables; auth y cabeceras viven en la conexión                                                                                                                                         | docs, variables, auth y cabeceras, heredadas por los requests                                                                       |
| Scripts                   | a nivel conexión, tres eventos; salen como línea de la actividad                                                                                                                                | colección, carpeta y request, dos eventos; salen en Tests y Consola                                                                 |
| Snippets de código        | no hay                                                                                                                                                                                          | `@mandor/codegen`                                                                                                                   |
| Retención en ajustes      | entradas de actividad por conexión, aplicadas al momento                                                                                                                                        | envíos, días y espacio de bodies del historial, aplicados al momento                                                                |
| CLI (`mandor`)            | `ls` lista sus workspaces; `run`, `send` y `curl` no                                                                                                                                            | `ls`, `run`, `send` y `curl`                                                                                                        |

La URL se escribe y se guarda como se teclea; se codifica al enviar y una sola vez (un `%XX` pasa
tal cual). «Codificar la URL al enviar» viene encendido, es un valor de la app y cada request o
conexión puede cambiarlo. Apagado, las filas de la query y los params de path salen como están
escritos y solo se codifica lo que no cabe en una petición HTTP. La credencial en la query va
codificada siempre.

En Request, un parámetro de ruta es `:id`, en un tramo de la ruta que empieza por `:nombre`; ese
tramo lleva tantos como escriba (`/users/:id`, `/:lat,:lng`, `/:name.:ext`). Los nombres llevan
letras, números, `_` y `-`. `/v1/things:batch`, el puerto, `::`, la query y el fragmento son texto.
`{id}` es texto y `{{id}}` una variable. Con la fila vacía o apagada, `:id` sale como está escrito:
nada frena el envío. Params tiene dos tablas: Query, y debajo Path, que sale cuando la URL nombra alguno o queda
una fila con valor. En Path la clave la manda la URL y va en el gris de lo que no se edita: se editan
valor y descripción. Renombrarlo en la URL conserva el valor, y el de un nombre que se quita vuelve
si se escribe otra vez en la misma sesión de la pestaña. En la URL usan los tres tonos de una
variable, el de la fila que la tabla muestra: con valor, vacía o apagada. Al apuntarlos, o con `Alt`
y flecha abajo desde el cursor, abren un popover como el de las variables: su valor editable, o, con
la fila apagada, que lo está y el botón que la enciende, y debajo la etiqueta «Path». El mismo atajo
abre el de una variable.

Al importar, de cualquier formato, cada `:name` sin fila gana una vacía. OpenAPI escribe `{id}`: los
de un tramo que empieza por uno entran como `:id` con su fila (`/{file}.{ext}` son dos), y los demás
(`/v{version}`) como variable (`v{{version}}`), sin fila de Path, y la importación lo dice con el
valor que traiga el documento. Un nombre que la notación no lee (`user.id`, `a b`, `1`) entra de
OpenAPI, Postman, Bruno e Insomnia como uno que sí (`user_id`, `a_b`, `_1`), en la url y en su fila,
sin chocar con otro; una variable del documento llamada como el tramo entero manda sobre lo que se
leería por partes. Al exportar, `:id` con fila sale `{id}`, y un parámetro de ruta sin
schema sale `type: string`. MCP y CLI traducen igual una `url` que llegue con llaves y, como la app,
dan una fila vacía a cada `:name` que llegue sin ella. Postman, Bruno e Insomnia escriben `:id`, y
entra y sale tal cual.

Un par de la query sale como se escribió: `?wsdl` sin `=`, `a=` con él y `=c` sin nombre. Una fila
nueva sin valor sale sin `=`; escribir un valor se lo pone, y vaciarlo lo deja. Lo guarda la fila
(`bare`) y lo conservan la URL, el curl pegado, Postman (`value: null`), Bruno, Insomnia y HAR. Un
archivo sin la marca se envía como antes. OpenAPI no lo representa.

Una respuesta que se corta no se pierde. Si las cabeceras llegaron y el envío acaba en error (el
servidor corta, vence el tiempo, se cancela o el body pasa del límite), quedan status, cabeceras y
el body recibido hasta ahí, lo comprimido hasta donde se pudo descomprimir, marcados como
incompletos junto al error de siempre; un body grande va a disco como cualquier otro. La app los
enseña bajo la banda del error, con sus pestañas, y el historial los guarda igual. No se juzgan
contra el schema ni corren pruebas; se copian y se guardan como ejemplo. `send_request` responde
`response` con `incomplete: true` y `error`.

Solo una respuesta `text/event-stream` se enseña a medida que llega; el body se lee, se guarda y se
limita como cualquier otro. El tiempo límite del request cuenta hasta que el stream empieza; en `run`,
con `--json`, con `--out` y con un `--max-time` escrito, cubre todo. En la app es la vista
previa del body: una fila por evento, con su nombre, su peso y su hora, bajo cuántos llegaron y un
campo que los busca por nombre, id o contenido; detenerla tú no es un error. El evento elegido se
abre en una tarjeta propia, como una entrada de Actividad en Realtime: cuál es («Evento 7»; en gRPC,
«Mensaje 3»), nombre, peso, hora, id y cuánto después del anterior llegó, y lo que trae con el lector
del body (formato, ajuste de línea y copiar). El final de una llamada gRPC rechazada se lista como lo
que es, «Llamada terminada», con su status y el motivo del servidor. La tarjeta se va con
la lista al mirar otra sección y el envío siguiente empieza sin ninguno abierto. La
ventana guarda los últimos 5000 eventos o 8 MiB y dice cuántos soltó; un evento de más de 1 MiB no
se lista. El texto tal como llegó se ve al terminar, y desde el historial la lista sale del body,
sin horas. Los scripts y las pruebas corren al terminar, no en una detenida o cortada. `mandor
send` escribe los eventos según llegan; con `--json` o `--out` sale como siempre. `send_request`
escucha hasta `maxEvents` (100) o `maxSeconds` (10) y dice en `stream` por qué paró.

Las filas de Query, Path, headers y urlencoded en Request, y las de params y headers de una
conexión en Realtime, tienen un panel de tipo: tipo, obligatorio, obsoleto, valor por defecto,
valores permitidos y límites. El panel y la insignia de la fila dicen lo que el contrato va a decir.
Si la fila trae su schema (de un documento importado o de un agente), lo leen de ahí, y cambiar algo
escribe dentro solo esa palabra: `format`, `pattern`, `$ref` y los números exactos quedan como
estaban. Lo que el panel no sabe decir (`$ref`, `anyOf`, una lista) sale sin tipo, y elegir uno
escribe el schema de ese tipo. Sin schema, lo elegido se guarda junto a la fila.

Los campos de un body form-data o urlencoded se escriben en la misma tabla que params y headers,
con su descripción. En form-data cada campo dice al final de su clave si es texto o archivo, y
cambiarlo no pierde lo escrito mientras la pestaña siga abierta. Puede llevar el Content-Type de su
parte, con variables: sale como cabecera de la parte y, vacío, se deduce («Auto»). La columna se
enseña cuando algún campo lo lleva o cuando se enciende en el menú de columnas.

Ningún archivo se sincroniza. Del campo de archivo y del body binario viaja solo la forma: que es
de archivo, su nombre, Content-Type, descripción y si está encendido, más un id opaco. Ni el archivo,
ni su ruta, ni su nombre. Cada persona lo elige en la app con el diálogo del sistema (varios a la vez
en form-data: una fila por archivo, misma clave); la elección queda en `.mandor/`, que no se
sincroniza, atada al workspace, al request y a ese id. La ventana no manda ni recibe rutas. Un item
que llega sin id (MCP, importación) lo toma de la clave y el turno del campo (`withFileIds`), así que
elegir no cambia el workspace.

- Sin elegir, la celda ofrece «Elegir archivo». Enviar no manda un campo vacío: el error nombra el
  campo, o el archivo elegido que ya no está. No bloquea editar ni guardar.
- MCP y CLI: un agente no elige ni nombra ningún archivo, y una escritura que traiga uno se
  rechaza. `send_request` y `run_collection` usan el elegido en la app; sin él dicen qué campo
  falta. Ninguna herramienta contesta la ruta.
- Sin app (CI), la persona lo nombra: `mandor run --file <campo>=<ruta>` (repetible) y
  `--body-file <ruta>`. No están en el MCP. Un campo, o un cuerpo binario, que ningún request de la
  corrida tiene es error de uso, con los nombres de los campos de archivo que sí hay.
- Un workspace anterior con una ruta escrita (`value` o `file`) se lee y se envía mientras el archivo
  esté dentro del repo; nada la escribe de nuevo y elegir otro la quita.
- Importar (Postman, Bruno, Insomnia, HAR, curl, o un `.mandor.yaml` con rutas viejas) deja el campo
  sin archivo, y su fila dice cuál había. Exportar, en cualquier formato, escribe el campo sin ruta.
  Un cuerpo binario sin ruta vieja no escribe `file`, ni en disco ni en el `.mandor.yaml`.

Un archivo de más de 1 MiB se lee mientras sale: ni main ni la CLI lo tienen entero en memoria.
Se lee otra vez cada vez que hace falta (una redirección 307 o 308, la respuesta a Digest, la
firma AWS, que calcula antes su hash). Si cambia o desaparece entre medias, el envío acaba en un
error con su nombre y el servidor no recibe un body completo. El historial lo relee para guardar
su copia, y si ya no es el mismo la entrada queda sin body. La consola y `send_request` enseñan
de un form-data así lo escrito y las cabeceras de cada parte, no esos archivos; de un body
binario, `send_request` dice solo su tamaño.

Tres trampas que no se unifican: el ack de Socket.IO es un par enlazado en la actividad, no un
request; la suscripción GraphQL es transporte de Realtime; gRPC se reparte por lo que queda abierto:
unary y streaming del servidor en Request, client y bidireccional en Realtime.

En Realtime toda conexión abre vacía y vuelve a quedar vacía al cerrar lo montado. El transporte
decide qué monta: cada tipo de item lo sirve uno solo. `message` sale por WebSocket, `socketio` por
Socket.IO, `grpc-message` por gRPC y `operation` por GraphQL, que además deja escribir una suelta; cada uno lleva en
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
Socket.IO, o un ajuste que viaja al abrir: protocolo, límites, certificado, keepalive o
reintentos, también los que pone la app por defecto), dice
«configuración anterior» y su tooltip nombra qué cambió, sin valores. La ventana compara
plantillas, no valores: lo que se marcó contra lo que dice el documento hoy, sin resolver
variables, así que un secreto no se pinta. Editar no reconecta y el envío no se bloquea: sale por
el socket que está abierto. Con el socket conectando o reconectando el botón de reconectar se
ofrece igual: la píldora dice el estado real del socket y el botón, el cambio.

Cada intento de reconexión abre como la primera vez: antes de marcar, main vuelve a resolver
variables, auth, proxy y certificados a partir de lo que la ventana envió al conectar (nunca de lo
que haya a medio editar), con las mismas reglas de secretos, renueva un token vencido y ejecuta
otra vez `onBeforeConnect`, cuyo relato sale en la actividad. El estado sigue en «reconectando»
mientras tanto, con el plazo del saludo; cerrar, abrir otra vez o soltar el gestor corta la
resolución, y «Reintentar ahora» la corta y empieza otra. Un token que no se puede renovar, un
script que falla o un plazo vencido cuentan como intento fallido con su motivo. Una reconexión
nunca abre el navegador: iniciar sesión solo lo hace una persona al conectar. Server-Sent Events
conserva `Last-Event-ID` y su espera mínima.

Al despertar el equipo y al volver la red, Realtime comprueba en el momento cada conexión abierta
con lo que su protocolo tiene (ping de WebSocket, `PINGREQ` de MQTT, latido de STOMP, `ping` de
GraphQL, ping de Engine.IO, ping de HTTP/2 en gRPC), también con el keepalive apagado: si no contesta en el plazo del
pong, cae como cualquier corte y reconecta. La que esperaba su próximo intento lo hace ya, sin
gastar uno de los que quedan. A una conexión sana no le aparece ninguna fila ni cambio de estado.
Server-Sent Events y Socket.IO 4 por long-polling no tienen con qué preguntar: se enteran como
antes.

Al cerrar la app (o soltar una conexión sin pasar por «Desconectar») cada conexión abierta se
despide antes de cortar, sin demorar el cierre: marco 1001 en WebSocket, `connection_terminate`
en el protocolo GraphQL antiguo, `DISCONNECT` en STOMP y en MQTT, `disconnect` en Socket.IO; en gRPC cancela las llamadas vivas.

Lo mismo pasa si la ventana se recarga o su proceso cae: la página nueva no sabe de esos sockets, así
que main los cierra. Y si otro borra el archivo de una conexión abierta, se desconecta, se detiene su
grabación y su pestaña dice que ya no existe.

Un saludo de WebSocket que falla sin rechazo HTTP dice por qué, también en GraphQL, STOMP, MQTT y
`test_connection`: el subprotocolo no coincide (con lo pedido y lo respondido) o la respuesta no es
de WebSocket. Un fallo sin nombre propio muestra las palabras de la librería. Un corte antes de abrir
tiene nombre en cualquier transporte: en pleno saludo TLS dice que ese puerto puede no usar TLS, y
si no, que el otro lado cerró la conexión.

Un rechazo de credenciales sobre una conexión abierta (GraphQL 4401, `DISCONNECT` 135 de MQTT 5)
puede ser un token vencido: vuelve una vez con el saludo renovado. Si la vuelven a rechazar antes de
asentarse (5 s abierta), se acabó. En la primera apertura es definitivo, como los demás cierres
definitivos de cada protocolo.

Un proxy con una dirección ilegible o de un esquema que ningún proxy habla acaba el intento con su
razón, al conectar y al volver.

En Realtime, un payload escrito como JSON sale por Socket.IO como el valor que escribe (objeto,
lista, número o `null`), igual que lo manda cualquier cliente de Socket.IO; uno de tipo texto sale
como texto, y uno de JSON que no se lee como JSON sale como el texto que es. La actividad guarda lo
escrito.

Un mensaje de tipo binario sale como marco binario en WebSocket y como argumento binario en
Socket.IO. Se elige cómo está escrito, con un selector junto al del tipo: texto (se envía en UTF-8,
el de fábrica), Base64 (admite saltos y el alfabeto de URL) o hexadecimal (admite espacios y
saltos). Las variables se resuelven antes de leer los bytes. Lo que no se puede leer no se envía:
una línea bajo el editor lo dice mientras se escribe, sin bloquearlo, y el envío responde con el
motivo. El archivo guarda `binaryEncoding` solo en un mensaje binario que no sea texto. La
actividad muestra lo enviado como binario, con su peso, y un secreto dentro de esos bytes se tapa
igual que en un texto. Los scripts, la grabación, la CLI y el MCP tratan el envío igual. Exportar la
actividad escribe cada mensaje con la misma línea que la grabación, entero; lo demás (una caída, un
error, un script) lleva su `kind`.

Cada línea de la actividad de Realtime son cuatro columnas: marca, detalle en una línea, peso y
hora; el nombre del evento, la duración y «tardía» los dicen el tooltip y la banda del detalle. El
color de la marca dice solo qué es la línea: violeta lo recibido, azul lo enviado y su respuesta,
verde la conexión abierta, rojo lo que falló y gris lo demás, desconectar incluido.

Lo que llega por Socket.IO llega entero: un evento sin argumentos aparece como «sin datos», uno con
varios muestra la lista como JSON (los bytes de cada uno, por su tamaño) y dice cuántos eran, y el
callback con el que un servidor pide respuesta no cuenta como dato. Los números se ven como los
escribió el servidor (un entero largo, los ceros de un decimal, un exponente), en eventos y en
respuestas; los scripts y el schema leen su valor. Un ACK que el servidor llama
sin datos confirma la espera. Si lo llama después de que venciera, la respuesta se enlaza con su
envío por los últimos 64 plazos vencidos que la conexión recuerda, lleva el tiempo real y se marca
«tardía»; la fila de «sin respuesta» no se toca, porque la actividad es un registro y no un
estado. Si la conexión se corta antes, o se cierra o se abre otra vez con la espera en curso, se
cierra como «Resultado desconocido», nunca como
vencida. Un mensaje que no llegó a salir antes del corte lo dice en su propia línea («No se envió»)
y conserva su contenido en el detalle; vale en WebSocket, Socket.IO y marcos escritos a mano de
GraphQL. El límite es el sistema operativo: lo que ya aceptó, aunque el servidor no llegue a leerlo,
cuenta como enviado, y por polling cuenta desde que la petición sale. Ninguna de esas líneas suma en
el conteo ni corre `onMessage`. Socket.IO no tiene latido propio que ajustar: el protocolo lo negocia con el servidor, y
el diálogo de ajustes no ofrece keepalive para esa conexión (lo que ya había guardado se conserva). Sí
ofrece verificar el certificado del servidor (`socketio.verifyCertificate`), como WebSocket, con su
valor por defecto en los ajustes de la app.
El límite de tamaño de mensaje es por evento y corta también por polling.
Todo nombre que escriba el servidor llega, también un número o uno vacío. Los que Socket.IO se
reserva (`connect`, `disconnect` y los demás de cada versión) no se envían, y el error lo dice.
Cancelar un intento de conexión con el motor ya abierto se despide del servidor antes de cortar
sus líneas (hasta 2 s); sin motor abierto se cortan al momento.

Una conexión Server-Sent Events (`sse`, direcciones `http`/`https`) solo recibe: no monta ningún
item, y su panel no tiene mitad de mensaje, la actividad ocupa todo el ancho. Lo montado en otro
transporte se conserva. La línea de un evento dice delante su nombre solo si el servidor le puso
uno; el detalle dice nombre, `id` y peso, y buscar encuentra por los dos. Al volver, la conexión
manda `Last-Event-ID` y la línea «Conectada» dice después de qué evento sigue, solo cuando se
envió. El `retry:` del servidor es la espera mínima, y el número del intento dice la espera real.
Sus ajustes son los que el motor usa: tamaño máximo de un evento y certificado (grupo `sse`; sin
valor propio, los de WebSocket de la app), espera del saludo, codificar URL, Auth, Params,
Headers, Reintento, Keepalive (solo el intervalo del sondeo de la línea: no hay respuesta que
esperar y el silencio no corta) y Scripts. Un 204, una respuesta que no es `text/event-stream`, un
401, una redirección y un corte dicen cada uno su frase. En la CLI, `test_connection` espera
eventos por nombre (`waitFor.event`) o por número y juzga cada uno: el de nombre contra el
mensaje de Socket.IO de ese evento, como en la app; el que no lo tiene, contra los mensajes que
manda el servidor. Pedirle que envíe se rechaza antes de marcar. Comprimido o no, lo que llegó se
enseña antes de decir el corte, también los eventos que venían junto con él. Un stream que no viene
en la compresión que nombra, o que nombra una que Mandor no deshace, dice que la respuesta no se
puede leer; uno cortado antes del final de su compresión es un corte como otro. Un evento mayor
que el límite termina la conexión sin reintento y dice por qué: pedido otra vez desde el mismo
`id`, volvería a llegar. Los headers de la conexión que Request no envía (`Expect`, `Keep-Alive`,
`Transfer-Encoding`, `Upgrade`) tampoco salen aquí, ni un `Content-Length`: no hay cuerpo.

Una conexión MQTT (`mqtt`, direcciones `mqtt`/`mqtts`/`ws`/`wss`) habla MQTT 5, o 3.1.1 si se elige.
El mensaje es un item `mqtt`: el topic se escribe donde Socket.IO escribe el evento y admite
`{{var}}`; vacío o con `+` o `#` no se envía, y se dice al enviar. QoS y retain van en la barra
del editor; las propiedades de MQTT 5 (content type, response topic, datos de correlación,
caducidad, user properties), en los ajustes del mensaje, y con 3.1.1 se guardan sin enviarse. La
línea de lo enviado dice lo que el broker confirmó. La conexión guarda sus suscripciones (filtro,
QoS, color opcional, encendida o no, y las opciones de MQTT 5): las encendidas se piden al
conectar, un cambio llega al momento a una conexión abierta, y una línea encima de la actividad
las enseña; pulsar un filtro deja solo sus mensajes. Lo recibido dice su topic y si venía retenido
o reentregado, se busca por topic, y desde un retenido se borra en el broker (un publish retenido
vacío). Ajustes: versión, client id (vacío: uno nuevo cada vez), clean start, expiración de
sesión, keepalive, ALPN, tamaño máximo de un mensaje, last will, certificado, Auth (usuario y
contraseña), user properties, Reintento y Scripts; headers y params solo viajan por `ws`/`wss`, y
sus secciones solo se ven entonces o si ya había algo escrito. Cerrar, salir de la app o reabrir se despide del broker: el will solo se publica si la conexión
cae. Un rechazo de credenciales o una sesión tomada por otro cliente no se reintentan, y la línea
dice por qué. En la CLI y el MCP, `test_connection` suscribe, publica, espera por topic y juzga
cada mensaje contra el contrato del de su topic.

Una conexión STOMP (`stomp`, direcciones `stomp`/`stomps`/`ws`/`wss`) negocia 1.2, 1.1 o 1.0, o
habla la que se elija. El mensaje es un item `stomp`: el destination se escribe donde MQTT escribe
el topic y admite `{{var}}`; sus headers van en la tabla de siempre, el content type sale del tipo
del payload si ningún header lo dice, y «Pedir receipt», en la barra del editor, viene marcado. La
línea de lo enviado dice que el broker lo confirmó solo con su `RECEIPT`. La conexión guarda sus
suscripciones (destination, `ack` `auto`, `client` o `client-individual`, headers, color opcional,
encendida o no), con la misma línea encima de la actividad que MQTT; un destination puede ser un
patrón del broker, y el color y el filtro de lo recibido van por la suscripción que lo trajo. Con
ack manual, cada fila recibida ofrece confirmar o rechazar mientras la conexión y su suscripción
sigan vivas, y en la fila queda lo que se hizo: confirmado por el broker solo con su `RECEIPT`, o
enviado sin respuesta. Un `ERROR` del broker se ve con su mensaje y su cuerpo y cierra la conexión.
Ajustes: versión, virtual host, «Headers», que son los del `CONNECT` (el token que lee Spring, el `client-id` de
ActiveMQ; uno con el nombre de los nuestros ocupa su sitio), latidos de salida y de entrada, espera del saludo, certificado,
tamaño máximo, Auth (usuario y contraseña, que viajan como `login` y `passcode`), Reintento y
Scripts; los del handshake de WebSocket y los params solo viajan por `ws`/`wss`. Una URL de SockJS no se cambia: el fallo dice
que la de WebSocket termina en `/websocket`. En la CLI y el MCP, `test_connection` se suscribe,
envía, espera por destination y juzga cada mensaje contra el contrato del de su destination; no
contesta ack ni nack. Mandor no abre transacciones de STOMP.

Una suscripción se anota al leer la respuesta del broker, antes que los mensajes que lleguen pegados a
ella.

En la actividad, lo que un broker rechaza (un publish, una suscripción, su baja o lo que conteste un
`ERROR`) lleva la marca roja de los fallos. En un panel angosto ceden el topic y lo que se dijo del
mensaje, no el payload; el detalle lo dice entero. Lo último que un servidor manda se lista antes de
la desconexión.

Una conexión gRPC (`grpc`, direcciones `grpc`/`grpcs`; sin TLS salvo `grpcs`) abre un canal HTTP/2 y cada llamada va por él. El contrato es la definición
elegida (`grpc-definitions/`, la misma de Request) o, sin ninguna, lo que el servidor dice por
reflection. El mensaje es un item `grpc-message` con su método y el payload en JSON. Unary y
streaming del servidor: cada envío es una llamada. Client streaming y bidireccional: «Empezar
llamada» la abre, cada envío va en ella, «Terminar envío» cierra el lado propio y «Cancelar
llamada» la corta; puede haber varias vivas a la vez. Cada llamada empezada acaba en una sola
línea, con el código, el nombre, las palabras del servidor y quién puso el estado; lo que no salió
no se escribe como enviado y, si la conexión cae, la llamada se da por perdida y no se repite. La
metadata de la conexión viaja en cada llamada. Ajustes: authority, deadline,
keepalive, valores por defecto, tope de recepción, certificado, espera del saludo, Auth, Metadata,
Reintento y Scripts; `onMessage` solo ve mensajes, y `socket.send` avisa de que no envía ninguna
llamada. En la CLI y el MCP, `test_connection` llama una vez por mensaje en unary y streaming del
servidor; los mensajes de un método con streaming del cliente comparten llamada y su envío termina
tras el último (bidireccional con `waitFor`: sigue abierta hasta cumplirlo o 2 s de silencio).
`waitFor.messages` cuenta lo que contesta el servidor, lo que siga vivo se cancela después de juzgar
y los fallos propios son `call` (cortada o vencida aquí), `ack` (un método que no contesta en
stream y nunca acaba) y, con `strict`, `status`.

Una conexión MQTT, STOMP o gRPC sin ningún mensaje abierto ofrece «Escribir un mensaje»: uno suelto,
sin archivo, con su topic, destination o método, que vuelve al reabrir la app.

Cada fallo tiene un código, y el código elige la frase traducida; el detalle (la línea y la
columna de un error de sintaxis) viaja como mensaje. Un GraphQL que no sale dice si fue por las
variables, por la sintaxis o por una suscripción por HTTP. Una dirección que el tipo de conexión
no admite dice qué esquemas valen, y una que no se lee como URL pide arreglarla. Un envío que
escribió y se cortó (cierre o timeout total) dice que el servidor pudo aplicar el cambio solo si
pudo: un método fuera de GET, HEAD, OPTIONS y QUERY, o una mutación GraphQL; uno que no llegó a salir no
lo dice. Nada se bloquea: el error aparece al intentar.

Cuando el servidor contesta algo, la línea del fallo y su detalle en Realtime lo enseñan tal como
vino, con los secretos tapados: el estado, las cabeceras (con `Location` en un 3xx) y el cuerpo,
hasta 8 KiB, de un handshake rechazado, también a través de un proxy o por polling; el mensaje y el
`data` con que Socket.IO rechaza un namespace; y la regla que rompió un marco. Una respuesta que no
es Socket.IO se dice como tal, y un paquete ilegible con la conexión ya abierta la cierra diciendo
por qué, igual en v2 y en v4. Por polling, una redirección no se sigue: las credenciales no van a
otra dirección, y la conexión dice que el servidor redirige. Un servidor de GraphQL del protocolo
antiguo que contesta `connection_error` acaba el intento con sus palabras, y un broker MQTT que
cuelga sin contestar al `CONNECT` lo dice así. Un header o un subprotocolo con caracteres que no
caben se nombra antes de marcar, y el `#fragmento` de la URL se escribe y no viaja.
`test_connection` responde lo mismo en el `message` de su error.

## gRPC en Request

Unary y streaming del servidor son un request de Request, de tipo propio (`kind: grpc`). Client
streaming y bidireccional no se envían desde Request: el selector los enseña, dice que se abren en
Mandor Realtime y enviarlos no finge nada. El reparto entre las apps es por lo que queda abierto.

- La dirección admite `host:puerto` a secas; va sin TLS salvo que diga `grpcs://` o `https://`.
- La barra: dirección, selector de método con búsqueda (por servicio, con su tipo; pinta hasta 100 y
  dice cuántos faltan) y Enviar. Secciones: Mensaje (JSON con ejemplo desde el tipo, sugerencias y
  errores en su sitio), Metadata, Auth, Scripts y Ajustes (certificado, versiones y cifrados TLS como
  en HTTP, authority, deadline, espera de conexión, tope de recepción, valores por defecto, keepalive).
- El contrato es una definición del workspace (`grpc-definitions/`): los textos de los `.proto`,
  nunca una ruta. Se añade con archivos o una carpeta; varios requests la comparten y se administra
  desde el selector. Sin definición, o al elegir el servidor, se pregunta por reflection en cada
  envío; lo que dice la reflection no se guarda como definición.
- Reemplazar una definición no destruye: si falla queda la última buena, y un método que ya no está
  se conserva en el request y se dice en el selector.
- La respuesta usa el panel de siempre: el mensaje en el visor (varios en un unary mal hecho, como
  lista), estado con código y nombre (`5 NOT_FOUND`), metadata y trailers donde van los headers, y
  el streaming en la lista en vivo de Server-Sent Events, con Cancelar. El estado que puso el
  servidor se distingue del que pone Mandor (sin conexión, deadline, cancelado, respuesta que no es
  gRPC). Un int64 llega como texto.
- Variables en dirección, metadata y mensaje; secretos, proxy y certificados como en HTTP. La firma
  de un request (AWS, Digest…) no se aplica a gRPC.
- CLI y MCP: `run` y `send_request` lo ejecutan, un estado distinto de OK falla una corrida
  estricta, y un agente crea, edita y lee el request y su definición.
- `grpcurl`: pegarlo en la dirección o en el importador abre un request gRPC, y «Código» lo copia
  como `grpcurl`, que pregunta los mensajes al servidor por reflection.
- Intercambio: entra y sale por OpenCollection e Insomnia v5, entra por `.bru` e Insomnia v4, y
  viaja en el archivo de Mandor con sus definiciones. Postman v2.1 y OpenAPI no lo escriben y lo
  dicen.

## Historial de Request

Cada envío que sale queda en `.mandor/history/<workspace>/`, un archivo por envío, resuelto como
salió. Donde llevaba el valor de una variable secreta, dice `{{nombre}}`; lo que no se puede
nombrar queda tapado.

Es una pestaña por workspace, sin título. Arriba, «Filtrar» (método, URL con su host, estado y
nombre del request), un desplegable (todos, con error o los de un request, con búsqueda si pasan de
diez) y el menú «⋯»: cuánto se guarda y vaciar. Una línea por envío bajo el rótulo de su día:
método, ruta con su query, estado y hora; host, duración y tamaño van en el tooltip, y sin
respuesta dice «Error». Un stream que la persona detuvo es la respuesta que llegó, con su estado. La lista es virtual y llega por tramos de 200, los nuevos primero, hasta
estar entera: el filtro busca en todos. Con envíos elegidos, la banda dice cuántos y ofrece
comparar (con dos), borrar y quitar la selección, que también hace Escape.

El envío enseña una cabecera (método, URL, estado, tiempo, tamaño, cuándo y entorno) y debajo dos
tarjetas: Request (params, headers y body; en GraphQL, query y variables) y Response (body, cookies
y headers; sin respuesta, el motivo y lo que llegó). Los divisores se arrastran y recuerdan su
sitio, y la sección elegida se conserva de un envío a otro.

«Abrir como request» abre lo enviado como request sin guardar, sin las cabeceras que pone Mandor.
Lo arma main: un secreto vuelve como su variable y nunca como valor. Un body que era archivo o no
es texto no viaja, y la consola lo dice.

**Retención.** Los límites de Configuración (envíos, días y espacio de bodies) se aplican tras cada
envío y también al arrancar, al cambiarlos y al abrir un origen, a todos sus workspaces y en
segundo plano: bajar un límite borra enseguida. La limpieza de fondo no corre hasta que la ventana
dice los límites de la persona, y no borra un body que un envío en curso usa. La lista abierta
suelta lo que se fue.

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
  docs/docs.yaml                   orden
  docs/<id>.md
  docs/<id>/folder.yaml            carpeta de documentos: nombre y orden
  docs/<id>/<id>.md
  models/models.yaml               orden
  models/<Nombre>.model.yaml       modelo: su JSON Schema, como texto, y su descripción
  models/<Nombre>.response.yaml    respuesta compartida (Request)
  models/<id>/folder.yaml          carpeta de modelos: nombre y orden
  models/<id>/<Nombre>.model.yaml
  graphql-schemas/<id>.yaml        esquema guardado: su nombre; el SDL, tal cual llegó, en <id>.graphql
.mandor/                           privado: historial, cookies, sesión, referencias de secretos
```

- **Ids opacos**: `newId()` de `@mandor/schema`, 12 caracteres, acuñado solo por main y por una
  importación. Renombrar reescribe `name` o `title`; el archivo no se mueve. Una carpeta se
  ordena entre sus hermanas y entra en otra, como un item; en el primer nivel pasa a colección. Lo
  que se mueve, aquí o fuera (un agente, la CLI, otro equipo), se lleva su pestaña, su respuesta y lo
  que no se ha guardado. La interfaz nunca
  pinta ruta, segmento ni id.
- **Documentos**: carpetas anidadas y orden a mano en cada nivel, guardado y fusionado como el de las
  colecciones. Sin orden guardado se leen por título; con orden, lo nuevo va al final. Un workspace
  plano se lee igual y no se reescribe. El documento se identifica por el nombre de su archivo, único
  entre carpetas: moverlo o renombrar su carpeta no rompe enlaces, pestañas ni sesión. Las dos apps
  usan el árbol del lateral de las colecciones (`shell`): arrastre, teclado y menú. Borrar una carpeta
  confirma y dice qué hay dentro; un documento cambiado en otro equipo se conserva. Si dos carpetas
  acaban con el mismo nombre de archivo (a mano o por una fusión), el documento es el de arriba o, si
  ninguno lo está, el de la primera carpeta por id; el otro sale en el árbol con un aviso, no se abre,
  no se exporta y solo se puede borrar o mover.
- **Modelos**: un JSON Schema con nombre del workspace. Cualquier schema de ese workspace (body,
  header, parámetro, ejemplo, mensaje u otro modelo, ciclos incluidos) lo llama con
  `{"$ref": "Nombre"}`; `#/$defs/…` sigue siendo del propio schema. El nombre es único en el
  workspace (letras, dígitos, `.`, `_` y `-`, sin punto inicial); carpetas y orden como los
  documentos, y moverlo no rompe ninguna llamada. Renombrar reescribe cada schema que lo llama en
  un solo cambio y nombra los scripts que aún escriben el nombre anterior. Uno en uso se borra
  igual y se dice dónde se usa. Un nombre que ningún modelo tiene se avisa, con el parecido; nada
  se bloquea, y lo que ese `$ref` diría no se juzga. Al escribir, cada schema responde solo por lo
  que él mismo escribe: sus errores con la ruta en su texto, los nombres que no existen y los
  modelos que llama y no sirven para juzgar; un bucle de referencias que no avanza en el valor se
  dice en los que lo forman. Al enviar o correr cuenta todo lo que alcanza. Las dos apps los listan, leen, editan, mueven,
  renombran, borran y deshacen por el puente.
  La pestaña de un modelo lista sus usos: un clic abre lo que lo usa en el primer sitio que lo
  llama, con el cursor en el `$ref` (body, respuesta propia o compartida, parámetro o cabecera, script,
  mensaje, conexión u otro modelo); con varios sitios, cada uno se pulsa aparte. Alt, Ctrl o Cmd
  con el clic abren al lado. El sitio se busca en el texto que hay al llegar y se pide una sola
  vez, sin guardarlo en la sesión; si ya no está, se abre la cosa sin aviso.
  Lo que dice un modelo se lee dentro del editor que lo llama, en las dos apps y en todo editor de
  JSON Schema: bajo `{"$ref": "Nombre"}`, dentro de las llaves que lo llaman, en los colores del
  tema al 82 %, sin números de línea y con una línea vertical. Una flecha en la línea donde se abre
  el objeto lo abre y lo cierra, igual que los atajos de plegar en esa línea; de entrada solo está
  abierto el schema que es un `$ref` y nada más, y lo que la persona abre o cierra dura lo que la
  pestaña. Un modelo de más de 14 líneas enseña 12 y «Ver N líneas más»; un `$ref` de lo prestado es
  enlace y tiene su flecha a cualquier nivel, y nada se abre solo dentro, así que un modelo que se
  llama a sí mismo no se cuelga. El texto no cambia nunca: lo prestado no se edita, se selecciona y
  copia con el ratón, y seleccionar todo, buscar, dar formato, validar y guardar solo ven lo escrito.
  Un error del schema se marca donde está escrito, con el subrayado y el tooltip del editor, y no hay
  aviso encima: un modelo que no existe o no se puede usar, sobre su nombre; un `#/…` que no lleva a
  nada, una referencia que no avanza en el valor y un `pattern` inválido, sobre su texto. Que el body
  recibido no se haya comprobado se dice en la lista de problemas de debajo.
  Una llamada escrita en una línea se pinta abierta en tres; mientras el cursor o una selección
  están en esa línea, mientras está abierta la búsqueda o si la línea no cabe, se ve como está
  escrita y el contenido debajo, sin que nada se mueva. Un modelo que cambia (otra pestaña, un
  agente, cambios que llegan) se actualiza solo. `#/$defs/…` no se presta, y un nombre que no existe
  conserva su aviso y no tiene flecha.
- **Respuestas compartidas** (Request): una respuesta que muchos requests dan, como un `401`, se
  escribe una vez y es un componente del workspace como un modelo: `models/<Nombre>.response.yaml`,
  con sus mismas reglas de nombre (un modelo y una respuesta pueden llamarse igual), carpetas,
  orden, usos, renombrar (reescribe en el mismo cambio cada request), mover, borrar y duplicar.
  Dentro va un ejemplo sin `name` ni `request`, y su origen. El request la usa con una entrada
  `- $ref: Nombre` en `examples`, sin nada más, y desde ahí cuenta como un ejemplo suyo: veredicto
  (que dice cuál era compartida), `--strict`, CLI, MCP, documentación exportada y ventana;
  `validate` revisa su schema una vez, donde está escrito. Un nombre que ninguna respuesta tiene no
  rompe: se avisa donde se avisa de un modelo que falta. Dos personas que añaden referencias
  distintas no chocan. Las escriben el archivo, la CLI, el MCP y la ventana.
  En la ventana de Request la sección de modelos se llama «Componentes» y lista las respuestas, cada
  una con su código en color, en las mismas carpetas que los modelos; (+) ofrece Modelo, Respuesta y
  Carpeta, y borrar una carpeta cuenta las dos cosas y los sitios que las usan. Se empieza por lo que
  ya hay: «Compartir» en el menú de un ejemplo la pasa a Componentes y el request la llama en el
  mismo sitio; «Separar» le devuelve una copia suya. Un ejemplo que cambia el request no se comparte.
  Si el request no puede pasar a llamarla, la respuesta se borra; si tampoco se puede, el ejemplo
  sigue igual y se dice que quedó en Componentes.
  Bajo su request, uno compartido lleva un eslabón al final y se abre en la pestaña de la respuesta:
  el editor de un ejemplo y, al lado, los requests que la usan. Con alguna compartida, «Nuevo
  ejemplo» ofrece uno vacío o una de ellas, y cada colección y carpeta, «Añadir ejemplo a todos»,
  que deja como están los que ya la tienen y avisa de cuántos añadió, con «Deshacer»; con más de diez
  compartidas el submenú filtra al escribir. Añadir y deshacer escriben todos los requests o
  ninguno: se preparan aparte y entran por renombres con diario, como una importación, así que un
  fallo los deja como estaban y un cierre a medias se deshace al abrir el origen. Mientras escriben,
  el vigía está cerrado (vigilado, cada archivo cuesta diez veces más en Windows) y al reabrirlo
  mira el repo entero. Sin ninguna, todo se ve como sin ellas. Nada escrito se
  pierde: lo que un request guarda en un ejemplo compartido va a la respuesta y se avisa; lo que
  cambia el request lo separa y se avisa; renombrarlo renombra la respuesta en todos; duplicarlo da
  uno propio con nombre libre; quitarlo quita solo la llamada; llevarlo a otro request lo sigue
  llamando.
- **Respuesta en el panel** (Request): sale vacía hasta enviar, con su mensaje y, si el request
  tiene ejemplos, un botón «Examples» que los lee ahí mismo, uno a la vez, con un selector. Solo un
  botón abre la pestaña de un ejemplo. Tras enviar, solo lo recibido. Una cabecera de respuesta
  guarda nombre, valor y, si se escriben, descripción y schema, que la ventana muestra y edita sin
  perderlos al renombrar la fila; la forma `[nombre, valor]` se sigue leyendo. Las cabeceras que
  solo cuentan cómo viajó la respuesta (`Connection`, `Keep-Alive`, `Transfer-Encoding`,
  `Content-Length`, `Date`, `Server`…) no son diferencia con lo esperado, ni en la ventana ni en el
  contrato del CLI: hay una sola lista.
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
- Al abrir, la app vuelve donde se dejó: el origen, su workspace, las pestañas con su orden, la
  activa y los grupos, y cada pestaña en su sección, también la de una colección o carpeta. La de un
  doc vuelve en el lado en que estaba, editar o leer, y con la vista previa como se dejó.
- Lo que se abre sale en la sección que se estaba mirando: un request sin sección propia, en la
  última que la persona eligió en la tira de otro; uno ya abierto conserva la suya. Si no tiene esa
  sección, sale en la de su tipo sin olvidar la elegida; si la tiene vacía, sale en ella. Ir a un
  uso, a un error o a un resultado de búsqueda abre su sección y no cambia lo recordado. La misma
  regla, cada una con su memoria: la conexión, la ficha de mensaje, la de operación, la colección y
  la carpeta. Se guarda por origen con la sesión. La respuesta sigue abriendo en Body.
- Del lateral se guardan, por app, el orden de las secciones, los altos dados a mano y lo plegado;
  y, por workspace y por árbol, las carpetas que quedaron abiertas.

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
  del primer servidor, y la fila dice cuántos había. Salvo donde ese mismo documento ya entró entero
  y su entorno o el auth del workspace siguen ahí: vuelve a entrar como entonces, también las
  operaciones nuevas, apoyado en `{{baseUrl}}` y en el auth que hereda. La conexión de un AsyncAPI entra lista para
  abrirse: la dirección con los valores que trae el documento, y `{{nombre}}` donde no trae ninguno
  (`serverVariablesFilled` nombra unas y otras), y la primera de sus formas de autenticarse que Mandor tiene, por rellenar. Un AsyncAPI es el mismo
  de una versión a otra por su `id` o, si no lo trae, por su título, como un OpenAPI. Trae el contrato
  entero: un mensaje guardado por cada mensaje de cada operación, lo que manda el servidor marcado
  `incoming`, y los del `reply` de una operación por el lado contrario al de quien pregunta, salvo el
  que otra operación ya declara. Lo que envía el cliente se nombra y coloca primero: volver a
  importar lo que entró sin los entrantes los añade sin renombrar ni mover nada. Un mensaje sin
  ejemplo abre con una muestra de su schema, la del generador de `@mandor/validate` con semilla fija:
  cumple el schema y lo que este escribe (`const`, `default`, `examples`, `enum`) manda. Es el mismo
  de «Generar»: donde ningún valor puede cumplirlo (ramas que se contradicen, un obligatorio sin fin)
  queda a medias, y un schema que se aplica a sí mismo sobre el mismo valor da `{}`. Un parámetro
  del canal (`sala/{id}`) entra con su `default` y sin él como `{{id}}`, variable de entorno
  (`channelParametersFilled` nombra unos y otros); al exportar, un `{{id}}` de la dirección de un
  canal vuelve a `{id}` con su `parameters`; el nombre del mensaje sigue siendo el de la plantilla, para que cambiar el `default` no
  lo duplique al reimportar; las cabeceras de un mensaje se guardan y vuelven al exportar, sin mostrarse.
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
  las ramas «Servidores» y «Documentos», encima de la colección, y el archivo lleva solo lo marcado. Los
  entornos empiezan marcados, porque sin su dirección el documento no dice dónde está la API; docs
  y conexiones, no: son del workspace y nadie los pidió. La selección no se guarda: la receta que se
  repite es el comando de la CLI.
- **Auth heredada del workspace.** Exportar solo una colección deja atrás el workspace, así que la
  colección sin auth propia sale con la suya, en todos los formatos, como escrita en ella; una
  conexión que hereda, igual. Un `none` propio se queda. Una colección de mensajes no toma
  ninguna: van por su conexión. Un OpenAPI la dice además en su `security`
  de raíz, como el del workspace entero, que no cambia. La petición con una auth que OpenAPI no
  nombra (AWS) sale con `security: []`: callarlo le pediría la credencial de la raíz.
- **Carpetas de documentos.** El documento de Mandor lleva en cada doc `folder`, los títulos de sus
  carpetas de fuera adentro, y los escribe en orden de lectura; al importar, las carpetas se buscan
  por nombre o se crean, lo que ya estaba no se mueve y lo nuevo va al final en el orden del
  documento. Una carpeta vacía no viaja. OpenAPI y AsyncAPI no guardan carpetas
  (`docFoldersDropped`): los documentos salen en orden de lectura.
- **Docs en la descripción** (`docInDescription`). Cada doc es una sección de `info.description`,
  detrás de la descripción de la colección: su título como `#` y su texto debajo, con los títulos
  un nivel más abajo si alguno quedaría a la altura del suyo. Ningún texto toca al siguiente
  (`interop-core/src/markdown/`): las referencias se escriben donde se usan, las notas al pie
  llevan el número del doc y un bloque de código o un comentario sin cerrar se cierra. Un enlace o
  una imagen `mandor://` deja sus palabras y pierde la dirección. Se edita el texto por la posición
  de cada nodo: lo que nadie cambia sale como se escribió. Al importar vuelve como descripción de
  la colección, no como docs.
- **Modelos al importar** (OpenAPI y AsyncAPI). Cada schema de `components` entra una vez como
  modelo del workspace, en el orden del documento y sin carpeta, y quien lo usaba lo llama por su
  nombre (`{"$ref": "Pedido"}`): bodies, respuestas, parámetros, headers, key de Kafka, mensajes y
  otros modelos, ciclos incluidos. Un nombre que ya está con el mismo contenido, comparado como
  JSON, se reutiliza; con otro, el que llega se llama `Nombre-2` y sus referencias lo siguen,
  también entre los documentos de una tanda. Un nombre que Mandor no admite se ajusta y conserva
  sus usos. Un puntero desde fuera hacia dentro de un modelo, y lo que no es de `components`, va en
  los `$defs` del schema que lo usa. Deshacer la importación desde «Cambios» quita los que trajo y
  no los que estaban. En AsyncAPI las referencias a `components` no llegan al parser, que
  recorre cada camino, y en ese documento no corren sus reglas sobre ejemplos y valores por defecto
  de los schemas. Un payload o unos headers escritos con `schemaFormat` en JSON Schema (los de
  AsyncAPI y `application/schema+json|yaml`) se guardan como su schema, con los límites de draft-04
  como números, y salen sin `schemaFormat`; en otro lenguaje (Avro, Protobuf) van enteros, con su
  `schemaFormat` alrededor también si vienen de 2.x.
- **Ejemplos nombrados en un schema de OpenAPI.** Un `$ref` a `components/examples` en `example` o
  `examples` de un schema, a cualquier profundidad, entra como el `value` de ese ejemplo, así
  que ningún archivo sale con una referencia sin destino. El que no llega a nada se quita y no
  impide importar; un `$ref` que no apunta a `components/examples` es un dato y queda como está.
- **Reimportar modelos.** El archivo de un modelo guarda de qué documento vino y con qué nombre
  (`origin`, como un item; ni `get_model` ni el archivo de Mandor lo sacan) y sigue la regla de un
  item: se encuentra aunque se haya renombrado o movido, conserva nombre, carpeta y orden, y las
  referencias que llegan usan su nombre de ahora. Sin tocar desde la importación se actualiza donde
  está; editado queda como está, salvo «Reemplazar»; sin cambios no se escribe. El que el
  documento ya no trae se propone como baja, nunca si lo llama algo que se queda, y una baja
  elegida así queda sin hacer. Un modelo ajeno con el mismo nombre y otro contenido no se toca: el
  que llega entra como `Nombre-2`, y ese es el que se actualiza después. «Copiar» no toca los que
  hay. Renombrar un modelo no es editar a quien lo llama: el item, mensaje o modelo sin tocar
  sigue sin tocar, y el editado sigue editado.
- **Modelos al exportar.** El workspace entero lleva todos; una colección, carpeta o request, los
  que alcanza, también con `mandor export`. En OpenAPI y AsyncAPI vuelven a `components.schemas`
  con su nombre y `$ref` de verdad, sin copias; un `$ref` sin modelo sale como está escrito y no
  impide exportar. Postman, Insomnia, Bruno y HAR no escriben schemas, y los tres primeros lo
  avisan.
- **Servidores de OpenAPI.** Salen de la url de cada request, no de un nombre fijo: con lo que
  empieza (`{{baseUrl}}`, un host escrito) hay un server por cada entorno marcado que le da valor.
  Si varios comienzos conviven, `{{baseUrl}}` va en la raíz y los demás en su operación. Lo escrito
  viaja en `x-mandor-url` y vuelve igual.
- **Parámetros de OpenAPI al importar.** Entran como las filas que salen en la url: `style`,
  `explode` y el `collectionFormat` de Swagger 2 deciden si una lista repite su nombre o se une; un
  objeto da una fila por clave (`deepObject`, `f[a]`) y uno con `content` sale como JSON compacto.
  En la ruta, `label` y `matrix` se escriben como su plantilla (`.blue`, `;color=blue`, con `explode`
  `;color=blue;color=black`) y sus `.`, `;`, `=` y `,` salen sin codificar.
  Un obligatorio con `enum` y sin valor toma el primero. Un body o un ejemplo
  XML sin texto se escribe en XML desde el schema, con su `xml` y el nombre del modelo como raíz. Un body JSON cuyo schema es un
  texto entra entre comillas; `example: null` es un ejemplo. Lo que se
  genera para enviar no lleva lo `readOnly`; una respuesta generada, lo `writeOnly`. Un ejemplo
  inventado corta el modelo que ya se está pintando, y si aun así sería largo, porque unos modelos
  comparten otros nivel tras nivel, escribe cada uno entero una vez y en las demás lo que no puede
  faltarle: el body crece con los modelos, no con los caminos. El que trae el documento no se toca.
  Una cadena larga de modelos entra; la que no puede dice en qué ruta, sin desenrollarla.
- **Auth de un OpenAPI al importar.** El workspace lleva el scheme del `security` de raíz; sin él, el
  que piden más operaciones, si son al menos la mitad (empate, el pedido antes); si no, ninguno y
  cada request lleva el suyo. Uno solo declarado no es credencial de nadie: se avisa
  (`securitySchemesNotAsked`). Sin `security` de raíz, una operación que no pide nada es pública:
  `none` si el workspace que crea lleva auth; como colección en otro, si el documento declara algún
  scheme. La que pide uno que Mandor no tiene no hereda otro: `none`, con su aviso.
- **Lo que un OpenAPI dice y Mandor no guarda** (versión de `info`, segundo tipo de body o de
  respuesta, segunda seguridad, `deprecated` de un
  parámetro, descripción del body, `links`) se avisa una vez por clase, con cuántos y, hasta diez,
  cuáles: la operación y qué. Una sección de la raíz que nada lee (`webhooks`, `externalDocs`, una
  extensión) no entra y se nombra, como un server sin transporte en un AsyncAPI (Kafka); el resto sí.
  Un documento cortado o roto dice su línea, en la app y en la CLI.
- **Números grandes.** Un número con más dígitos de los que guarda un double (un id de 64 bits,
  `1e400`) entra y sale con los mismos dígitos, en bodies, ejemplos y schemas, en JSON y en YAML.
  `2.50` puede salir `2.5`, y OpenAPI lo avisa. Un AsyncAPI guarda el payload con un número así como
  texto junto a sus ejemplos.
- **Postman al importar.** Un body `raw` de html o javascript lleva la cabecera `Content-Type`
  que Postman mandaría, si el request no escribe la suya. Un OAuth 2.0 que solo trae el token
  entra como lo que se envía: bearer, cabecera con su prefijo o parámetro. Con direcciones, el
  prefijo y el lugar del token no se guardan, y se avisa.
- **Query escrita en la url.** Al exportar a Postman y Bruno sus pares van también entre las
  filas, delante, así vuelven todos y en su orden. En OpenAPI salen como parámetros obligatorios.
- **Lo que un OpenAPI no puede decir** se avisa en el diálogo y en la CLI: el interruptor de las
  filas, `Accept` y `Authorization`, las credenciales de un auth, lo que un campo de formulario dice
  de sí, los nombres repetidos que no van juntos y un número de un body JSON escrito de otro modo.
- **HAR al importar.** Manda el texto del body: un formulario se lee de él y `params` solo si no
  lo hay. Un multipart sin `params`, como lo escribe Firefox, lee sus partes del texto.
- **Variables: se dejan o se interpretan.** `keep`, de fábrica, escribe cada variable como la norma
  la nombra (`{var}`) con su valor por `default`; `resolve` escribe el valor del entorno elegido. En
  los dos, una secreta, apagada o sin definir queda por su nombre y el resumen la dice, igual que una
  dinámica (`{{$uuid}}`), que solo tiene valor al enviar. `resolve` alcanza también guías y
  descripciones; una `{{variable}}` de la ruta con fila propia en Path sigue siendo parámetro, con su
  valor de ejemplo. Una dirección de servidor no acaba en `/`. Se elige en el diálogo, con
  `mandor export --variables` y en `export_document`. Con `keep`, la CLI (stderr) y el MCP
  (`variablesInExamples`) dicen las variables que los ejemplos de un OpenAPI o AsyncAPI ya escrito
  muestran como `{{nombre}}`, y en qué operaciones o mensajes; es un aviso y sale con 0.
- **Operaciones de OpenAPI.** La descripción de una colección o carpeta va en su `tag`; cada response
  lleva, por orden, el texto escrito, lo que dicen sus ejemplos cuando todos dicen algo (cada texto
  una vez, en párrafos aparte), los nombres que alguien les puso o la frase de su estado; una
  compartida cuyo código no tiene frase de HTTP usa su nombre. `example` sale con su tipo. Un request admite `summary` y
  `operationId`; sin el primero vale su nombre, salvo que sea la ruta, y sin el segundo sale uno del
  método y la ruta, único en el documento, que al importar no se guarda. Un body que solo es JSON al
  resolver sus variables sale como texto y se dice. El archivo es JSON si se llama `.json`.
- **Contrato de OpenAPI.** Los modelos del workspace son los primeros `components/schemas`, cada
  uno con su nombre. Un modelo de título repetido, y cada `$defs`, sale una vez allí; dos distintos con un título llevan `Order` y `Order2`. Las respuestas llevan las
  cabeceras de sus ejemplos, salvo las de una sola transmisión (`Date`, `Connection`,
  `Content-Length`…), que la ventana avisa; un 204 no lleva `content`. El nombre que la app pone a un
  ejemplo no describe su respuesta. El nombre de un
  request vuelve tal como lo escribió la persona, repetido o no: viaja en `x-mandor-name` cuando el
  import no lo leería solo, y el número con que el documento distingue dos iguales no sale. Postman, Insomnia y Bruno no tienen sitio para `summary`
  ni `operationId`: el export lo avisa. El `Content-Type` del request decide el tipo del
  body, los formularios salen con schema y `required` sale si el body se envía, salvo
  `bodyRequired: false`. Las listas de la query dicen `explode`. Todo nombre de la ruta se declara. Las
  carpetas anidadas son tags `A / B`, que empiezan por la colección si hay varias, y el import las
  rehace. `auth: none` sale `security: []`. Varios schemas de un código se unen con `anyOf`. Una
  variable sin resolver cede ante el ejemplo que traiga su schema (`examples` o `example`): un
  parámetro o una cabecera no escriben ejemplo propio y un campo de un body sale con el primero. El
  campo sin ejemplo propio toma el del nivel de arriba más cercano que lo diga en su sitio (en una
  lista, el elemento de su posición o el primero), si cumple su schema. Sin
  ejemplo en el schema, el que la variable deja fuera de él no se escribe, y se avisa. La longitud
  (`minLength`, `maxLength`) se juzga sobre el texto escrito; `format`, `pattern`, `enum` y `const`
  lo dejan fuera. Con `oneOf`
  o `anyOf` cuenta la rama en la que encaja lo que no es variable. Un ejemplo idéntico a la muestra
  que se genera de su schema no se escribe, tampoco en AsyncAPI. La seguridad que comparten las
  operaciones con auth, si son al menos la mitad, va una vez en la raíz. Cada modelo que falta se nombra con quién lo llama, en OpenAPI y
  AsyncAPI: el archivo se escribe igual, la ventana lo avisa y `mandor export` sale con 1. `validate`
  de una carpeta revisa además cada ejemplo, body y payload contra su schema (aviso; error con
  `--strict`), y `update_model` responde los que dejan de cumplir.
- **Respuestas compartidas al importar y exportar.** El archivo de Mandor las lleva en
  `responses`, una vez, y los requests solo sus nombres. Una respuesta de `components/responses` de
  un OpenAPI entra como compartida con su nombre, la llame alguien o no, y cada operación que la
  llama queda con la referencia; sale como `components/responses` y `$ref`, e ida y vuelta no
  cambia nada. La que nadie llama guarda su código en `x-mandor-status` cuando no es `200`. Una
  compartida dice una sola respuesta: un componente con varios ejemplos con nombre o varios tipos
  de contenido queda escrito en cada request que lo llama, y si nadie lo llama no entra. También
  queda en su request el que una operación usa bajo otro código que la primera. Al exportar, un
  código con varias respuestas en un request se escribe entero, sin `$ref`. Los demás formatos
  reciben el ejemplo entero en cada request; AsyncAPI no las
  lleva. La descripción y el schema de una cabecera de respuesta van y vuelven, también si el
  documento los llama de `components/headers`, que vuelven escritos en su respuesta; una cabecera
  de texto sin más no guarda schema. Importar otra vez sigue la regla de los modelos.
- **Reimportar requests y conexiones.** De un request, un mensaje o una conexión se sabe parte por
  parte lo que la importación escribió: dirección y método, cada fila de query, headers y path, el
  body, auth, cada respuesta guardada, la descripción. Entra cada parte que la persona no tocó; lo
  que el documento no dice (scripts, ajustes, valores escritos, ejemplos añadidos) queda y no es
  una edición del contrato. Si los dos cambiaron la misma parte gana la persona y el informe la
  nombra. `--prune` sigue sin quitar lo editado; «Reemplazar» escribe el documento encima. Volver a
  importar el mismo documento no cambia nada, en ningún formato: lo que la importación compara es lo
  que escribe, con dos respuestas de un código como dos ejemplos (`200`, `200 (2)`).
  Un OpenAPI no sabe decir `{{x}}`: donde el valor guardado lleva una variable y el documento solo
  trae lo que ocupa su sitio (nada, o el ejemplo del schema), queda el guardado, editado o no, en
  parámetros, cabeceras, campos del body y respuestas guardadas. Un valor propio del documento entra
  como cualquier otro.
- **Conexiones en AsyncAPI.** Cada una sale como server, con el protocolo de su dirección ya resuelta
  y, sin entorno propio, uno por cada entorno que le dé valor. `x-mandor-connection` guarda la url
  escrita, su entorno, sus variables (de una secreta, solo el nombre), sus ajustes y que se eligió «Sin auth», que de otro modo volvería heredando la del workspace; headers y query
  van además en el binding `ws`, y el namespace de Socket.IO en `pathname`. Cada operación lleva
  `x-mandor-name`. Importar un documento de Mandor devuelve conexiones, entornos y mensajes, los que
  llegan incluidos, y exportarlo otra vez da el mismo documento. MQTT usa además los bindings 0.2.0
  de AsyncAPI (CONNECT y last will en el server; QoS, retain y caducidad en la operación; content
  type, response topic y correlación en el mensaje), que también se leen de un documento ajeno; lo
  que el binding no nombra (user properties, mensaje sin topic) va en `x-mandor-mqtt`, y las
  suscripciones en `x-mandor-connection`. Bruno, Insomnia y Postman no tienen MQTT: la exportación
  lo dice. No viajan credenciales, scripts,
  reconexión, plazos ni la verificación del certificado; lo dicen el diálogo, la CLI y el MCP, con
  un aviso aparte y solo para la conexión que tiene algo de eso, nombrada sin ningún valor. STOMP
  sale como `stomp` o `stomps`, cuyos bindings están vacíos: los headers, el receipt y el mensaje sin
  destination van en `x-mandor-stomp`, y sus suscripciones y ajustes en `x-mandor-connection`, así
  que solo un documento de Mandor los devuelve. Bruno, Insomnia y Postman no tienen STOMP: la
  exportación lo dice.
- **Mensajes.** Lo que un documento AsyncAPI no tiene cómo decir va en una extensión que solo lee
  Mandor: `x-mandor-transport` si el servidor del canal no deja claro el transporte, y
  `x-mandor-payload` con el texto del payload cuando como valor no sería el mismo: una variable sin
  comillas, un número que no cabe en 53 bits, `10.00`, JSON a medio escribir, y
  `x-mandor-binary-encoding` con cómo están escritos los bytes de un mensaje binario. Un payload JSON
  compacto vuelve con sangría. Dos conexiones, dos mensajes o dos schemas distintos con el mismo
  nombre salen numerados (`(2)`); el que dos mensajes comparten sale una vez, y cada `$defs` de
  payload, headers o key de Kafka, una vez en `components/schemas`. Un schema que no es JSON válido
  no sale, y la lista lo dice (`schemaUnreadable`), aquí y en OpenAPI.
- Reimportar un OpenAPI encuentra cada item por la clave que el documento le dio: su
  `operationId` si lo trae, si no `MÉTODO /ruta`. La clave viaja en el origen del item
  (`origin.key`); no entra a la huella, y un cambio de `summary`, o un item que una persona
  renombró o movió, sigue siendo ese item: se actualiza donde está, sin alta ni baja. Una clave
  solo coincide con la de su mismo documento (`sourceId`); un item sin clave, importado antes, se
  encuentra por ruta como siempre y gana la clave al reimportarse. Si dos items comparten clave
  (una copia hecha en la app) gana el de la ruta que el documento traía, si no el primero por
  ruta, y cada item responde a un solo recurso. Carpetas, entornos y conexiones no llevan clave.
  En cualquier formato, reimportar no crea la carpeta que quedaría vacía porque todo lo que el
  documento pone en ella ya está en otro sitio; la que el documento trae vacía se crea.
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
  arregla el esquema zod, no el caso. La 1.4.0 añade los modelos, con sus carpetas y su orden, y las
  respuestas compartidas; un archivo 1.3.0 se lee igual. La 1.5.0 añade los transportes `sse`,
  `mqtt`, `stomp` y `grpc`, con sus grupos de ajustes, las suscripciones de una conexión, los items
  de MQTT, STOMP y gRPC, y las definiciones gRPC en las dos apps. Una selección lleva los que alcanza, y los
  fijados, que son de cada persona, no viajan.
- Cada app tiene su e2e `mandor-round-trip`: siembra la muestra completa, la exporta desde el
  diálogo, la importa en un workspace nuevo y compara las carpetas de los dos en disco, archivo a
  archivo, con los nombres que ve el usuario en vez de los ids que cada importación acuña. Lo que
  la app exporta se compara además con la muestra misma, sin sus valores secretos, entrada por
  entrada: un campo que el escritor del disco pierde falta en los dos lados de la primera
  comparación, y en esta no.

## Variables, secretos y auth

- Precedencia, del más fuerte al más débil: `script › carpeta (la más honda primero) › entorno
activo › colección › globales del origen › dinámicas`. No hay variables de workspace.
- Dinámicas, con los nombres de Postman: `$uuid`, `$timestamp`, `$isoTimestamp` (UTC con
  milisegundos), `$randomInt`, `$randomBoolean`, `$randomHexColor`, `$randomAlphaNumeric`,
  `$randomPassword`; persona (`$randomFirstName`, `$randomLastName`, `$randomFullName`,
  `$randomUserName`, `$randomEmail`), lugar (`$randomPhoneNumber`, `$randomCity`,
  `$randomStreetAddress`, `$randomCountry`, `$randomCountryCode`, `$randomLatitude`,
  `$randomLongitude`, `$randomCurrencyCode`), empresa (`$randomCompanyName`, `$randomDomainName`,
  `$randomUrl`), `$randomJobTitle`, `$randomProductName`, `$randomPrice`, `$randomIP`,
  `$randomIPV6`, `$randomUserAgent`, `$randomDatePast`, `$randomDateFuture`, `$randomDateRecent`,
  `$randomLoremWord`, `$randomLoremSentence` y `$randomLoremParagraph`.
    - Dentro de un envío un nombre vale lo mismo en todas sus apariciones, y persona, lugar y empresa
      son una sola cada uno: el correo es de ese nombre y de esa empresa. Cada envío saca otros. Solo
      se genera lo que el texto nombra. Una variable declarada con ese nombre gana.
    - Correos, dominios y URL son de `example.com`, `.org` y `.net`; las IP, de los rangos de
      documentación; los teléfonos, de rangos reservados para ficción donde el país los tiene y
      `+1 …555-01xx` donde no. Listas propias, sin librería.
    - El autocompletado las ofrece al escribir `{{$`.
    - Postman y Bruno conocen `$uuid` como `$guid`, y así sale y entra. De Insomnia, los tags
      `uuid`, `now` y `faker` entran como su dinámica, y una variable anidada como `api.host`; al
      volver salen como estaban.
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
  Tampoco se commitea, desde la app, la CLI ni un agente, ningún otro archivo que traiga
  `variables` con una marcada secreta y con valor (una copia, un respaldo): se queda como está,
  solo en el equipo, se avisa y no detiene la sincronización.
- Auth: mismos esquemas en las dos apps; cambia dónde se aplican (conexión en Realtime; request,
  carpeta o colección en Request). OAuth con PKCE por loopback y client credentials, por la misma
  red que los envíos.
  Un `scope` o `audience` vacío no se manda. Un token que no llega dice por qué: lo que contestó
  el servidor (secretos tapados y recortado; de una página, solo el estado), a dónde redirige (no
  se sigue) o, sin respuesta, el host y el motivo, como en un envío. Un endpoint que no se
  entiende dice cuál es y qué quedó escrito, sin usuario ni clave.
- Firma AWS: S3 y `s3-outposts`, `s3-object-lambda` y `s3express` firman el nombre del objeto y
  dicen el hash del payload; en los demás la ruta se firma con las barras repetidas como una. Una fecha o un token
  de sesión escritos a mano se firman y salen una vez. Servicio y región, si no se escriben,
  salen del host.

## Orígenes

Origen = repo git que el usuario no ve. Sincronizar trae, fusiona en tres vías por valor
(`@mandor/merge`) y envía. Lo que no fusiona solo se responde en la página «Conflictos». Nunca
`push --force`. URL de origen: `https:`, `ssh:`, `file:` o forma scp, sin
host ni usuario que empiece con guion.

- «Conflictos» es una pestaña por origen, en las dos apps, con todos los archivos que esperan
  agrupados por workspace y colección, entornos, docs o conexiones. Abrirla desde una fila, el
  árbol, el aviso (uno por origen) o la barra de estado lleva a ese archivo. El archivo se lee en
  líneas por partes, no en YAML: lo que no cambió (plegado si es largo), lo que se unió solo y cada
  choque con los dos lados, quién y cuándo, y «Usar lo mío», «Usar lo de …» o «Usar los dos».
  Un archivo borrado en un lado ofrece conservarlo o eliminarlo. «Resultado» enseña lo que se
  va a escribir; «Resolver» espera a que todo esté elegido y pasa al siguiente. Una elección dada
  sobre un texto que cambió después no cuenta.
- «Usar los dos» sale solo donde caben los dos, lo mío primero. En una fila que ambos cambiaron o
  añadieron de headers, query, params de una conexión, campos de un formulario o ejemplos quedan dos
  filas con todo lo suyo, y el segundo ejemplo toma un nombre libre. No sale en variables ni path
  params, que son uno por nombre, ni en un valor suelto, ni si un lado eliminó la fila. En un texto
  sale en cada choque, salvo en la cabecera de un documento. Si los dos lados son JSON, sale solo
  donde el resultado sigue siendo JSON sin claves repetidas, con las comas puestas, y si juntarlos
  por líneas daría otra cosa se pregunta por el texto entero. Se lee como en el editor del body: un
  `{{var}}` sin comillas es un valor, y pasan los comentarios y la coma tras la última entrada. Con
  un lado a medias se trata como texto. Revisarlo tiene un tope: un texto de varios MB con varios
  choques, o con más de 500, se pregunta entero. Un secreto se nombra en los dos lados y su valor no
  llega a la ventana. La barra de estado dice que hay conflictos aunque el origen no sincronice.
  Un archivo que no se pudo leer lo dice y deja reintentar.
- Los commits de Mandor no se firman ni corren hooks, sea cual sea la configuración de git de la
  persona.
- El origen activo se guarda en los datos de cada app (`active-origin.json`) cuando el cambio sale
  bien, y al arrancar se abre directamente, sin pasar por `Local` y sin red, con la copia que hay. Si
  ya no está en la lista, no tiene copia o ese archivo no se puede leer, arranca en `Local` y avisa.
  Quitar el origen activo lo olvida. `Local` se asegura y registra en cada arranque igual.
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
  guardar, exportar y sincronizar esperan ese turno. Una carpeta que llega entera cuenta como todos
  sus archivos, aunque Windows y macOS solo nombren la carpeta. Si el sistema pierde avisos en una ráfaga, la
  app repasa el repo entero contra su historial en cuanto se calma.
- La app, la CLI y el MCP escriben en el mismo repo y no se pisan: lo que se contestó como guardado
  está en el archivo, y quien llegó tarde recibe que cambió desde que lo leyó. Lo que lee antes de
  escribir (guardar, crear, mover, borrar, colocar un import, el commit, la sincronización) toma el
  turno del repo, también entre procesos: `.mandor/write.lock`, que ni git ni el vigía ven. Quien
  espera deja su aviso y entra antes de que el que lo tiene repita. El archivo dice quién lo tiene:
  el de un proceso de esta máquina que ya no corre se recoge al momento; el de uno que corre se
  respeta aunque pase un rato sin renovarlo, ocupado o recién despierta la máquina, hasta 60 s; el
  de otra máquina, a los 5 s sin renovar. Quien aun así lo pierde no toca el turno ajeno y lo deja
  en el registro. Un disco que no deja crear ese archivo escribe sin él. Quien además
  encuentra el índice de git tomado espera y reintenta, quien pierde la carrera de un commit lo
  repite, y lo que git no dejó guardar a la CLI entra con su siguiente escritura. La lista de orígenes
  se escribe por turnos entre procesos. Dos que añaden a la vez el mismo origen dejan uno.
- Una llamada de red sin un byte durante 60 s se abandona, también en el ayudante http de git y en
  ssh, salvo que la persona tenga su propio comando de ssh. Un https que no termina de negociarse
  espera el límite de curl.
- Un commit que git rechaza se reintenta solo a los 2, 10 y 30 s; después espera al siguiente
  flush. Tras un fallo de sincronización, los commits y el intervalo no acortan la espera del
  reintento; el foco de la ventana sí.
- La historia de un origen se lee por tramos, sin cargarla entera en memoria. El título de un
  cambio sale de lo que cambió, no del mensaje guardado, así que vale para lo hecho fuera de la app:
  con varias clases cuenta las dos de más peso y «y N más».
  Volver atrás es siempre un cambio nuevo encima. Lo eliminado vuelve con su carpeta o colección y
  a su sitio en el orden; lo que hoy ocupa su lugar o su nombre no se pisa: se dice y, para el
  nombre, se ofrece traerlo con otro. Revertir un archivo editado después une los dos textos y, si
  chocan, no escribe nada. Tampoco se revierte la creación de un workspace, colección o carpeta que
  hoy tiene dentro algo que ese cambio no creó. Un valor secreto nunca sale de la historia, sea
  cual sea el archivo: una copia de un entorno hecha a mano se enseña y vuelve sin él, y si no se
  le puede quitar no se enseña ni vuelve. El guardado en la máquina sigue con su entorno al
  restaurarlo. Lo privado de un workspace borrado (cookies, caché de GraphQL, historial de envíos,
  permisos de scripts) no vuelve. De una copia que no se puede devolver sin su secreto, el resto
  vuelve y el resultado la nombra, en la app, el MCP y la CLI.
- Los archivos que el origen guarda sobre sí mismo (su manifiesto y los de git) no son un cambio de
  la historia ni se revierten: la creación del origen no se lista.
- La página «Cambios» (pestaña, las dos apps) se abre con «Ver cambios» del menú de un origen o con
  el botón «Cambios» de Workspaces. A la izquierda la línea de tiempo por días (título, autor, hora,
  marca de sin sincronizar), filtro de texto y Todos / Eliminados / Míos, y cuántos faltan por
  sincronizar; arriba título, quién, cuándo, id corto, archivos, `+N −M` y «Restaurar todo» o
  «Revertir todo»; en medio las cosas agrupadas por workspace y colección con su marca; a la derecha
  la diferencia, por partes (Visual) o como texto (Texto), con «Restaurar» o «Revertir» por cosa.
  Bajo 576 px las cosas pasan encima de la diferencia. Las listas son virtuales, la historia llega de
  100 en 100 y al releerse da al menos tantas como ya había, en memoria hay una sola lista,
  un detalle y una diferencia, que se conservan al cambiar de pestaña (al volver la página sale entera y
  relee por detrás) y se sueltan al cerrarla o al mirar otro origen. Encima de la lista va el nombre del
  origen. Lo que tarda en leerse enseña la figura de lo que viene, pieza por pieza. Una lectura en curso siempre se muestra: lo que se
  guarde mientras tanto pide otra después, una por segundo como mucho. Lo que se restaura
  se marca al momento; si falla, se desmarca y dice por qué. La lista se vuelve a leer cuando la app
  guarda un cambio y cuando la sincronización trae o envía algo.
- Eliminar un workspace, colección, carpeta, item, entorno, doc o conexión avisa con «Deshacer».
  Vaciar un origen quita sus workspaces y sus variables globales (`globals.yaml` es del origen), pide
  un clic y se restaura de la historia, sin los valores secretos; quitarlo de la lista pide el nombre y
  dice cuántos cambios sin sincronizar se pierden.
- El agente (`list_changes`, `get_change`, `restore_change`, `empty_origin`, `remove_origin`) lee la
  historia y vuelve atrás igual. Vaciar pide el nombre exacto otra vez; quitar se niega con `Local`,
  con el origen abierto en la app, con cambios sin sincronizar y con conflictos abiertos.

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
- Headers y query: `get`, `has`, `forEach`, `for of` y `toObject`; se imprimen y pasan a JSON como
  ese objeto, con la lista de valores en un nombre repetido. `mandor.test` admite `done`, y
  `sendRequest`, un callback `(error, response)`, como Postman.
- `console`: además de `log`, `info`, `warn` y `error`, los nombres de un navegador (`debug`,
  `table`, `group`, `count`, `time`, `assert`, `trace`…); ninguno tumba el script. Dentro de un
  objeto se ven `undefined`, funciones, símbolos y el nombre y mensaje de un error.
- Un rechazo que nadie espera, también el de una función `async`, sale en la consola como error
  con el script y la línea, sin hacer fallar la corrida. Para verlo, el guest recibe el script con
  cada función `async` vigilada, sin mover líneas (`watch-async.ts`).
- `mandor.crypto`: `hash` y `hmac` (md5, sha1, sha256, sha384, sha512) con `node:crypto` en el
  worker, fuera de QuickJS. El texto que se firma (clave y datos) se rellena como lo rellena un
  envío: el worker resuelve con `resolveText` sobre los mismos niveles, así que se firma lo que
  sale; los bytes se firman como están, salvo el `{{nombre}}` de un secreto. Una variable
  dinámica cambia en cada envío: se firma y la consola avisa con su nombre. Un secreto firma
  como `{{nombre}}`: main manda los niveles al worker solo si el script nombra `crypto`. Lo que
  un hash saca de un secreto se oculta en consola, informes y registro (una firma cuyo secreto
  es solo la clave se ve): se recuerda solo lo que el script lee, hasta 4096 por corrida, y sus
  `bytes` no se escriben en la consola.
- Estándar de Node y del navegador: `crypto` (con `subtle` para digest y HMAC), `URL`,
  `TextEncoder`, `TextDecoder` (utf-8), temporizadores, `queueMicrotask` y `structuredClone`. Cada
  pieza entra en el guest solo si el script la nombra; esperar cuenta contra el tiempo del script y
  no queda temporizador vivo al terminar.
- `mandor.expect`: las palabras del `expect` de chai 4 que usan los scripts, con su significado y
  sus mensajes, escritas en el guest, sin librería. `ASSERTION_API` es la única tabla: de ella
  salen los tipos, la ayuda y lo que la bombilla convierte. Una palabra que falta lanza y la nombra.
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
  Lo que el script guarda con nombre propio (`const res = await pm.sendRequest(…)`, `pm.response`,
  `pm.environment`) se sigue y se convierte; si una lectura no tiene equivalente, ni su origen ni
  ella cambian y quedan marcados. Los globales sueltos del API viejo de Postman (`tests[…]`,
  `responseBody`, `responseCode.code`, `responseTime`, `environment.x`, `globals.x`,
  `request.url`, `request.method`, `request.headers[…]`) también, donde el equivalente es exacto;
  `responseCookies`, `iteration` y el resto quedan marcados. También lo que firma con CryptoJS o
  con el `crypto` de Node, donde `mandor.crypto` da la misma firma; una clave que sale de una
  variable secreta pasa a `'{{nombre}}'`. Un nombre que el script declara es
  suyo.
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
  método, tags e id, de las dos apps. Un workspace listado entero termina con sus modelos y sus
  respuestas compartidas, por nombre (`models` y `responses` en `--json`).
- **`init [carpeta] --app request|realtime [--name]`**: un repo vacío como el que crea la app
  (`mandor.yaml`, `.mandor/` ignorado). No pisa uno que ya existe ni commitea.
- **`run <dirección>`** (o `--id`): los requests bajo la dirección, en el orden del lateral. La
  dirección son los nombres de la app unidos por `/`, y un nombre guarda su propio `/`
  (`Payments/Orders/GET /orders/{id}`); ambigua, sale 2 con los candidatos. El nombre de un
  workspace solo corre todas sus colecciones. También sale 2 si no
  llega a ningún request, o si es de Realtime: sus mensajes van por una conexión de la app. Lo
  que un script fija pasa al siguiente request y a ninguna otra corrida; cookies en memoria.
  `--env` (si no existe, sale 2 con los que hay y por qué no se leyó cada archivo roto),
  `--var`, `--tags`, `--exclude-tags`, `--bail`, `--strict`, `--no-scripts`, `--insecure`,
  `--cacert`, `--file <campo>=<ruta>`, `--body-file <ruta>`.
  `--out` se comprueba antes del primer envío. Un cuerpo grande va a una carpeta temporal de la
  corrida y se suelta al acabar su request; la carpeta se va al acabar la corrida o al salir el
  proceso a mitad, y un disco que falla a mitad de un cuerpo no tumba el proceso.
- **`send [opciones] <url | curl …>`**: envía sin crear nada. Las opciones de Mandor van antes; lo
  que sigue es un curl, con la palabra `curl` o sin ella, en un solo texto entre comillas o por
  stdin con `-`. Una opción de Mandor escrita dentro del curl no envía nada, salvo tras un `--`. Lo
  lee el lector de curl de la app y sale por el mismo camino que `run`. `-o` escribe como `--out`,
  que gana si van los dos. Cualquier otra opción que cambiaría el envío o su salida y no se sigue se
  nombra, igual que la que no se conoce; las sin efecto aquí (`-s`, `-S`, `-v`, `--compressed`)
  callan. `--workspace` y `--env` dan variables; sin
  workspace no hay ninguna y se dice lo que quedó sin definir. Un secreto viaja solo a un host que
  un entorno, una global o `--var` nombra. `-d @archivo` y `-F campo=@archivo` se leen: los nombra
  la persona. La terminal dice status, tiempo, headers y body, saneados; `--json` un documento;
  `--out <archivo>` escribe el body tal como llegó, única salida para lo que no es texto. 0 respuesta
  entera, con cualquier status; 1 no llegó o llegó cortada; 2 mal escrito; 130 cancelado.
  `--save "<workspace>/<colección>/<carpeta>/<nombre>"` guarda el request como se escribió, con la
  escritura y el commit de `create_request`; si no se puede, el envío se cuenta igual y el fallo se
  dice aparte. Ningún archivo se guarda: se nombra cada uno, con su campo.
- **`curl <dirección>`** (o `--id`): imprime un request guardado de Request como curl, con el
  generador de `codegen` y la regla de los snippets de la app (`codeOfRequest`, en `runner`):
  variables del entorno, auth heredada y todo secreto como `{{nombre}}`; uno que el comando reciba
  sale `[redacted]`. En un snippet, un valor marcado secreto no sale nunca, tampoco el de menos de 8
  caracteres que la redacción no busca en un texto: se resuelve como un sustituto que sí se tapa, y
  donde no cabe (parte de una IP) queda `{{nombre}}`. No envía ni pide tokens.
  Lo que no cabe en curl se nombra por stderr, también el body o campo que espera un archivo.
- **Reporte para personas**, por defecto: encabezado, spinner en el request que corre, línea con
  método, nombres, estado con su texto y tiempo; tests, error y consola de scripts debajo; al
  cerrar, los fallos repetidos y los totales, y cuántos requests no comprobó ningún test
  (`not verified`; el paso que pasó sin comprobación lleva `○` y no `✓`). Nunca pregunta. Sin TTY, con `CI` o con
  `TERM=dumb`, no redibuja; sin TTY o con `NO_COLOR`, sin color. La línea viva mide columnas
  (CJK y emoji valen dos) y nunca se parte; cada aviso sale una vez por corrida. A la terminal
  solo llegan colores y saltos, ninguna secuencia que traiga el texto de una corrida. El tiempo
  del servidor va aparte del de la corrida (`200 ms, server 150 ms`) y cada redirección se dice
  con su status, de dónde, a dónde y con qué método. Una causa que detiene varios requests (una
  variable sin valor) se escribe una vez, con cuántos; los demás dicen `same cause as above`, y
  `--json` y JUnit la llevan en cada paso. La consola de cada request se corta a 50 líneas o
  16 KiB en la terminal y en JUnit, que dicen cuántas quedan; `--json` la lleva entera.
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
  (`failure: graphql-errors`); en esos dos, con tests mandan los tests. Cada respuesta se juzga además contra
  el ejemplo de su estado, propio o común (body por su schema y `Content-Type`); la terminal, `--json` y JUnit lo
  cuentan. Entre ejemplos del mismo código que solo el orden del archivo distingue (mismos params
  fijados y mismo alcance del código) compiten los que admiten el tipo que llegó (si ninguno,
  todos) y, de ellos, los que tienen schema: cumple si cumple uno; si ninguno y alguno quedó sin
  juzgar, `unchecked`; si no, `differs` contra el de menos diferencias, con una nota que dice cuántos
  se probaron. La app elige con la misma regla el ejemplo de la sección Schema de la respuesta
  mientras la persona no elija. Un texto de un tipo declarado que no es JSON, bajo un schema que no
  admite texto en la raíz (un XML con el schema de objeto de OpenAPI), es `unchecked` con su motivo
  y no falla `--strict`; tampoco cuenta como ejemplo que no cumple. Solo `--strict` falla el request, con tests o sin ellos, cuando difiere
  (`contract`), cuando había schema y no se juzgó (`contract-unchecked`; un HEAD no, ni un texto
  que ningún schema lee), cuando su
  estado no tiene ejemplo en un request con ejemplos propios y alguna de sus respuestas, propia o
  común, tiene schema (`contract-undocumented`) o cuando un 2xx
  acepta un body que su `bodySchema` rechaza (`contract-sent-body`). No fallan `no-schema`, un
  request que no documenta nada, un 4xx a un body roto a propósito ni un header que falta. Un body
  que fue a disco se lee hasta 16 MiB para juzgarlo. Un 200 de GraphQL cuyo cuerpo se
  guardó en disco (más de 1 MiB) se lee igual para buscar `errors`, hasta 16 MiB; por encima no se
  lee y la respuesta lleva `graphqlUninspected`: «sin revisar» no es «sin errores», así que
  `--strict` falla ese paso si ningún test lo comprobó (`failure: graphql-unread`). `--strict` con `--no-scripts` sale 2
  antes de enviar nada: sin scripts no corre ningún test y todo request sin comprobar fallaría. Un
  paso de GraphQL lleva el `operationName` que se envió.
- **Código de salida**: 0 nada falló (un request sin tests pasa, y la corrida dice cuántos); 1 un
  request o un test falló, o un archivo no se leyó, y con `--strict` también un request sin tests
  con estado de 400 o más, con errores de GraphQL o con una respuesta de GraphQL demasiado grande
  para revisar, o uno que no cumple su contrato; 2
  comando mal escrito, o dirección que no coincide o no llega a ningún request; 130 Ctrl+C,
  SIGTERM o SIGHUP (la terminal se cerró): la corrida dice lo que corrió, y otro comando cortado antes de escribir no escribió
  nada. Un segundo Ctrl+C sale en el acto. Si quien lee la salida cierra la tubería, el código
  no cambia.
- **Secretos**: un valor llega solo de `--var nombre=valor` o de `MANDOR_VAR_<NOMBRE>`; nunca del
  disco, `safeStorage` es del escritorio. Ningún reporte lo imprime: cada texto se redacta antes
  de cortarse o escaparse, y otra vez en la última mano, la salida estándar y el archivo de
  reporte. `--var` y `MANDOR_VAR_*` son de la persona (nivel `handed` de `vars`): sobre todo lo
  que dan los archivos y bajo lo que fija un script. Un secreto suyo no lo lee ningún script ni
  viaja a un destino que un script movió; el destino que mueve `--var`, en `run` y en `send`,
  conserva su auth: lo escribió la persona. Bajo un nombre marcado como secreto en el entorno o en
  los globales, lo que entrega `--var` es secreto.
- **Secreto que no salió**: el aviso dice solo las causas que ocurrieron, una frase por causa, con
  sus nombres y su salida: sin valor, ningún entorno en uso lo declara, un script o `variables`
  movieron la dirección, ninguna entrada la nombra, la url la escribió la llamada, lo escribió un
  script, lo nombra un valor de `variables` o es un sondeo. La causa viene de donde se decidió no
  enviarlo, nunca deducida del texto.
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
  Con **`--new-workspace [nombre]`** entra por la puerta «workspace» de la app: lo crea (nombre
  dado, o el de la carpeta o el documento; uno ocupado gana un número) en la app que lee el
  documento, con un entorno por servidor, requests en `{{baseUrl}}` y la auth del workspace. Dos
  orígenes que valgan piden `--origin` o `--repo`; `--dry-run` no crea nada. Dice cuántos scripts
  de otra app entran y cuáles usan su API; con `--convert-scripts` los pasa por `translateScript`,
  el de la bombilla, y nombra lo que quedó sin convertir. La tool `import_document` del MCP hace
  lo mismo con `newWorkspace` (excluye a `workspace`) y `convertScripts`; `origin` elige entre
  dos orígenes, sin salir del que se le dio al servidor.
  Entran las altas y las actualizaciones; las partes editadas a mano desde el último import, lo que choca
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
  lleva solo los docs y conexiones que se nombran, como la app, que no marca ninguno; un workspace
  los lleva todos, o solo los nombrados. Si una colección sale en AsyncAPI sin las conexiones del
  workspace, se dicen por nombre en stderr y en `connectionsLeftOut` de `export_document`. Lo que no cabe en el documento se nombra por stderr, y en la respuesta de la tool: cada
  pérdida de lo que la persona escribió, ejemplos incluidos; lo que se escribe de otro modo sin perder
  nada se calla, y una pérdida nueva sin decidir no compila. Un nombre que nadie tiene, o algo sin
  sitio en el formato, sale 2. La página para leer
  la hace un visor de fuera (`npx @redocly/cli build-docs`), no Mandor. **Salida estable**:
  el mismo workspace da los mismos bytes cada vez, sin fecha ni id sorteado; `--check` se apoya
  en eso: no escribe, compara bytes con lo que hay en `--out` y sale 1 nombrando cada archivo que
  falta o difiere. Sale 2 si falta `--out` con `--check`, el formato no es el de la app o no hay
  nada que exportar.
- **`validate <archivo o carpeta>`**: dice si un archivo de workspace (`.mandor.yaml`) cumple
  el formato, leído como lo leen las apps (`parseMandorDocument`): lo que pasa aquí se importa. De
  una carpeta comprueba cada `*.mandor.yaml`, `.yml` y `.json` que tenga dentro y, si tiene
  `mandor.yaml`, nombra los archivos guardados que las apps no pueden leer y cada `$ref` a un
  modelo o a una respuesta compartida que no está, con su sitio y el parecido, y quién lo escribe:
  el request o la carpeta por su dirección, como la escribe `ls`, y un modelo o una respuesta
  compartida por su nombre; el `--json` es
  entonces `{ reportVersion, valid, files, unreadable, missingModels, brokenExamples }`, y
  `missingResponses` si falta alguna. Lo que falta es un aviso y `--strict` lo vuelve error. El body de una
  petición cuyos ejemplos son todos 4xx no se juzga contra su `bodySchema`. Una carpeta sin nada de eso sale 2.
  Lee eso y nada más, con el tope de tamaño del import: ni red, ni orígenes, ni secretos, y no
  escribe. Cada problema sale como `archivo:línea:columna  severidad  ruta  mensaje`. Una clave
  que el formato no lista es un aviso (las apps la dejan fuera); `--strict` la vuelve error.
  `--json` imprime
  `{ reportVersion: 1, valid, formatVersion, app, problems }`, con `severity`, `path`, `message`,
  `line` y `column` en cada problema. Sale 0 sin errores, 1 con alguno, 2 si la ruta falta, no
  hay nada que comprobar o el comando está mal escrito, 130 si lo cortan.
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
  al disco y no al historial sale con 0 y lo avisa por stderr. En un lote el historial se guarda una vez
  por origen, al acabar, también con Ctrl+C o `--stop-on-error`: cada escritura responde
  `commitPending`, queda debida si el proceso muere y el commit de varias dice
  `update N files in one batch`. La app abierta no guarda lo que un lote vivo escribe
  (`.mandor/batch-<id>.live`); si su proceso muere, lo guarda ella.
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
      ajeno, una copia de trabajo o una url con una credencial se rechazan sin dejar nada. Con `--repo`,
      el origen se nombra por la carpeta o por el nombre de su `mandor.yaml`, y `list_origins` lista
      las carpetas.
    - Leer: workspaces, árbol de colecciones, item, entornos, conexiones, docs y modelos. De una variable
      secreta, nombre y marca: el valor nunca sale, ni el que un archivo traiga a mano.
    - Registrar: todo lo que una persona edita en las dos apps. Workspaces, entornos, globales, ajustes
      y auth de colecciones y carpetas, requests con sus ejemplos y schemas, schemas de GraphQL, docs,
      conexiones, mensajes, mover y reordenar, también documentos y sus carpetas (`list_docs` los da
      anidados y en orden de lectura, con el id `<workspace>/_docs/…`, que admite títulos), modelos y
      sus carpetas (`list_models`, `<workspace>/_models/…`; `create_models` crea varios en un commit,
      y `get_item` nombra en `models` los que llama un request); importar y
      exportar un documento. Lo enviado se valida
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
      dice qué es `passed`. Los dos dicen `serverMs` aparte de la duración y cada redirección en
      `redirects` (status, de, a, método). `run_collection` responde como mucho 100 requests,
      los fallados primero, con `requestsOmitted`, y de cada consola 50 líneas o 16 KiB, con
      `logsOmitted`; `send_request` la da entera. `list_items` sin `under` lista como mucho 500
      items, deja todas las carpetas y dice cuántos faltan (`itemsOmitted`); con `under`, todos. Sin `--allow-scripts` no corre ningún test y todo request queda sin
      comprobar. El destino es el que el item tiene escrito. Un
      token de OAuth se pide una vez por servidor, no en cada llamada. `variables` del agente
      valen solo para ese envío, por encima del entorno, pero resuelven como lo que fija un
      script: un nombre marcado secreto sigue secreto, y un destino que muevan no recibe ningún
      secreto ni token. Uno marcado secreto en cualquier entorno del workspace y dado en
      `variables` sale solo a un host que un entorno, una global o `--var` nombra. Los que no salieron
      van en `secretsWithheld` (nombres), con la causa de esa corrida en `secretsHint`; `request` dice
      lo que salió de verdad, con los secretos tapados. Un host con una variable sin valor no se
      envía, y la nombra.
      `MANDOR_VAR_*` se lee solo con `--allow-secrets-env`: sin él un secreto no tiene valor y
      `{{nombre}}` sale tal cual. Scripts solo con `--allow-scripts`; sin él no corren y la
      respuesta los lista en `skippedScripts`. Las dos flags sin `--allow-execute` son error de
      uso. El runner devuelve la respuesta con todo secreto de la sesión oculto en cualquier
      grafía de eco (escapado, base64, url). Cancelar la llamada corta lo que está en vuelo.
    - Contrato: `send_request` y `run_collection` comparan cada respuesta con el schema del ejemplo de
      su estado y responden `matches`, `differs` con los campos, `undocumented`, `no-schema` o
      `unchecked` con el motivo; con
      `strict` fallan como en `--strict`. `saveExample` guarda la respuesta real como ejemplo, con los
      secretos tapados y sin cookies ni headers de sesión.
    - Respuestas compartidas: `get_response`, `save_response` (con `addTo`, la pone en todos los
      requests de una colección o carpeta en un commit y dice cuántos ya la tenían) y
      `delete_response`; `list_models` las lista y `move_node` las mueve. `save_example` con
      `shared` pasa un ejemplo a compartida y `shared: false` le devuelve su copia. `get_item`
      responde el ejemplo que llama a una como `{name, shared, status}`, sin `status` si ya no está
      (el resto lo da `get_response`), y las tools que escriben ejemplos la reciben tal cual: otro
      `status` se rechaza, se cambia con `save_response`.
    - El contrato compara también el `Content-Type` (el tipo, sin parámetros) y, sin cambiar el
      veredicto, nombra `undocumentedFields`, `missingHeaders` y `sentBody` (el body enviado contra
      `bodySchema`). Un patrón que ningún motor revisa se nombra con su campo en
      `uncheckedPatterns`, y sin otra diferencia el resultado es `unchecked`, no `matches`. Una
      escritura que guarda un schema que no es JSON Schema, un patrón sin revisar o un ejemplo que no
      cumple el suyo responde `schemaErrors`, `uncheckedPatterns` o `exampleMismatches`; se guarda
      igual. El `schema` de un request GraphQL es el id de un schema guardado, no un JSON Schema:
      si está, la consulta se revisa con el mismo comprobador que el editor y la escritura responde
      `queryErrors`.
    - Sin guardar: `send_request` toma `curl` en lugar de `id` (una url sola vale), con `workspace`
      opcional; justo uno de los dos. Mismas reglas y mismo permiso, y `warnings` nombra lo que no
      se siguió. No lee ningún archivo: un curl que nombra uno no se envía, tampoco por
      `mandor tool`. `get_item` con `"as": "curl"` (y `environment` opcional) responde el request
      como curl, con los secretos como `{{nombre}}`.
    - Quien lee un body como texto (pantalla, scripts, contrato, errores GraphQL, lo que ve un
      agente, ejemplos, consola, historial y diferencias) usa la codificación que declara su
      `Content-Type` (UTF-8 si no declara ninguna); los secretos se buscan en ese texto. Lo que no se
      lee como texto queda `unchecked`.
    - Comprobar un valor nunca lanza. Lo que no se pudo comprobar (anida demasiado o el comprobador
      falla) se dice «sin revisar», nunca cumplido: `unchecked` en la respuesta, `sentBody.note` en
      el body enviado, el mensaje de WebSocket marcado, la aserción de un script fallida y las
      vistas Schema de la ventana.
    - Un mensaje guardado dice quién lo envía con `direction` en su body: `incoming` si es el servidor;
      sin la clave, el cliente. Lo escriben el import de AsyncAPI y las tools de mensajes, y el export
      lo convierte en `action`. La app los marca (§Diseño) y los deja enviar como a los demás, también con
      `test_connection`.
    - `export_document` exporta un workspace o, con `id`, una colección, carpeta o request, y filtra con
      `tags` y `excludeTags` como `mandor export`. Con `id` solo salen los docs y las conexiones que se
      nombran, y las conexiones que un AsyncAPI no llevó van en `connectionsLeftOut`.
    - `test_connection` abre una conexión guardada de Realtime como la app, envía mensajes u operaciones
      guardados, devuelve cada marco con su dirección y su tiempo y cierra siempre. Cada marco que
      llega se compara con el schema del mensaje entrante de su canal o evento, con la regla de la
      actividad de la app, y lleva `contract`; con `strict` falla un enviado o un recibido que
      difiere (`failure: contract`) o que su schema no pudo comprobar (`contract-unchecked`, como en
      HTTP), y, si ningún test corrió, una operación GraphQL que el servidor rechazó, con un marco
      `error` o con `errors` en su resultado (`graphql-errors`). El marco se juzga entero, del tamaño
      que sea, y el payload de un evento de Socket.IO sea objeto, lista, número o texto; la app juzga
      en las filas y el filtro hasta 128 KiB y, pasado eso, en el detalle abierto. Un marco JSON de
      WebSocket, sin canal, cumple con cualquiera de
      los entrantes sin canal, que se nombra, o es `unmatched` y también falla. Responde con el mismo
      veredicto que `send_request`, reuniendo los tests de `onBeforeConnect`, `onConnect` y `onMessage`.
      Sin envíos y con script `onMessage` termina tras 2 s de silencio. Si el servidor cuelga con un
      código de error antes de lo que se esperaba, falla (`closed`), salvo que algún test lo juzgue;
      el `ERROR` de un broker STOMP es un rechazo y nunca cuenta como mensaje.
    - Un envío responde `undefinedVariables`, solo nombres y solo cuando hay: lo que nada definió y
      salió como está escrito (`{{nombre}}` de url, query, headers, body o auth, y `:nombre` de la ruta
      sin valor). Un secreto sin valor va en `secretsWithheld`. Guardar un request por la CLI o el MCP
      responde lo mismo, juzgado contra todos los entornos, los globales y las carpetas del workspace,
      sin contar lo que un script previo al envío, del request o de sus carpetas, fija por nombre
      literal. Igual al guardar el auth o los headers de una colección, carpeta o workspace. Es un
      aviso: se envía y se guarda igual.
    - Crear algo con el nombre (y método) de otro del mismo sitio lo guarda y responde
      `sameNameAs` con sus ids.
    - Los campos que guardan JSON como texto (`schema`, `bodySchema`, el body `json` de un
      request, el `body` de un ejemplo o respuesta JSON y el payload de un mensaje JSON) toman
      también el JSON: entra como una línea de él, que la escritura acomoda o conserva como a un
      texto. En un body o payload de otro tipo se rechaza.
    - Donde se pide el id de una colección, carpeta o request (también `parent` y `under`) vale la
      dirección de `mandor run`; ambigua o inexistente, el error cita lo escrito entero.
    - Ids `<workspace>/<ruta>`, los que `run --json` escribe enteros y `--id` acepta. Todo lo leído
      lleva el hash de su archivo (sha256, 16 hex) y
      toda edición o borrado lo pide (`expectedHash`): si el archivo cambió desde la lectura, no
      se escribe nada y el agente lee otra vez. En un lote de borrado, si uno cambió no se borra
      ninguno y un id repetido se rechaza: todo se comprueba y se borra dentro de los turnos de
      sus repos. `delete_folder` cuenta en disco lo que guarda la carpeta y responde con su
      nombre.
    - Cada cambio es un commit en un origen de la máquina, con solo sus rutas y el mensaje de la
      app; las escrituras van en serie por repo, también frente a la app. Un import cuyas
      colecciones son todas nuevas se arma aparte y solo su colocación toma el turno; uno que
      escribe sobre lo que hay, o que al llegar su turno encuentra otras colecciones, planea, escribe
      y guarda en él. Si el agente cierra su extremo, las que ya tienen su turno terminan antes de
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
| Comparar un cambio en «Cambios»         | un archivo de más de 2 MiB no se compara línea a línea, y la página lo dice (ajuste: 1–10); restaurar y revertir siguen                                                                                        |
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
| ReDoS en `pattern`                      | motor lineal de V8, siempre pasadas 4 000 letras; lo demás queda fuera y se dice. `(?=…)` y `(?!…)` tras `^` o `^(?:` van por partes, lineales o de coste acotado. Con `u`, anclado y una repetición sin tope  |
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

| Nombre                                                                                                                                     | Dónde                                                                     | Motivo                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createConnection`, `createWorkspace`, `deleteConnection`, `createDoc`, `renameDoc`, `deleteDoc`                                           | `schema`, `store-fs`, features                                            | Mismo verbo en capas distintas: `schema` arma, `store-fs` escribe, la feature lo pide por el bridge                                                          |
| `initRepo`                                                                                                                                 | `git`, `store-fs`                                                         | `git` crea o adopta; `store-fs` escribe el esqueleto encima                                                                                                  |
| `addOrigin`, `checkOrigin`, `listOrigins`, `removeOrigin`, `renameOrigin`                                                                  | `host`, `repos`                                                           | Los dos lados de la misma llamada al bridge                                                                                                                  |
| `retryConnectionNow`, `openSocket`, `OpenTarget`, `stopOperation`, `LiveOperation`, `startCall`, `sendOnCall`, `endSending`                | `transport-async`, Async                                                  | El transporte actúa; la app lo pide por el bridge                                                                                                            |
| `ActivityRecord`                                                                                                                           | `ipc`, `transport-async`                                                  | Espejo: el transporte no importa contratos; lo fija `ws-activity.test-d.ts`                                                                                  |
| `HttpResponse`, `SyncResponse`                                                                                                             | `schema`, `transport-sync`                                                | Espejo: `transport-stays-a-leaf`                                                                                                                             |
| `SocketIoVersion`, `tlsOptionsOf`                                                                                                          | `schema`, transportes                                                     | Los transportes son hojas y cada uno escribe la forma que habla                                                                                              |
| `isRecord`                                                                                                                                 | `graphql`, `interop-core`, `validate`                                     | `validate` y `graphql` no dependen de ningún `@mandor/*`                                                                                                     |
| `IconName`                                                                                                                                 | `icons`, `ui`                                                             | Reexportación, una definición                                                                                                                                |
| `colonPathOfBraces`, `pathPlaceholdersOf`                                                                                                  | `interop-core`, `vars`                                                    | Reexportación, una definición: los formatos no pueden importar `vars`                                                                                        |
| `ImportPlan`, `ImportPlanEntry`, `InteropReport`                                                                                           | `interop-core`, `ipc`                                                     | Reexportación del contrato, una definición                                                                                                                   |
| `conflictId`, `standingPicks`                                                                                                              | `merge`, `store-fs`, `host`, `repos`                                      | La misma pregunta a dos alturas: main la comprueba al escribir, la ventana la pinta                                                                          |
| lectores `xOf` (`authOf`, `schemaOf`, `rowsOf`, `textOf`, `markOf`…)                                                                       | formatos, `interop-core`, `codegen`, `graphql`, `validate`, features, CLI | Internos a su archivo: cada uno lee su propia forma                                                                                                          |
| `collectionSchema`, `environmentSchema`, `variableSchema`, `FOLDER_FILE`                                                                   | `interop-formats` (Bruno), `schema`, `store-fs`                           | El esquema de Bruno es interno a su formato                                                                                                                  |
| `FormRow`, `ClientCredentialsFields`, `ProxySettings`, `ResponseBody`, `BodyWindow`, `GraphqlOperation`, `RequestScripts`, `VariableTrace` | `ui`, features, Request, `schema`, `ipc`, `vars`                          | El componente se llama como el dato que muestra                                                                                                              |
| `sendItem`                                                                                                                                 | `runner`, Request                                                         | Los dos lados del envío: la ventana lo pide por el bridge y `runner` lo hace en main                                                                         |
| `ChangeList`, `ChangeSummary`, `ChangeDetail`, `ChangeFile`, `ChangeTexts`, `ChangeTitle`, `DeletedThing`, `UndoBlock`                     | `git`, `ipc`                                                              | Espejo: `ipc` no depende de `git`; el handler entrega uno como el otro y el compilador lo exige                                                              |
| `ListedWorkspace`                                                                                                                          | `ipc`, CLI                                                                | El mismo listado en dos bordes: la ventana lo recibe por el bridge, `mandor ls` lo imprime sin la app                                                        |
| `runCommand`, `RunOptions`, `RunTarget`                                                                                                    | CLI, `ui`, `script`, `runner`                                             | El subcomando `run` de la CLI, sus opciones y su destino; en los otros, un comando del editor, una corrida del motor y cada request de una corrida           |
| `asWritten`, `freeName`, `pointerOf`, `referencesOf`, `withReferences`                                                                     | `interop-core`, `interop-formats`, `schema`, `validate`                   | La misma palabra sobre otro dato: en `interop-core`, del JSON Schema que se escribe; en los otros, de una dirección, un nombre o las variables de un formato |

## Descartado a propósito

Propuestas que se pensaron, o se empezaron, y no entran. Volver a abrir una pide un motivo nuevo.

| Propuesta                                                                                             | Motivo                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Params como JSON: vista o editor del objeto, y también «pegar JSON como filas»                        | Una query es una lista plana de textos y JSON un árbol con tipos. La vista enseña números, booleanos y listas que el servidor recibe como texto, y en una de tres formas de lista que cada framework lee distinto. Sería una cuarta vista del mismo dato, sincronizada para siempre; la tabla y la URL ya lo cubren. Se construyó en la rama `feat/params-como-json` y se dejó: sus arreglos de pérdida de datos se rescataron aparte |
| Archivo de entregas (`--config`), entrega guardada por cliente y página HTML propia en la exportación | Una entrega se repite con un comando de la CLI escrito en el pipeline, y la página la dibuja cualquier visor de OpenAPI con los docs ya dentro. Guardar la selección pide un objeto más en el workspace, y una página propia, mantener un visor que ya existe hecho                                                                                                                                                                   |

## Publicación

Una release sale del botón del workflow `release` (o `gh workflow run release -f app=<request|realtime|cli> -f channel=<beta|stable>`), siempre desde `main`, y nadie la ve hasta que una persona la aprueba. Las apps entregan instaladores; la CLI, un paquete de npm (abajo).

Antes de construir un instalador, la suite e2e completa de las dos apps corre en Linux, Windows y
macOS sobre el commit del plan (`e2e-full.yml`); sin verde no hay build ni publicación. La CLI no
abre ventanas y no la espera.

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
6. **shots**: ya publicada, arranca `shots.yml` como corrida propia (`workflow_dispatch`): la
   publicación no la espera ni falla con ella.

**Capturas de la web.** `npm run shots` dibuja cada escena de `tools/site/shots` en cada idioma de
las apps y en claro y oscuro, cuatro ventanas a la vez, en la imagen de la CI local más las fuentes
de esos idiomas (`tools/site/shots/Dockerfile`), y solo escribe la imagen que cambió. Salen en WebP
a calidad 90: iguales a la vista y cinco veces más livianas que sin pérdida. `shots.yml` lo corre sobre `main`, también a mano con
las escenas que se nombren; si algo cambió, lo deja en la rama `chore/site-shots`, con un PR que
enseña antes, después y las páginas que usan cada imagen. Nunca fusiona. Mientras el repo no deje
a un workflow abrir PR, el resumen de la corrida trae el enlace para abrirlo.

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
  `ci:full` pide la corrida de la cola). En Windows y macOS solo abren la app los casos `@sistema`;
  la suite entera en los tres corre antes de publicar, una vez por semana y a mano
  (`e2e-full.yml`).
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
Estático: `tools/site/build-site.mjs` une `site/layout.html`, `site/i18n.json`, la portada
`site/home.html` y las páginas de `site/pages/<idioma>/`, y llena las descargas de cada app con los
releases del repo. Los idiomas son las claves de `i18n.json`, en su orden, los mismos de las apps:
el primero (inglés) en `/`, cada otro en `/<código en minúsculas>/`.

- La portada es una sola página con el texto de cada idioma, para no repetir el marcado. Las
  legales están en inglés y español; un idioma sin ellas enlaza a las del inglés, y el menú, el
  `hreflang` y el sitemap de cada página nombran solo los idiomas en que existe.
- Tema: sigue al sistema, o al que se elige en el menú, que `site/theme.js` guarda en el navegador
  y pone antes de pintar. Cada foto de la app está en los dos temas y en el idioma de la página;
  solo se descarga la que se ve. Sin JavaScript no hay menú y se sigue al sistema.
- Idioma: quien llega de fuera a una dirección sin idioma pasa al de su navegador, en la misma
  página, si el sitio lo tiene; si no, inglés. Un enlace a un idioma es ese idioma, quien recorre la
  web y la documentación sigue en el que lee, y el elegido en el menú queda guardado y manda
  (`site/language.js`, también en la documentación). Sin JavaScript se queda en inglés.
- Iconos en `site/glyphs/`: Codicons, los de las apps para lo que ellas dibujan (entornos, modelos,
  protocolos) y el de GitHub; el build los escribe dentro de la página.

- Landing (las dos apps, los archivos, la CLI y las descargas) y legales: privacidad, términos,
  licencias y avisos de terceros, marcas, seguridad y política de firma de código. Las legales
  tienen la forma de la documentación: las demás páginas a la izquierda (`legal-nav.mjs`), el texto al
  centro y su índice a la derecha. Contacto solo por GitHub. La documentación
  es un sitio aparte (abajo), enlazado desde la cabecera, el pie y la landing.
- Las direcciones que la documentación reemplazó (`docs`, `request-guide`, `realtime-guide`,
  `cli-guide`, `install` y `open-format`) siguen respondiendo en cada idioma: `moved.mjs` escribe
  en cada una una página que lleva a la de la documentación (`meta refresh` y `canonical`), fuera
  del sitemap.
- Sumar un idioma: una clave en `i18n.json` con `language.name` (en su propia lengua),
  `language.dir` (`ltr` o `rtl`) y `language.locale` (el de Open Graph, `en_US`), sus capturas, su
  documentación completa y, si se traducen, todas las legales en `site/pages/<código>/`. El build añade el `hreflang`, el
  `og:locale`, la entrada del menú de idiomas, el `dir` y su sitio en el sitemap; los cortes,
  flechas y menús se reflejan en `rtl`, y chino, japonés, coreano, hindi, árabe y afines
  toman su fuente, sin tracking negativo.
- Para buscadores, el build escribe `robots.txt` (todo permitido, con el sitemap) y `sitemap.xml`
  (cada página en cada idioma, con sus alternates y `x-default` al inglés, y la fecha del
  último commit que tocó su fuente; sin el historial completo no pone ninguna, por eso quien
  publica trae `fetch-depth: 0`). Cada página lleva `canonical`, `og:url`,
  `hreflang` y `og:locale`; la landing, además, JSON-LD (`Organization`, `WebSite` y las dos
  apps como `SoftwareApplication` gratuita, AGPL), escrito desde objetos con el texto de su
  idioma (`seo` en `i18n.json`). La 404 lleva `noindex` y ninguna dirección propia. Título de
  60 caracteres o menos, descripción de 70 a 160, ninguno repetido.
- `tools/tests/site/` prueba el build: una portada por idioma de las apps, `hreflang` y menú completos,
  un idioma `rtl` añadido, enlaces y anclas que existen, un `h1`, sin `style=` ni más script que
  los del tema y el idioma y el JSON-LD, `robots.txt` y sitemap, JSON-LD, límites de título y descripción, `alt` en cada imagen
  y la 404 fuera del sitemap y con `noindex`.
- `pages.yml` lo publica en un push a `main` que toca el sitio, el contrato del archivo de
  workspace o la lista de sus revisiones publicadas, tras un `release` que termina bien (descargas
  nuevas) o a mano.

### Documentación

Sitio aparte, para `https://docs.usemandor.com/` (la dirección es una sola constante, `DOCS_URL`
en `tools/site/build-docs.mjs`). Fuente en `site/docs/`; el build escribe en `site/out/docs/`,
con su `canonical`, `hreflang`, sitemap, robots y 404, la tarjeta de la landing al compartir un
enlace y JSON-LD (`TechArticle` y migas). El título de una página dice lo que se busca y no
repite el de otro idioma; su `h1` y la navegación usan el nombre corto. La publica el repo `usemandor/docs`, que la construye desde
`main` de este una vez al día o con su botón: tras un cambio que la landing enlaza, se pulsa.

- `nav.json` es la única lista: de ella salen las secciones de arriba, los grupos de la izquierda,
  las migas y anterior/siguiente. Una página prevista y sin escribir se nombra sin enlace.
- Cada página abre con una frase que dice qué hace y cierra con «Siguiente paso». Un comando
  grande se divide en guía, opciones e informes.
- JavaScript propio y del mismo sitio (CSP `script-src` y `connect-src` `'self'`): buscador por
  idioma con `Ctrl+K` y `/` sobre un índice por sección que escribe el build, botón de copiar y
  marca de la sección en «En esta página», y el mismo menú de tema de la web. Sin JavaScript todo lo demás se lee igual.
- En los diez idiomas. La ayuda de la CLI va como la imprime el programa, en inglés; lo que el
  servidor MCP dice de cada herramienta está en inglés y español, y en los demás idiomas se lee en
  inglés, que es como le llega al agente.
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
  casos inválidos, la forma del schema no), en las listas de `environments`, `connections`,
  `graphqlSchemas` y `grpcDefinitions` el `id` es único, y en `docs` el `name`, sin distinguir mayúsculas: cada uno es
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
  sobre la barra. Se mueve de lado desde Configuración o con clic derecho sobre ella. En GraphQL la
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
- Las pestañas de sección no llevan cifras: un punto dice que la sección tiene algo (verde), que
  guarda cambios sin enviar (acento) o que hay algo que falla (aviso), y el de fallo gana al de
  cambios y este al verde. El menú de las secciones que no caben enseña el mismo punto.
- Menú de clic derecho del texto, el mismo en los editores y en todo campo (URL, celdas,
  buscadores, diálogos), en las dos apps: Cortar, Copiar, Pegar, línea y Seleccionar todo, con su
  atajo y sin iconos. En lo que solo se lee quedan Copiar y Seleccionar todo; un campo de
  contraseña no corta ni copia; el texto seleccionado fuera de un campo solo se copia. Abrirlo no
  mueve la selección ni saca el foco del campo, y con el puntero fuera de la selección el cursor va
  allí. Sale también con la tecla de menú y Shift+F10. Donde una superficie tiene menú propio manda
  ese; sobre un campo, manda el del texto. Los comandos los hace main sobre la ventana: la ventana
  no puede leer el portapapeles.
- Pestañas de la rejilla: inactiva sin relleno, activa con `surface-tab-active`, nunca acento.
  Arrastrar solo acopla en el contenido de un grupo, entero o una mitad, con un velo que lo deja
  ver; la barra solo ordena, con una línea donde quedaría la pestaña, y no se marca ningún sitio
  donde soltar no cambie nada o no pueda cumplirlo. El borde de la rejilla no es destino.
- Paneles vacíos, iguales en las dos apps: líneas discretas en el centro, cada una con su icono y,
  si la tiene, su combinación de teclas a la derecha. Una línea hace algo (`EmptyAction`) o solo
  indica (`EmptyHint`); lo que necesita explicación lleva icono, título y una frase (`EmptyState`).
  Un grupo sin pestañas (`StartPage`) lleva la marca de Mandor en gris tenue, lo que crea y lo que
  busca. La respuesta sin enviar ofrece enviar y los ejemplos, si hay; la actividad vacía, abrir la
  conexión. El historial se abre desde la esquina de la respuesta, con ella y sin ella.
- Ningún texto termina en «…»: los puntos salen solo cuando la pantalla recorta. Una prueba lo
  comprueba en todos los idiomas.
- Foco sin anillo exterior: `data-focus-frame` recolorea un borde propio de 1 px. Un control se
  rellena (`surface-control`) con borde transparente que el foco recolorea y el error pinta.
- Densidad y animaciones son preferencias de apariencia (`data-density`, `data-motion`). Compacta
  pone hueco y radio a 0; el movimiento reducido quita escala y desplazamiento y conserva el
  fundido.
- Lo que flota es sólido: diálogos de una superficie con radio 12 y 24 px de aire por los cuatro
  lados, menús y capas con radio 10, y avisos con radio y sombra de menú. Configuración es una lista,
  sin cajas.
- Un aviso tiene la misma forma flotando y en la campana: icono del tono, título, detalle en gris,
  `×N`, y en la línea del título la acción y el cierre. Flotan de a tres como mucho, en columna de
  380 px, en la esquina que diga Configuración (abajo a la derecha si no se toca; al cambiarla sale uno
  de muestra), dentro de la tarjeta del panel, a 8 px de su línea, sin tapar las barras de título,
  de pestañas ni de estado; si en esa esquina hay tarjetas, encima de ellas, salvo mientras un
  diálogo las tapa. El cuarto saca al más viejo. El de error no se cierra solo; los demás, a los 4
  o 6 s, y el tiempo se detiene con el puntero o el foco dentro. La campana lista errores y advertencias, enteros, con su hora y «Borrar todo»;
  abierta, retira los flotantes y lo nuevo entra en la lista.
- Tema del editor de código, a elegir en Configuración › Temas, bajo el tema de la ventana de cada
  tarjeta, con muestra y lista con búsqueda: claros para el día, oscuros para la noche; recorrer la
  lista prueba en la muestra y los editores cambian al elegir. De fábrica Light+ y Dark+; los demás
  son los colores de cada tema copiados a una tabla por papeles, con sus avisos en
  `packages/ui/COPIED-NOTICES.txt`. El tema pinta solo las letras, también las de los bloques de
  código de un documento: el fondo es el del panel y el resto del editor es de Mandor. En alto
  contraste el editor usa el suyo y no se ofrece elegir. Es un ajuste de la app: no viaja con el
  workspace.
- Configuración igual en las dos apps: General (Aplicación: idioma, fuente de la aplicación,
  preguntar antes de cerrar sin guardar, abrir siempre en pestaña nueva, pestañas cerradas que se
  recuerdan y posición de los avisos; Editores de código: fuente del editor, tamaño, sangría,
  zoom con la rueda, cierre de llaves, ajuste de línea y lado de la barra de botones), Temas,
  lo propio de cada app (defaults y retención), Límites (los de importar, los de bodies y mensajes y
  los de schemas y búsqueda), Scripts, Proxy, Certificados, Actualizaciones, Atajos y Acerca de.
  Acerca de no lleva título: la marca y el nombre de la app lo encabezan, debajo versión, runtimes,
  sistema y arquitectura, copiar informe, copiar diagnóstico, reportar un problema, sitio y
  licencias.
- Fuentes: un desplegable con búsqueda sobre las instaladas (`queryLocalFonts`, permiso
  `local-fonts` solo para la ventana), cada nombre en su letra y las de símbolos en la de la
  interfaz; la lista se pide al abrirlo, se suelta al cerrarlo y solo dibuja las filas a la
  vista. La primera opción, «La de Mandor», es la de fábrica. La del editor pone primero las de
  ancho fijo; la de la aplicación cambia la ventana y los documentos leídos, no editores ni
  código, y va delante de Inter y de las de cada escritura. Un nombre guardado que no está
  instalado, también escrito a mano antes, sigue valiendo y se ve tal cual. Si el sistema no da
  la lista, quedan la de Mandor y la actual.
- Zoom de la ventana: `Ctrl +` y `Ctrl -` (`Cmd` en macOS) agrandan y reducen toda la ventana y
  `Ctrl+0` la devuelve a 100 %, siempre, sin ajuste y también desde un editor, un campo o un
  diálogo, con el teclado numérico y en cualquier distribución. Pasos de un nivel de Electron, de
  58 % a 207 %, los mismos que en el menú Ver. Lo lleva main, se recuerda por app y se aplica antes
  del primer dibujo. La barra de estado dice el porcentaje cuando no es 100 %, y pulsarlo vuelve.
  Con la ventana agrandada hasta no caber, el centro de comandos queda en su lupa y los ajustes
  ponen cada control bajo su nombre.
- Zoom del texto: «Zoom con Ctrl + rueda», de Editores de código y apagado de fábrica, agranda el
  texto de editores y documentos, que comparten tamaño. Apagado, la rueda desplaza. Apagarlo, o
  `Ctrl+0`, devuelve el texto a su tamaño. El zoom de los diagramas es aparte.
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
- Un mensaje guardado de Realtime que manda el servidor (`incoming`) lleva, en lugar del icono de
  WebSocket o Socket.IO, la flecha violeta de lo recibido, sola y sin fondo (`IncomingMessageMark`):
  en el árbol, en su pestaña, en su hoja sin conexión y en la lista de exportar, sin mover el
  nombre. Su nombre accesible y su tooltip dicen que lo manda el servidor y por qué transporte. El
  que envía el cliente no cambia.
- Lateral: de arriba abajo Documentos, Colecciones, Modelos («Componentes» en Request) y, en
  Realtime, Conexiones. De fábrica Documentos y Modelos nacen plegadas y Colecciones abierta, que absorbe el alto que las demás
  dejan. La línea entre dos secciones abiertas reparte su alto, con puntero o flechas, sin dejar
  ninguna por debajo de su título y dos filas; doble clic o Enter lo devuelve. El título se arrastra
  para cambiar el orden, o se mueve con Alt y flechas o desde su menú. Junto al filtro,
  «Restablecer diseño» devuelve orden, altos y plegado iniciales; las carpetas abiertas se quedan.
- Árboles del lateral: las carpetas empiezan cerradas, se abren solas para mostrar lo que se crea,
  se mueve o se busca, y el título de cada sección las pliega todas. Cada nivel sangra 8 px y la
  fila se ilumina de borde a borde. Las guías salen con el puntero sobre el árbol; la de la carpeta
  que contiene lo elegido queda siempre. Sin el foco en el árbol, la selección va un paso más clara.
- Las acciones de una fila del lateral flotan sobre el final del nombre, como el cierre de una
  pestaña: salen con el puntero o el teclado y no reservan sitio. La fila que tiene la parada de
  tabulación del árbol las pone al alcance de Tab. El menú de una colección o carpeta va por grupos:
  una línea por sección de su pestaña, renombrar y lo de la app, borrar.
- Crear dentro de algo es solo del botón (+): en cada colección y carpeta, también en las de
  Documentos y Modelos, y al final de la barra de secciones de la pestaña de una colección o
  carpeta. Su menú lista los tipos, sin «Nuevo», un separador y «Carpeta»: «Request HTTP» y
  «Request GraphQL»; «Mensaje WebSocket», «Mensaje Socket.IO» y «Operación GraphQL»; «Documento»;
  «Modelo» y, en Request, «Respuesta». Solo los iconos de los tipos de request y de mensaje llevan color (HTTP en azul), en
  este menú y en el (+) de la tira de pestañas. Lo creado aparece al instante con su carpeta
  abierta y el nombre en edición.
- El envío lee lo que curl lee: un `100 Continue` que nadie pidió se salta, y una cabecera mal escrita
  (fin de línea sin CR, plegada, espacio antes de «:», longitud repetida) se arregla para leerla y se
  enseña como llegó; por un proxy o en HTTP/2, no. Un redirect a algo que no es HTTP no se sigue: el
  3xx es la respuesta, y la ventana, la CLI y el MCP dicen a dónde iba.
- Un envío que falla dice hasta dónde llegó. Si un servidor lo recibió y lo redirigió a una dirección
  que no responde, lo dice así y no como un servidor al que no se llegó. Un body `br` o `zstd`
  cortado se enseña con lo que trajo, marcado como incompleto; lo que sobra tras el final de un
  `deflate` se descarta.
- Una cookie vuelve al servidor con los bytes que él escribió, aunque no sean UTF-8.
- Crear, renombrar, mover o borrar algo de colecciones, documentos, entornos y conexiones se ve en
  el mismo gesto; el disco va detrás, en orden. Un rechazo se deshace junto con lo que dependía de
  él, y el aviso lo nombra. Cerrar la ventana o dejar el origen espera lo pendiente.
- Una carpeta de colecciones nueva entra tras la última carpeta de su nivel y, si no hay ninguna,
  antes de los requests o mensajes; una colección nueva, al final. Igual desde la app y desde el
  MCP, y la fila aparece ya en su sitio. El orden que ya había no se toca, ni cambia al importar.
- Tablas de clave y valor: en reposo cada celda es una línea, lo que no cabe acaba en «…» y el texto
  entero sale al apuntar, salvo el de un secreto. La celda con el foco se abre en todas sus líneas
  (hasta diez; después se desplaza) y se cierra al salir. La tabla Path es la misma que la Query.
- Fijar: cada persona fija colecciones de la raíz y, en Documentos, carpetas y documentos, desde el
  menú de la fila. Lo fijado va arriba de su nivel, en el orden a mano, con la marca. Arrastrar
  reordena dentro de su grupo; soltar en el otro lo deja en el hueco más cercano del propio. Se guarda
  por workspace en `.mandor/pins/`, por id: no se sincroniza, no se exporta y no llega a la CLI ni al
  MCP. Lo borrado se olvida y un archivo ilegible vale como vacío. Búsqueda y filtro no cambian.
- Crear un entorno lo abre al momento, vacío, en el diálogo de entornos.

## Idiomas

Inglés (la base), español, chino simplificado, hindi, portugués de Brasil, francés, alemán, japonés,
ruso y coreano. Un idioma nuevo es solo datos, en las dos apps a la vez:

1. Carpeta `packages/i18n/src/lang/<código>/` con los mismos temas que `en/`. Cada idioma dice
   todas las claves del inglés; una variante regional (`pt-BR` junto a `pt`) solo las que cambia.
   Los plurales llevan las formas que `Intl.PluralRules` da a ese idioma (`_one`, `_few`,
   `_many`, `_other`…). El generador exige las que alcanza un número pequeño; la que falte cae
   en `_other`.
2. Una fila en `INTERFACE_LANGUAGES` (`packages/schema/src/preference/interface-languages.ts`),
   con su nombre en su propio idioma y su dirección (`ltr` o `rtl`). El selector de Configuración,
   la preferencia y la ventana la leen de ahí. Un test compara la tabla con las carpetas.
3. `npm run i18n` regenera el registro tipado.
4. Si Monaco trae ese idioma (`monaco-editor/nls/lang/<código>.js`), una entrada en `BUNDLES` de
   `packages/ui/src/editor/editor-messages.ts`, que carga solo la ventana leída en él. Sin ella,
   los textos del editor quedan en inglés (hindi).
5. Las palabras de control de versiones de ese idioma en
   `packages/i18n/tests/support/interface-vocabulary.ts`, solo las que no significan otra cosa.

Lo que ya está resuelto:

- Cada proceso tiene en memoria solo el idioma que lee: `loadMessages` carga su trozo y
  `releaseOtherMessages` suelta los demás.
- Quien no ha elegido idioma abre en el del sistema si está en la tabla (`pt-PT` es `pt`,
  `zh-Hans-CN` es `zh`; el chino tradicional no lo es y abre en inglés). No se guarda: la sigue
  hasta que la persona elige.
- Una frase sobre un solo elemento tiene su propia clave, sin número ni forma `_one`: hay idiomas
  sin singular y en ruso esa forma cubre también el 21.
- Inter trae cirílico; IBM Plex Mono lo carga aparte en cada peso.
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
