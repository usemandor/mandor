# NOTICE — @mandor/icons

Las geometrías de 105 de las 127 intenciones del registro se toman de
[`@vscode/codicons`](https://github.com/microsoft/vscode-codicons) 0.0.46-24, obra de Microsoft,
con licencia [CC-BY-4.0](licenses/codicons.txt). La geometría se usa verbatim desde el paquete
fijado; este paquete no redistribuye los SVG del proveedor ni su fuente tipográfica.

Intenciones con otra fuente (no provienen de Codicons):

Un icono se busca primero en Codicons. El motivo de cada fila es el `reason` del manifiesto, que
además nombra en `considered` los Codicons que se miraron.

| Intención             | Origen                 | Motivo                                                                                                              |
| --------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `http`                | propia                 | globe dice la red o la web, no el protocolo; el dibujo lleva sus siglas.                                            |
| `json`                | propia                 | sus llaves solas dicen variables en Mandor, así que JSON lleva además su nombre.                                    |
| `environment`         | propia                 | en Mandor una variable se escribe entre llaves, y {=} dice las variables y el valor que toman.                      |
| `import`              | propia                 | download dice bajar y chat-import es de un chat; la bandeja dice traer un documento.                                |
| `export`              | propia                 | export es una flecha suelta y share dice compartir; la bandeja hace pareja con la de importar.                      |
| `graphql`             | propia                 | es la marca del lenguaje, un hexágono con su triángulo, y ningún Codicon la dibuja.                                 |
| `origin-bitbucket`    | simple-icons           | es la marca del servidor, y repo no dice cuál de ellos.                                                             |
| `origin-gitlab`       | simple-icons           | es la marca del servidor, y repo no dice cuál de ellos.                                                             |
| `transport-grpc`      | propia                 | es la marca del protocolo; server-process dice un proceso, no gRPC.                                                 |
| `transport-mqtt`      | simple-icons           | es la marca del protocolo; broadcast dice emitir, no MQTT.                                                          |
| `transport-socketio`  | simple-icons           | es la marca de la biblioteca; plug dice conectar, no Socket.IO.                                                     |
| `transport-sse`       | propia                 | broadcast dice emitir, no SSE, que no tiene logo: van sus siglas y una flecha.                                      |
| `transport-stomp`     | propia                 | es la bota del protocolo, en línea como el resto; server-process dice un proceso, no STOMP.                         |
| `transport-websocket` | propia                 | es la marca del protocolo; plug dice conectar, no WebSocket.                                                        |
| `console`             | derivada de `terminal` | es terminal, que el paquete trae en un lienzo de 24; aquí va redibujado en el de 16.                                |
| `docs`                | propia                 | book es demasiado simple: ni líneas ni la hoja que el riel pasa.                                                    |
| `markdown`            | propia                 | markdown trae la M y la flecha sueltas; dentro de su marco son el símbolo de Markdown que se reconoce en una lista. |
| `form`                | propia                 | table es una rejilla de datos, no los campos de un formulario.                                                      |
| `format`              | derivada de `wand`     | es wand con cada chispa en su propio trazo, para que el riel las mueva.                                             |
| `view-grid`           | derivada de `layout`   | layout dice los paneles de una ventana, table una tabla y extensions las extensiones; van cuatro cajas de layout.   |
| `urlencoded`          | propia                 | percentage y symbol-parameter son demasiado simples; el & dice pares clave y valor.                                 |
| `params`              | propia                 | percentage y symbol-parameter son demasiado simples; el & dice los pares de una dirección.                          |

Las derivadas son obras derivadas del arte CC-BY-4.0 del proveedor; las de
[simple-icons](https://github.com/simple-icons/simple-icons) son CC0 1.0; las propias son obra
original de Mandor (MIT). Las marcas son de sus dueños y aquí solo nombran el protocolo o el
servidor.

La correspondencia intención por intención, con hash de la fuente usada, vive en
[`icon-sources.json`](../icon-sources.json). El empaquetado de las dos apps distribuye este
aviso con el producto.
