# Realtime: WebSocket, Socket.IO, GraphQL, Server-Sent Events, MQTT, STOMP, gRPC

A Realtime workspace holds **connections** (where to dial) and, in collections, **saved items** (what
to send). One open connection sends the items of its kind.

| `transport` | `url`                                      | Sends                             | Create items with          |
| ----------- | ------------------------------------------ | --------------------------------- | -------------------------- |
| `websocket` | `ws://`, `wss://`                          | messages: text, JSON, binary      | `create_message`           |
| `socketio`  | `http://`, `https://`                      | events, with ack                  | `create_socketio_message`  |
| `graphql`   | `ws://`, `wss://`                          | queries, mutations, subscriptions | `create_graphql_operation` |
| `sse`       | `http://`, `https://`                      | nothing: it only receives         |                            |
| `mqtt`      | `mqtt://`, `mqtts://`, `ws://`, `wss://`   | messages published to a topic     | `create_mqtt_message`      |
| `stomp`     | `stomp://`, `stomps://`, `ws://`, `wss://` | messages sent to a destination    | `create_stomp_message`     |
| `grpc`      | `grpc://`, `grpcs://`                      | messages written to a method      | `create_grpc_message`      |

Same cycle as Request: create, `test_connection`, read, fix.

An `sse` connection takes no `send`: give `waitFor` a number of `messages`, or the `event` name the
server gives. A named event is judged by the `incoming` Socket.IO message of that `event`; one with
no name, as a WebSocket frame that names no channel.

An `mqtt` connection asks for its `subscriptions` when it opens, and `test_connection` publishes once
they are answered. `waitFor.event` is a topic or a filter with `+` or `#`, and an arrival is judged by
the `incoming` MQTT message of its `topic`. A subscription the broker refused fails the test with
`subscribe`; a publish it refused, with `publish`. "Confirmed" means the broker took it, never that
someone received it. The will is published only on a real drop, not when the test closes.

A `stomp` connection subscribes to its `subscriptions` when it opens, and `test_connection` sends once
they are answered. `waitFor.event` is a destination, as a message names it or as a subscription asked
for it (`/topic/a.*`), and an arrival is judged by the `incoming` STOMP message of its `destination`.
An ERROR of the broker closes the connection, as STOMP says; a subscription it refused fails the test
with `subscribe`. A message asks for a receipt unless `receipt` is `false`, and "confirmed" means the
broker took it, never that someone received it. A test does not answer `ack` or `nack`.

A `grpc` connection opens a channel, and each message calls its `method`, of `definition` or,
without one, of what the server says by reflection. Unary and server streaming: one call per
message. Client streaming and bidirectional: the messages of a method share one call, whose sending
ends after the last; a bidirectional one with `waitFor` stays open until it is met or the server is
quiet for 2 s. The headers of the connection are the metadata of every call. `waitFor.messages`
counts what the server answers. A method that does not stream back and never ends fails with `ack`;
a call this side ended (deadline) or that was cut, with `call`; with `strict` and no test, a status
other than OK, with `status`. A call still alive when the test ends is cancelled after it is judged,
so each call says how it ended.

## Set up

```json create_workspace
{ "origin": "Local", "app": "realtime", "name": "Shop live" }
```

```json create_environment
{
    "workspace": "Shop live",
    "name": "Local",
    "variables": [{ "name": "baseUrl", "value": "ws://localhost:3000" }]
}
```

```json update_workspace
{ "workspace": "Shop live", "expectedHash": "<hash of Shop live>", "defaultEnvironment": "Local" }
```

```json create_collection
{ "workspace": "Shop live", "name": "Events", "description": "Events of an order, both ways." }
```

## Messages

`payload` of a `json` message is the JSON itself or its text; `text` and `binary` take a string.
`schema` is the JSON Schema it promises: `test_connection` checks what it sends,
and what arrives on the channel or event of an `incoming` message, and AsyncAPI export carries it.
`strict: true` fails the test when either differs (`contract`) or could not be checked
(`contract-unchecked`, read `contract.note`). A frame is judged whole, whatever its size; on
Socket.IO the payload of an event is judged whatever its form: object, list (also that of several
arguments), number or text.

A WebSocket frame that names no `event` belongs to no channel. A JSON object like that is read
against every `incoming` message with a `schema` and no `channel`, as AsyncAPI reads a channel of
several messages: `contract.message` names the one it meets. When it meets none, `contract.result` is
`unmatched`, `contract.tried` says how many were read, and `strict` fails. With none documented,
nothing is compared; a binary frame or plain text is never compared.

`direction` says who sends it: `outgoing` (default), the client, or `incoming`, the server, as an
event it pushes. Set it on **every** message the server sends. The AsyncAPI export writes `incoming`
as `action: send` and `outgoing` as `action: receive`, the voice of the server: unset, the contract
says the client sends it. `list_items` and `get_item` show `direction: "incoming"`.

```json create_message
{
    "parent": "<id of Events>",
    "name": "Ping",
    "payload": { "type": "ping" },
    "schema": {
        "type": "object",
        "required": ["type"],
        "properties": { "type": { "const": "ping" } }
    },
    "description": "Keeps the session alive. The server answers it."
}
```

```json create_message
{
    "parent": "<id of Events>",
    "name": "welcome",
    "payload": { "type": "welcome" },
    "direction": "incoming",
    "description": "First frame the server sends."
}
```

`payloadType` `binary` goes out as a binary frame, or a binary argument in Socket.IO.
`binaryEncoding` says how `payload` is written: `text` (default, sent as UTF-8), `base64` or `hex`;
one that cannot be read is not sent, and `test_connection` says so.

```json create_message
{
    "parent": "<id of Events>",
    "name": "Magic bytes",
    "payload": "ca fe ba be",
    "payloadType": "binary",
    "binaryEncoding": "hex"
}
```

Socket.IO: emitted as `event`, or as its name. With `expectAck` it waits for the server's ack, as
long as the `ackTimeoutMs` of the connection.

```json create_socketio_message
{
    "parent": "<id of Events>",
    "name": "Subscribe to order",
    "event": "order:subscribe",
    "payload": { "orderId": "{{orderId}}" },
    "expectAck": { "enabled": true, "timeoutMs": 5000 }
}
```

```json create_socketio_message
{
    "parent": "<id of Events>",
    "name": "order.updated",
    "payload": { "status": "paid" },
    "direction": "incoming"
}
```

GraphQL operation: `graphql` as in a GraphQL request. No url: the connection sends it. After a drop
only a subscription resumes. With `strict` and no test that ran, an operation the server refused (an
`error` frame, or `errors` in a `next`) fails the test with `graphql-errors`, as over HTTP.

```json create_graphql_operation
{
    "parent": "<id of Events>",
    "name": "Order changed",
    "graphql": {
        "query": "subscription OrderChanged { orderChanged { id status } }",
        "variables": "{}"
    }
}
```

A message made only to test (broken JSON, an unknown type) is no part of the contract: tag it
`check` and leave the tag out of the export ([import-export.md](import-export.md)).

```json create_message
{
    "parent": "<id of Events>",
    "name": "Error: invalid json",
    "payload": "{ nope",
    "payloadType": "text",
    "tags": ["check"]
}
```

MQTT: published to `topic`, which takes no `+` or `#`. `properties` are MQTT 5 only.

```json create_mqtt_message
{
    "parent": "<id of Events>",
    "name": "Lamp on",
    "topic": "home/lamp/set",
    "payload": { "on": true },
    "qos": 1,
    "retain": false
}
```

STOMP: sent to `destination`; `headers` are lines, and the content type follows `payloadType` unless a
`content-type` line says another.

```json create_stomp_message
{
    "parent": "<id of Events>",
    "name": "New order",
    "destination": "/queue/orders",
    "payload": { "id": 12 },
    "headers": [{ "key": "priority", "value": "9" }]
}
```

gRPC: written to the call of `method`, `package.Service/Method`. The payload is the request message
as JSON.

```json create_grpc_message
{
    "parent": "<id of Events>",
    "name": "Say hello",
    "method": "chat.Chat/Talk",
    "payload": { "text": "hello" }
}
```

Change them with `update_message`, `update_socketio_message`, `update_mqtt_message`,
`update_stomp_message`, `update_grpc_message`, `update_graphql_operation`.

## Connections

```json create_connection
{
    "workspace": "Shop live",
    "name": "Order events",
    "url": "{{baseUrl}}/events",
    "description": "Events of the orders. Send `Ping` to check it is alive."
}
```

```json create_connection
{
    "workspace": "Shop live",
    "name": "Order feed",
    "url": "http://localhost:3000",
    "transport": "socketio",
    "socketio": { "namespace": "/orders", "ackTimeoutMs": 5000 }
}
```

```json create_connection
{
    "workspace": "Shop live",
    "name": "Order graph",
    "url": "{{baseUrl}}/graphql",
    "transport": "graphql",
    "graphql": {
        "protocol": "graphql-transport-ws",
        "connectionParams": "{ \"token\": \"{{token}}\" }"
    }
}
```

```json create_connection
{
    "workspace": "Shop live",
    "name": "Order news",
    "url": "http://localhost:3000/events",
    "transport": "sse",
    "sse": { "maximumMessageSizeKiB": 512 }
}
```

Username and password of a broker go in `auth`, type `basic`; `mqtt` holds the rest (`version`,
`clientId`, `will`).

```json create_connection
{
    "workspace": "Shop live",
    "name": "Home broker",
    "url": "mqtt://localhost:1883",
    "transport": "mqtt",
    "mqtt": { "version": "5", "will": { "topic": "home/tester", "payload": "gone" } },
    "subscriptions": [{ "destination": "home/#", "enabled": true, "mqtt": { "qos": 1 } }]
}
```

STOMP takes its login and passcode the same way; `stomp` holds `version`, the virtual `host` and the
heartbeats. RabbitMQ asks for destinations under `/queue/` or `/topic/`.

```json create_connection
{
    "workspace": "Shop live",
    "name": "Order broker",
    "url": "stomp://localhost:61613",
    "transport": "stomp",
    "stomp": { "host": "/", "heartbeatInMs": 20000 },
    "subscriptions": [
        { "destination": "/queue/orders", "enabled": true, "stomp": { "ack": "client-individual" } }
    ]
}
```

gRPC takes host and port. `grpc` holds `definition`, `authority`, `deadlineMs`, `keepaliveMs` and the
rest. Save the `.proto` texts first, or leave `definition` out where the server answers reflection.

```json save_grpc_definition
{
    "workspace": "Shop live",
    "name": "Chat proto",
    "files": [
        {
            "path": "chat.proto",
            "text": "syntax = \"proto3\"; package chat; message Line { string text = 1; } service Chat { rpc Talk (stream Line) returns (stream Line); }"
        }
    ]
}
```

```json create_connection
{
    "workspace": "Shop live",
    "name": "Support chat",
    "url": "grpc://localhost:50051",
    "transport": "grpc",
    "grpc": { "definition": "<id of Chat proto>", "deadlineMs": 30000 }
}
```

Also `headers`, `params` (query of the dial), `auth`, `websocket`, `retry`, `keepalive`,
`handshake`. Read with `list_connections`, change with `update_connection`, delete with
`delete_items` (`connections`).

## Test it

```json list_connections
{ "workspace": "Shop live" }
```

`send`: ids of saved items, in order. `waitFor`: keep listening, for answers that come later or a
subscription. An `incoming` message is what you expect back: it is sent all the same if `send` names
it, so leave it out, and check what arrives with `onMessage` tests.

Nothing to `send`, `onMessage` script, no `waitFor`: it listens until nothing arrives for 2 s. A server
that speaks later than that: set `waitFor`.

```json test_connection
{ "id": "<id of Order events>", "send": ["<id of Ping>"], "waitFor": { "messages": 1 } }
```

A message goes only through its own transport:

```json test_connection fails
{ "id": "<id of Order events>", "send": ["<id of Subscribe to order>"] }
```

```text
websocket connection sends messages
```

Tests live in the scripts of the connection, on each message. Same rules as
[scripts.md](scripts.md).

```json update_connection
{
    "id": "<id of Order events>",
    "expectedHash": "<hash of Order events>",
    "scripts": {
        "onMessage": {
            "source": "if (mandor.message.direction === 'incoming') { mandor.test('answers the ping', () => { mandor.expect(mandor.message.text).to.include('ping'); }); }"
        }
    }
}
```

```json test_connection
{ "id": "<id of Order events>", "send": ["<id of Ping>"], "waitFor": { "messages": 1 } }
```

## Read the report

| Field      | Read                                                                                                                                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `passed`   | opened, all sent, `waitFor` met, tests green                                                                                                                                                                                                                                 |
| `verified` | a test looked. Not: judge `frames` yourself                                                                                                                                                                                                                                  |
| `failure`  | `error`, `send`, `ack` (none came, or a query got no answer), `publish`, `subscribe`, `call` (gRPC: ended here or cut), `tests`, `wait`, `closed` (hung up on an error, no test ran); strict adds `status` (gRPC not OK), `graphql-errors`, `contract`, `contract-unchecked` |
| `tests`    | each test, with its event                                                                                                                                                                                                                                                    |
| `frames`   | in order, with direction and `ms`; acks carry `replyTo`; long ones are cut                                                                                                                                                                                                   |
| `ended`    | why it stopped listening. Not a verdict: read `passed` and `failure`                                                                                                                                                                                                         |
| `error`    | why it did not open: `reason`, `message`, `closure`                                                                                                                                                                                                                          |

`send_request` and `run_collection` are for Request only. The connection does not stay open: live use
is in the app.
