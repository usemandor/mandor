# 1.5.0 — A connection may be a stream of server-sent events, an MQTT or STOMP broker, or a gRPC server.

The same file as 1.4.0, version 1. A minor: it adds optional keys and a value, and takes nothing a
file said.

- The `transport` of a connection may be `sse`: server-sent events. Its `url` is an `http` or an
  `https` one, and the connection only receives.
- A connection of that transport may carry `sse`, with `maximumMessageSizeKiB`, the largest event
  it accepts, and `verifyCertificate`. Without them it follows what the app says for a WebSocket.
- The `transport` of a connection may be `mqtt`. Its `url` is an `mqtt`, `mqtts`, `ws` or `wss`
  one. It may carry `mqtt`, with the protocol version (5 or 3.1.1), the client id, the session,
  the keepalive, the last will, the user properties of the CONNECT, the ALPN protocols, the
  largest packet it accepts and whether it checks the certificate.
- A connection may carry `subscriptions`: each with its `destination`, whether it is `enabled`,
  a `color` and, under `mqtt`, the QoS and the MQTT 5 options.
- A collection of `Mandor Realtime` may hold items of the kind `mqtt`: a message with its `topic`,
  `qos`, `retain` and MQTT 5 `properties`.
- The `transport` of a connection may be `stomp`. Its `url` is a `stomp`, `stomps`, `ws` or `wss`
  one. It may carry `stomp`, with the protocol version (negotiated, 1.2, 1.1 or 1.0), the virtual
  host, the heartbeats each way, the largest frame it accepts and whether it checks the
  certificate. A subscription of it may say, under `stomp`, its `ack` mode and `headers`.
- A collection of `Mandor Realtime` may hold items of the kind `stomp`: a message with its
  `destination`, `headers` and `receipt`.
- The `transport` of a connection may be `grpc`. Its `url` is a `grpc` or `grpcs` one. It may
  carry `grpc`, with the id of a definition of the workspace, the authority, the deadline of a
  call, whether a message writes its default values, how often the channel is pinged, the largest
  message it accepts and whether it checks the certificate.
- A collection of `Mandor Realtime` may hold items of the kind `grpc-message`: a message with the
  `method` it is sent to, as `package.Service/Method`.
- A connection of `transport: socketio` may carry `verifyCertificate` in `socketio`. Without it the
  certificate is checked, as before, unless the app says otherwise.
- A workspace of Request may hold requests of `kind: grpc`, with their call under `grpc`.
- A workspace of either app may hold `grpcDefinitions`: the texts of the `.proto` files its calls
  are written against.
- A reader of 1.4.0 refuses a file that holds any of these, and reads every other one.

## What it covers

- `workspace.schema.json`: the JSON Schema (Draft 7) of the file, one branch for each app. It is
  what `mandor schema` writes.
- `examples/`: the complete file each app writes, ready to copy.
- `conformance/`: files a reader must accept and files it must refuse, and `cases.json`, which says
  of each one whether it is valid and where its first problem is. A refusal marked
  `schemaCannotSay` breaks a rule about a value that a JSON Schema cannot say: a validator of the
  schema accepts that file, and a reader of the format refuses it.
- `SHA256SUMS`: the sum of every other file of the revision, as `sha256sum` writes it.
- `LICENSE`: Apache-2.0, the license of everything in this folder.

## What does not change

A published revision never changes. A correction, a new optional key or a new format is another
revision, published at its own address.
