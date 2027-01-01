# Workspace file

One whole workspace in one `.mandor.yaml`. Importing it always makes a new workspace:

- the person, in its app: **Import a workspace**;
- `mandor import shop.mandor.yaml --new-workspace`;
- `import_document` with `newWorkspace`, its name or `""` for the one in the file.

Use it for a new project with its environments, docs or connections in one go. Items for a workspace
that exists: MCP tools, or import the API document.

## Steps

1. Start from the file below of the right app.
2. Unsure of a field: look it up, never guess. `mandor schema` prints the JSON Schema. A complete file
   of each app, every kind and field:
   [Request](https://usemandor.com/schemas/workspace/1.5.0/examples/request.mandor.yaml),
   [Realtime](https://usemandor.com/schemas/workspace/1.5.0/examples/realtime.mandor.yaml).
3. `mandor validate shop.mandor.yaml --strict --json`. Reads that one file; no network. Fix each
   problem at its `line` and `column`. Run again.
4. Done when exit is 0, `valid` is true and `problems` is empty. Only then import it or hand it
   over, as the person asked.
5. Tell the person: which app it is for, which secrets to type, which scripts to approve.

Exit 1: the file has problems. Exit 2: wrong command, or the file cannot be read. Always `--strict`:
without it a key the format does not list is only a warning, and the app drops that key.

No shell: say the file was not validated.

## Request: `app: sync`

```yaml
mandor: workspace
formatVersion: 1
app: sync
workspace:
    name: Shop
environments:
    - id: staging
      name: Staging
      variables:
          - { name: baseUrl, value: 'https://api.shop.test', enabled: true, secret: false }
          - { name: clientSecret, value: '', enabled: true, secret: true }
globals:
    - { name: pageSize, value: '10', enabled: true, secret: false }
graphqlSchemas:
    - id: shop
      name: Shop
      sdl: |
          type Query { total(days: Int!): Int! }
models:
    - { name: Error, schema: '{ "type": "object", "required": ["error"] }' }
responses:
    - name: Unauthorized
      status: '401'
      contentType: application/json
      body: '{ "error": "no token" }'
      schema: '{ "$ref": "Error" }'
collections:
    - name: Orders
      auth: { type: bearer, token: '{{token}}' }
      items:
          - kind: request
            name: Login
            body:
                method: POST
                url: '{{baseUrl}}/login'
                auth: { type: none }
                body:
                    type: urlencoded
                    fields:
                        - { key: client_id, value: shop }
                        - { key: client_secret, value: '{{clientSecret}}' }
                scripts:
                    onResponse:
                        source: mandor.variables.set('token', mandor.response.json().access_token);
          - kind: request
            name: Create order
            tags: [smoke]
            body:
                method: POST
                url: '{{baseUrl}}/shops/:shop/orders'
                pathParams:
                    - { key: shop, value: lima }
                query:
                    - { key: debug, value: 'true', enabled: false, description: Traces the order }
                body:
                    type: json
                    content: |-
                        { "item": "book", "count": 1 }
                examples:
                    - name: Created
                      status: '201'
                      contentType: application/json
                      body: '{ "id": "ord-1" }'
                      schema: '{ "type": "object", "required": ["id"] }'
                    - { $ref: Unauthorized }
                scripts:
                    onResponse:
                        source: |-
                            mandor.test('is 201', () => {
                                mandor.expect(mandor.response.status).to.equal(201);
                            });
      folders:
          - name: Reports
            items:
                - kind: graphql
                  name: Order total
                  body:
                      url: '{{baseUrl}}/graphql'
                      schema: shop
                      graphql:
                          query: 'query Total($days: Int!) { total(days: $days) }'
                          variables: '{ "days": 7 }'
                          operationName: Total
      sequence: [item, folder, item]
docs:
    - name: readme.md
      text: |
          ---
          title: Shop
          ---
          # Shop
```

## Realtime: `app: async`

```yaml
mandor: workspace
formatVersion: 1
app: async
workspace:
    name: Shop live
environments:
    - id: staging
      name: Staging
      variables:
          - { name: token, value: '', enabled: true, secret: true }
connections:
    - id: orders
      name: Orders
      transport: websocket
      url: wss://live.shop.test/orders
      headers:
          - { key: Authorization, value: 'Bearer {{token}}' }
      environmentId: staging
    - id: chat
      name: Chat
      transport: socketio
      url: https://live.shop.test
      headers: []
      environmentId: null
      socketio: { version: v4, namespace: /chat, auth: { token: '{{token}}' } }
    - id: graph
      name: Graph
      transport: graphql
      url: wss://live.shop.test/graphql
      headers: []
      environmentId: staging
      graphql: { protocol: auto, connectionParams: '{ "token": "{{token}}" }' }
collections:
    - name: Orders
      items:
          - kind: message
            name: Ping
            body:
                payload: '{ "type": "ping" }'
                payloadType: json
          - kind: socketio
            name: Join
            body:
                event: room:join
                payload: '{ "room": "orders" }'
                payloadType: json
          - kind: operation
            name: On order
            body:
                graphql:
                    query: 'subscription OnOrder { orderCreated { id } }'
                    variables: ''
```

## Rules of the format

- `formatVersion: 1`, a number. Not the app version, not the revision of the contract. App 0.1.0
  exported this same format with a `2`: change it to `1`. Newer than 1 from any other app: do not
  touch it, the CLI and the app need an update.
- `app` decides the item kinds: `sync` takes `request` and `graphql`; `async` takes `message`
  (WebSocket), `socketio` (Socket.IO), `mqtt` (MQTT), `stomp` (STOMP), `grpc-message` (gRPC) and `operation` (GraphQL). One kind of the other app: whole file refused. `connections` only in `async`.
- Item: `kind`, `name`, `tags`, `body`. Every field an MCP tool takes goes inside `body`. So the HTTP
  body of a request is `body.body`, with a `type`: `none`; `json`, `text`, `xml` with `content`;
  `urlencoded`, `form` with `fields`; `binary` with no `file`. A `form` field with `kind: file` has
  `value: ''`: no file, path or file name goes in a workspace; the person picks it in the app.
- Variable: all four keys, `name`, `value`, `enabled`, `secret`. `value` is text: quote numbers and
  booleans.
- Secret variable: only in `environments` and `globals`, always with `value: ''`. A secret anywhere
  else is refused.
- `headers`, `query`, `pathParams`, `fields` and, in a connection, `params` (its query): lists of
  lines, never maps. Line: `key`, `value`; optional `enabled`, `description`, `required`, `schema`,
  `meta`. Absent `enabled` is on. In `query` and `params`, `bare: true` with `value: ''` sends the
  name with no `=` (`?wsdl`).
- `graphql.variables`, `connectionParams`, `payload`, `content`: text, not YAML objects.
- `payloadType`: `json`, `text`, or `binary`. A binary payload is sent as bytes, read as
  `binaryEncoding` says: `text` (UTF-8, the default, left out), `base64` or `hex`.
- A `message` may say its `channel`. A `socketio` item says its `event` only when it is not its
  `name`, and may say `expectAck`: `{ enabled, timeoutMs }`.
- Ids of `environments`, `connections`, `graphqlSchemas`: lowercase letters, digits, `-`; each is
  unique in its list, or the file is refused.
- Connection needs `id`, `name`, `url`, `headers`, `environmentId` (an id of `environments`, or
  `null` to follow the environment of the app window; in the CLI, the workspace default). `transport` absent is `websocket`. Its group (`websocket`, `socketio`, `graphql`, `sse`, `mqtt`, `stomp`, `grpc`)
  and each key in it are optional. `websocket` and `graphql` dial `ws:` or `wss:`; `socketio` and
  `sse` dial `http:` or `https:`; `mqtt` dials `mqtt:`, `mqtts:`, `ws:` or `wss:`; `stomp`
  dials `stomp:`, `stomps:`, `ws:` or `wss:`; `grpc` dials `grpc:` or `grpcs:`.
- An `mqtt` item says its `topic`, and may say `qos`, `retain` and `properties`. An `mqtt` connection
  may list `subscriptions`: `{ destination, enabled, color?, mqtt? }`.
- A `stomp` item says its `destination`, and may say `receipt` and `headers`. A `stomp` connection
  may list `subscriptions`: `{ destination, enabled, color?, stomp? }`, `stomp` being
  `{ ack?, headers? }`.
- A `grpc-message` item says its `method`, `package.Service/Method`.
- Also carried, all optional: `settings` of a request; `retry`, `keepalive`,
  `handshake` and `scripts` of a connection; `auth`, `headers`, `variables` and `scripts` of a
  collection or folder; `auth` and `variables` of `workspace`. Keys: in the schema.
- Order shown and run: every folder, then every item. To mix them: `sequence`, beside `items` and
  `folders`, with one bare word, `item` or `folder`, per child. The first `item` is the first of
  `items`, the first `folder` the first of `folders`, and so on.
- Folders nest at any depth, under `folders`.
- `models`: JSON Schemas with a name, called by it from any `schema` or `bodySchema`
  ([models.md](models.md)). `responses`, only in `sync`: answers with a name; a request calls one
  with `{ $ref: Name }` and no more, as one of its `examples`. Both take `folder`, as a doc does.
- Doc `name`: a file name ending in `.md`, unique among docs with upper and lower case taken as one
  (`Notes.md` and `notes.md` are one file). Its title is the `title` of the front matter of its
  `text`, else its file name: a `title` key beside `name` is accepted and not used.
- Doc `folder`: the titles of the folders it is filed in, the outermost first, as in
  `folder: [Guides, Setup]`. Without it the doc is at the top. `docs` is read in the order written.
- File of a body: path from the folder that holds `mandor.yaml`, `/` between segments, no `..`, no drive.
