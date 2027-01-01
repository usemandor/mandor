# `@mandor/grpc`

El motor de gRPC de las dos apps: lee un contrato, dice qué servicios y métodos tiene y llama a uno de cualquiera de los cuatro tipos. Su vara es no afirmar nada que la red no haya confirmado. No toca disco, no lee variables de entorno y no guarda nada: todo entra por parámetro.

## Arquitectura

```mermaid
flowchart LR
    Proto["Textos .proto"] --> Load["loadProtoContract"] --> Contract["Contrato"]
    Server["Servidor"] --> Reflection["loadReflectionContract"] --> Contract
    Contract --> Call["startGrpcCall"]
    Request["URL, metadata, TLS, proxy"] --> Call --> Reports["metadata, sent, message, end"]
    Request --> Channel["openGrpcChannel"] --> Call
```

- `contract/` — un contrato desde textos `.proto` o desde los descriptores de un servidor: servicios, métodos, campos y un ejemplo vacío de cada entrada. Los ficheros de Google que un contrato suele importar (`google/protobuf`, `google/api`, `google/rpc`, `google/type`) ya vienen.
- `json/` — la traducción entre JSON y protobuf según el mapeo de proto3. Un campo que no existe o un valor que no cabe es un `MessageError` con su ruta; nada se descarta en silencio.
- `reflection/` — el contrato que publica el propio servidor, por `v1` o, solo si no existe, `v1alpha`. Con `services` lee solo esos, sin pedir la lista. Todo servicio listado o nombrado acaba en el contrato o en `missing`, y no se pregunta por lo que un archivo ya trajo.
- `call/` — una interfaz para unary, streaming de servidor, de cliente y bidireccional: `send`, `end`, `cancel`, `dispose` y los informes.
- `channel/` — una conexión que se abre, se mira y lleva varias llamadas.
- `network/`, `wire/`, `metadata/` — cómo se marca la llamada a la red, qué se observa de lo que contestó y la metadata en los dos sentidos.

`@grpc/grpc-js` y `protobufjs` se cargan con `import()` al primer uso.

## El canal

`openGrpcChannel(conexión, onState)` abre una conexión que se queda, y `channel.call(…)` hace sobre ella las mismas llamadas, con los mismos informes y errores. `startGrpcCall` es un canal de una sola llamada: hay un solo camino.

- Abre cuando HTTP/2 y TLS están negociados con el servidor, no cuando hay un socket. Si no llega, rechaza con un `ChannelOpenError` cuyo `end` trae el `failure` y las palabras que daría una llamada. `signal` abandona la apertura.
- `onState` dice `open`, `down` (con `goaway`, `lost` o `keepalive` y sus palabras) o `closed`. Un canal caído no vuelve: quién y cuándo reintenta lo decide quien lo usa. Las llamadas que estaban en la red acaban por lo que les pase; las nuevas, al instante.
- Con todos los streams del servidor ocupados, la llamada espera y lo dice con `onWaiting`; nada suyo consta como enviado hasta que sale, y su deadline corre.
- `check()` manda un PING; sin respuesta en el plazo (5 s) el canal cae con `keepalive`. Con `keepaliveMs`, el canal los manda solo, también sin llamadas, y espera 20 s.
- `close()` cancela las llamadas, se despide y resuelve cuando no queda socket.
- La reflection acepta `channel` y pregunta por él, sin marcar otra vez.

## Lo que dice el final de una llamada

`source` distingue el estado que puso el servidor (`server`) del que puso el cliente (`client`): sin conexión, plazo cumplido, cancelación, un corte del servidor sin estado o una respuesta que no era gRPC, con su estado HTTP. Un corte que nadie pidió se cuenta como plazo si este ya se cumplió, como hace grpc-go; si no, se dice que fue el servidor. `failure` nombra por qué no se llegó a hablar: nombre que no resuelve, puerto cerrado, espera de conexión agotada, proxy, proxy que pide credenciales (407), certificado no confiable, certificado de cliente, TLS contra un puerto sin él o al revés, o algo que no habla HTTP/2. Un puerto TLS al que se habla sin él y un servidor que cuelga sin decir nada hacen lo mismo en la red: de ambos se cuenta solo que la conexión se cerró antes de cualquier HTTP/2. De un proxy que falla se dice su host y puerto, nunca quién pide, y qué contestó o por qué no se llegó a él.

Lo que llega y no es gRPC tiene siempre código y palabras, y nada se pierde callado: un mensaje comprimido que no se puede abrir o uno partido por el final de la respuesta son `INTERNAL`, y lo que se recibió se entrega como `unreadable`; un `grpc-status` que no es un número y un 200 que no es `application/grpc` son `UNKNOWN` (`call/wire-fault.ts`).

Un mensaje consta como `sent` cuando salió por la conexión; si la llamada acabó antes, como `unsent`. No hay reintentos ni `waitForReady`.

## Límites y valores por defecto

- Sin deadline salvo que la petición lo pida; cero es ninguno.
- La lectura por reflection sí lo tiene: 30 s por defecto, cero es ninguno. Al vencer dice que el servidor no contestó.
- Espera de conexión de 10 s, con su propio motivo. Keepalive apagado salvo que se pida.
- Recepción de hasta 100 MiB por mensaje; el límite de 4 MiB de la biblioteca nunca se aplica.
- El proxy es el de la petición y solo `http://` (CONNECT).
- Un certificado, llave o `.p12` de cliente que no sirve es un `ClientCertificateError` antes de marcar: `client-certificate`, o `tls-passphrase` si la clave no abre la llave. Una CA ilegible Node la acepta sin confiar en nada: llega como certificado no confiable.
- Nada sale por la consola: el registro de `@grpc/grpc-js` va apagado y lo que falla lo dice la llamada.

## Lo que depende de dentro de `@grpc/grpc-js`

La versión va fijada y los tests lo vigilan. La biblioteca no dice quién puso un estado, llama cancelación al corte del servidor, descarta los mensajes pendientes al acabar en error y da por escrito un mensaje que no salió: todo eso se lee aparte, observando la conexión (`wire/`). Además se tocan piezas internas: el nombre de servidor TLS cuando la dirección es una IP, la parada de las reconexiones al cerrar y, en un canal, su sesión HTTP/2 (GOAWAY, PING y límite de streams) y las palabras de una conexión que no llegó (`network/library-internals.ts`). La biblioteca reconecta por su cuenta y cuelga un canal ocioso: lo primero lo impiden las credenciales, que dejan de marcar en cuanto el canal está abierto, y lo segundo su plazo de inactividad puesto al máximo. Cerrar un canal antes de que haya conectado no basta: la biblioteca conecta igual, así que las credenciales dejan de marcar en cuanto la conexión se suelta (`network/dial-while-wanted.ts`).
