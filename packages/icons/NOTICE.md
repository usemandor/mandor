# NOTICE — @mandor/icons

Las geometrías de 86 de las 112 intenciones del registro se toman de
[`@vscode/codicons`](https://github.com/microsoft/vscode-codicons) 0.0.46-24, obra de Microsoft,
con licencia [CC-BY-4.0](licenses/codicons.txt). La geometría se usa verbatim desde el paquete
fijado; este paquete no redistribuye los SVG del proveedor ni su fuente tipográfica.

Intenciones con otra fuente (no provienen de Codicons):

| Intención             | Origen                  | Motivo                                                                 |
| --------------------- | ----------------------- | ---------------------------------------------------------------------- |
| `http`                | propia                  | sello con el texto del protocolo; Codicons no lo ofrece                |
| `json`                | propia                  | su nombre con la O hecha de llaves; solas, las llaves son variables    |
| `environment`         | propia                  | llaves con un igual: las variables y el valor que toman                |
| `import`              | propia                  | bandeja con flecha que entra; el gesto de traer un documento, no bajar |
| `export`              | propia                  | bandeja con flecha que sale; el gesto de llevar un documento, no subir |
| `graphql`             | propia                  | hexágono con su triángulo, el gesto del lenguaje; Codicons no lo tiene |
| `origin-azure`        | simple-icons            | marca oficial del servidor, llevada a 16×16                            |
| `origin-bitbucket`    | simple-icons            | marca oficial del servidor, llevada a 16×16                            |
| `origin-gitlab`       | simple-icons            | marca oficial del servidor, llevada a 16×16                            |
| `transport-grpc`      | propia                  | del símbolo de gRPC: dos rombos y la flecha                            |
| `transport-mqtt`      | simple-icons            | marca oficial del protocolo, llevada a 16×16                           |
| `transport-socketio`  | simple-icons            | marca oficial del protocolo, llevada a 16×16                           |
| `transport-sse`       | propia                  | SSE no tiene logo: sus letras y una flecha de una vía                  |
| `transport-stomp`     | propia                  | de la bota del logo de STOMP                                           |
| `transport-websocket` | propia                  | a partir del símbolo de WebSocket                                      |
| `corner-radius`       | derivada de `square`    | esquina con radio; Codicons no ofrece el radio de esquina              |
| `wrap-text-off`       | derivada de `word-wrap` | variante «apagado»; Codicons no la ofrece                              |
| `console`             | derivada de `terminal`  | el `terminal` de Codicons, de su rejilla de 24 a la de 16              |
| `docs`                | propia                  | libro abierto con una hoja que se mueve; Codicons no lo ofrece         |
| `form`                | propia                  | campos de formulario; Codicons no lo ofrece                            |
| `format`              | derivada de `wand`      | la varita de Codicons con cada chispa en su trazo, para moverlas       |
| `generate`            | propia                  | dos piezas enlazadas: del esquema sale el ejemplo                      |
| `send-filled`         | propia                  | avión de enviar relleno, el de la acción principal de la barra         |
| `text`                | propia                  | la T del texto plano; Codicons no la ofrece                            |
| `urlencoded`          | propia                  | pares clave y valor unidos por &; Codicons no los ofrece               |
| `params`              | propia                  | el mismo &: los pares que lleva una dirección                          |

Las derivadas son obras derivadas del arte CC-BY-4.0 del proveedor; las de
[simple-icons](https://github.com/simple-icons/simple-icons) son CC0 1.0; las propias son obra
original de Mandor (MIT). Las marcas son de sus dueños y aquí solo nombran el protocolo o el
servidor.

La correspondencia intención por intención, con hash de la fuente usada, vive en
[`icon-sources.json`](../icon-sources.json). El empaquetado de las dos apps distribuye este
aviso con el producto.
