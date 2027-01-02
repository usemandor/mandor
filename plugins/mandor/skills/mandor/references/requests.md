# Requests

HTTP, GraphQL and gRPC requests of a Request workspace. Realtime items: [realtime.md](realtime.md).

## Find before you create

`list_items` gives the tree with ids. `get_item` gives one request whole, with its `hash`. Reuse
the folder that fits. API document already exists: import it
([import-export.md](import-export.md)), do not retype it.

## Parts

| Field         | What it is                                                                    |
| ------------- | ----------------------------------------------------------------------------- |
| `url`         | `{{baseUrl}}/orders/:id`. `{{name}}` is a variable; `:id` a path param        |
| `method`      | `GET` when none                                                               |
| `query`       | lines; `bare: true` with no value sends `?wsdl`, without it `?wsdl=`          |
| `pathParams`  | lines, one per `:name` of the url; one not sent is kept empty                 |
| `headers`     | lines. Shared by many: put them on the collection or folder                   |
| `auth`        | absent: inherited. Set once on the collection                                 |
| `body`        | by `type`                                                                     |
| `bodySchema`  | JSON Schema of the request body. Goes into OpenAPI                            |
| `description` | markdown: what it does, rules, side effects ([docs.md](docs.md))              |
| `tags`        | pick requests in a run: `smoke`, `slow`                                       |
| `settings`    | only what differs from the app: `timeoutMs`, `followRedirects`, `validateTls` |
| `scripts`     | test lives here ([scripts.md](scripts.md))                                    |
| `operationId` | name of the operation in OpenAPI. Unique. Absent: from method and path        |
| `summary`     | its one line there. Without it: the name, unless the name is the route        |
| `examples`    | one per status ([examples.md](examples.md))                                   |

## Lines

`key`, `value`. Optional: `enabled` (`false` keeps it unsent), `description`, `required`, `schema`
(a JSON Schema), `meta` (what the value may be). `meta` values are **strings**; `enumValues` is comma
separated.

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Search orders",
    "url": "{{baseUrl}}/orders",
    "query": [
        {
            "key": "limit",
            "value": "20",
            "description": "Page size.",
            "meta": { "type": "integer", "default": "20", "min": "1", "max": "100" }
        },
        {
            "key": "status",
            "value": "paid",
            "enabled": false,
            "meta": { "enumValues": "pending,paid" }
        }
    ],
    "headers": [{ "key": "Accept-Language", "value": "en" }],
    "settings": { "timeoutMs": 5000 },
    "tags": ["smoke"]
}
```

A field sent replaces it whole. One header more: read, then send all. `examples` too: the whole list,
`[]` takes them away.

JSON sent in one line is saved laid out, and laid out it travels. A signed body, or JSON broken on
purpose: `"keepFormat": true`.

Big request: `"fields": ["body"]` in `get_item` answers only that, plus `name` and `hash`. Order of a
folder: one `move_node` with every `id` in its final order.

```json get_item
{ "id": "<id of Search orders>" }
```

```json update_request
{
    "id": "<id of Search orders>",
    "expectedHash": "<hash of Search orders>",
    "headers": [
        { "key": "Accept-Language", "value": "en" },
        { "key": "X-Request-Id", "value": "{{$uuid}}" }
    ]
}
```

Old hash is refused:

```json update_request fails
{ "id": "<id of Search orders>", "expectedHash": "0000", "name": "Find orders" }
```

```text
is not what you read
```

So are unknown fields. The answer names them; fix the name:

```json create_request fails
{ "parent": "<id of Orders>", "name": "Typo", "body": { "type": "json", "contenido": "{}" } }
```

```text
contenido
```

## Body

One object, by `type`. `content` of a `json` body is the JSON itself; send it as a string when it
carries a `{{variable}}` outside quotes or a number to keep exactly. `text` and `xml` take a string.
The same two forms go in `bodySchema`, every `schema`, and the `body` of an example.

```json create_request
{ "parent": "<id of Orders>", "name": "Body probe", "method": "POST", "url": "{{baseUrl}}/orders" }
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "body": { "type": "json", "content": { "sku": "{{sku}}" } }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "body": { "type": "xml", "content": "<order sku=\"tea\"/>" }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "body": { "type": "text", "content": "tea;2" }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "body": { "type": "urlencoded", "fields": [{ "key": "sku", "value": "tea" }] }
}
```

`form` is multipart. You never choose or name a file: a `kind: "file"` field has no `value` and a
`binary` body no `file`; the person picks each one in the app, on their machine, and it never goes to
the workspace. `send_request` and `run_collection` send what they picked; with none, the error names
the field: ask the person to choose it in the app. `local: {id}` is the app's: hand it back as read,
or leave it out. `contentType`, optional on any field, is the `Content-Type` of its part and takes
`{{var}}`; without it the type is worked out.

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "body": {
        "type": "form",
        "fields": [
            { "key": "note", "value": "{\"wrap\": true}", "contentType": "application/json" },
            { "key": "photo", "value": "", "kind": "file" }
        ]
    }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "body": { "type": "binary" }
}
```

```json update_request
{ "id": "<id of Body probe>", "expectedHash": "<hash of Body probe>", "body": { "type": "none" } }
```

## Auth

Absent: inherited from folder, collection, workspace. `{"inherit": true}` goes back to that.
`{"type": "none"}` sends none. Secrets and ids go as `{{variables}}`, never written out.

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "auth": { "type": "bearer", "token": "{{token}}" }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "auth": { "type": "apikey", "name": "X-Api-Key", "value": "{{apiKey}}", "in": "header" }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "auth": { "type": "basic", "username": "{{user}}", "password": "{{password}}" }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "auth": {
        "type": "oauth2-client-credentials",
        "tokenUrl": "{{baseUrl}}/auth/token",
        "clientId": "{{clientId}}",
        "clientSecret": "{{clientSecret}}",
        "clientAuth": "basic",
        "scope": "orders"
    }
}
```

Needs a browser: only the app sends it.

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "auth": {
        "type": "oauth2-code-pkce",
        "authorizationUrl": "{{baseUrl}}/authorize",
        "tokenUrl": "{{baseUrl}}/auth/token",
        "clientId": "{{clientId}}"
    }
}
```

```json update_request
{
    "id": "<id of Body probe>",
    "expectedHash": "<hash of Body probe>",
    "auth": {
        "type": "awsv4",
        "accessKeyId": "{{awsKeyId}}",
        "secretAccessKey": "{{awsSecret}}",
        "region": "eu-west-1",
        "service": "execute-api"
    }
}
```

```json update_request
{ "id": "<id of Body probe>", "expectedHash": "<hash of Body probe>", "auth": { "inherit": true } }
```

`digest` takes `username` and `password`, as `basic`.

## GraphQL

No method, no HTTP body: it goes out as a POST of JSON. `graphql` is sent whole; `variables` is JSON
**text**. A saved schema gives the app its docs; without it, introspection.

```json save_graphql_schema
{
    "workspace": "Shop",
    "name": "Shop schema",
    "sdl": "type Query { order(id: ID!): Order } type Order { id: ID! status: String! }"
}
```

```json create_graphql_request
{
    "parent": "<id of Orders>",
    "name": "Order status",
    "url": "{{baseUrl}}/graphql",
    "schema": "<id of Shop schema>",
    "graphql": {
        "query": "query OrderStatus($id: ID!) { order(id: $id) { status } }",
        "variables": "{ \"id\": \"ord-1\" }",
        "operationName": "OrderStatus"
    },
    "description": "Status of one order."
}
```

```json list_graphql_schemas
{ "workspace": "Shop" }
```

GraphQL test: `errors` absent too ([scripts.md](scripts.md)). Change one with
`update_graphql_request`; drop a schema with `delete_graphql_schema`.

## gRPC

One message out; one back, or a stream. Client streaming and bidirectional calls are not sent from
Request: a Realtime connection sends them ([realtime.md](realtime.md)).

`url` is host and port, `localhost:50051`: no TLS unless it says `grpcs://`. `grpc` is sent whole;
`message` is JSON **text**; metadata goes in `headers`. Keep the `.proto` texts in the workspace,
each under the path its imports name; the answer lists the methods. Without `definition` the server
is asked through reflection.

```json save_grpc_definition
{
    "workspace": "Shop",
    "name": "Orders proto",
    "files": [
        {
            "path": "orders.proto",
            "text": "syntax = \"proto3\"; package shop; message OrderId { string id = 1; } message Order { string id = 1; string status = 2; } service Orders { rpc Get (OrderId) returns (Order); }"
        }
    ]
}
```

```json create_grpc_request
{
    "parent": "<id of Orders>",
    "name": "Get order over gRPC",
    "url": "{{grpcHost}}",
    "grpc": {
        "method": "shop.Orders/Get",
        "message": "{ \"id\": \"ord-1\" }",
        "definition": "<id of Orders proto>",
        "deadlineMs": 5000
    },
    "description": "One order, by id."
}
```

```json list_grpc_definitions
{ "workspace": "Shop" }
```

Status is the gRPC code: `0` is OK, `5` NOT_FOUND. Test that code, not `200`. Change the call with
`update_grpc_request`; drop a definition with `delete_grpc_definition`.

## Move and delete

```json create_folder
{ "parent": "<id of Shop API>", "name": "Probes" }
```

A new folder goes after the last folder of its level, or above the requests when there is none.
`mandor run` goes top to bottom, so check where the folder of a step landed. `move_node` moves a
collection, folder or item; its id changes, the answer gives the new one.

```json move_node
{ "id": "<id of Body probe>", "parent": "<id of Probes>", "position": 0 }
```

Delete only on request, or your own probes. Each with the hash you read; one stale, nothing goes. A
folder must be empty.

```json delete_items
{ "items": [{ "id": "<id of Body probe>", "expectedHash": "<hash of Body probe>" }] }
```

```json delete_folder
{ "id": "<id of Probes>" }
```
