# Build an API and its documentation

Job like: "build me this API, document it in Mandor, give me openapi.json". End state: every
endpoint saved, tested, documented; guides written; run green; document exported.

Write one thing at a time. The person watches it appear in the app and can correct you early.

## Steps

1. **Read the source of truth.** The assignment, or the routes of the code. Per endpoint list:
   method, path, params, body and its schema, every status it answers with its body, auth. Unknown
   that only the person knows: ask. The rest: decide and say what you decided.
2. **Server.** Not built yet and building it is your job: write it and start it. It runs when you
   send.
3. **Workspace**, then **environment** with `baseUrl` ([environments.md](environments.md)).
4. **Collection** with auth and description. One folder per resource.
5. Per request: create with url, params, headers, body, `bodySchema`, description, examples with
   schema ([examples.md](examples.md)) and test ([scripts.md](scripts.md)). Send. Fix. Next.
6. **Docs**: getting started and guides ([docs.md](docs.md)).
7. **Run** the whole collection, `strict: true`. Done only when all `passed`, `unverified` 0,
   `differs` 0.
8. **Export** ([import-export.md](import-export.md)).
9. **Report**: what exists, what was checked, secrets the person still types, scripts to approve.

## Mandor owns the contract

No document to import: the person wants it to come out of Mandor. Order: environment → collection →
folders → requests with an example per status → tests → export → validate.

- Address in the environment: `{{baseUrl}}`. Each environment comes out as a server. A host written in
  a url does not.
- One folder level per resource: folder = tag.
- On each request `operationId` and `summary`: a generated client takes its names from them. Without
  `operationId` method and path give one (`patchOrdersById`). Without `summary` the name is used; a
  name that is the route writes none.
- `name` says what it does (`List roles`), not the route.
- A shape two requests share is a model ([models.md](models.md)): `{"$ref": "Name"}`. One used inside
  a single schema: its `$defs`, `$ref` to `#/$defs/Name`. No `$defs` inside `$defs`.
- An answer several requests give, as the `401`, is a shared response
  ([examples.md](examples.md#written-once-for-many-requests)): one `save_response` with `addTo`, once
  they are written.
- Same method and path twice: only one is written. Keep one request per route, the rest as examples.
- Validate with an OpenAPI validator. `mandor validate` checks `.mandor.yaml` files and, given the
  folder of an origin (`folder` of `list_origins`), its unreadable files and missing models.

## Example

Calls in order. `<id of X>` and `<hash of X>`: take them from the answer that made X.

Look first. Reuse a workspace that fits.

```json list_workspaces
{}
```

```json create_workspace
{ "origin": "Local", "app": "request", "name": "Shop" }
```

Secret by name alone. The person types its value in the app.

```json create_environment
{
    "workspace": "Shop",
    "name": "Local",
    "variables": [
        { "name": "baseUrl", "value": "http://localhost:3000" },
        { "name": "clientId", "value": "shop-web" },
        { "name": "clientSecret", "secret": true }
    ]
}
```

```json update_workspace
{ "workspace": "Shop", "expectedHash": "<hash of Shop>", "defaultEnvironment": "Local" }
```

Auth once, on the collection; every request below inherits it.

```json create_collection
{
    "workspace": "Shop",
    "name": "Shop API",
    "description": "Orders of the shop. Get a token with client credentials, then send it as bearer.",
    "auth": {
        "type": "oauth2-client-credentials",
        "tokenUrl": "{{baseUrl}}/auth/token",
        "clientId": "{{clientId}}",
        "clientSecret": "{{clientSecret}}",
        "clientAuth": "body"
    }
}
```

```json create_folder
{
    "parent": "<id of Shop API>",
    "name": "Orders",
    "description": "An order is `pending` until paid. Amounts are in cents."
}
```

One request, whole. Test sets `orderId` for the next ones.

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Create order",
    "method": "POST",
    "url": "{{baseUrl}}/orders",
    "headers": [{ "key": "Accept", "value": "application/json" }],
    "body": {
        "type": "json",
        "content": { "items": [{ "sku": "tea", "quantity": 2 }] }
    },
    "bodySchema": {
        "type": "object",
        "required": ["items"],
        "properties": { "items": { "type": "array", "minItems": 1 } }
    },
    "description": "Creates an order. Answers it with status `pending`.",
    "tags": ["orders"],
    "scripts": {
        "onResponse": {
            "source": "mandor.test('creates a pending order', () => { mandor.expect(mandor.response.status).to.equal(201); mandor.expect(mandor.response.json().status).to.equal('pending'); }); mandor.variables.set('orderId', mandor.response.json().id);"
        }
    },
    "examples": [
        {
            "name": "Created",
            "status": "201",
            "body": {
                "id": "ord-1",
                "status": "pending",
                "items": [{ "sku": "tea", "quantity": 2 }]
            },
            "schema": {
                "type": "object",
                "required": ["id", "status", "items"],
                "properties": {
                    "id": { "type": "string" },
                    "status": { "enum": ["pending", "paid"] },
                    "items": { "type": "array" }
                }
            }
        },
        {
            "name": "No items",
            "status": "400",
            "body": { "error": "items must not be empty" },
            "schema": {
                "type": "object",
                "required": ["error"],
                "properties": { "error": { "type": "string" } }
            }
        },
        {
            "name": "No token",
            "status": "401",
            "body": { "error": "unauthorized" },
            "schema": {
                "type": "object",
                "required": ["error"],
                "properties": { "error": { "type": "string" } }
            }
        }
    ]
}
```

Send it now. Read `passed`, `verified`, `contract` before the next request.

```json send_request
{ "id": "<id of Create order>" }
```

Every status the endpoint answers has its example on this request, errors too: export writes one
operation per method and path, from the first request that has them. What only another request holds
stays out of the document.

Error cases you want checked are requests too, after the main one, each with its example and test.

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Create order with no items",
    "method": "POST",
    "url": "{{baseUrl}}/orders",
    "body": { "type": "json", "content": { "items": [] } },
    "description": "An order needs at least one item.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('refuses an empty order', () => { mandor.expect(mandor.response.status).to.equal(400); });"
        }
    },
    "examples": [
        {
            "name": "No items",
            "status": "400",
            "body": { "error": "items must not be empty" },
            "schema": {
                "type": "object",
                "required": ["error"],
                "properties": { "error": { "type": "string" } }
            }
        }
    ]
}
```

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Create order without token",
    "method": "POST",
    "url": "{{baseUrl}}/orders",
    "auth": { "type": "none" },
    "body": { "type": "json", "content": { "items": [{ "sku": "tea", "quantity": 1 }] } },
    "description": "No token, no order.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('asks for a token', () => { mandor.expect(mandor.response.status).to.equal(401); });"
        }
    },
    "examples": [
        {
            "name": "No token",
            "status": "401",
            "body": { "error": "unauthorized" },
            "schema": {
                "type": "object",
                "required": ["error"],
                "properties": { "error": { "type": "string" } }
            }
        }
    ]
}
```

Path param: `:orderId` in the url, at the start of a segment of the path, its value in `pathParams`.
One segment may hold several: `:lat,:lng`, `:name.:ext`.

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Get order",
    "url": "{{baseUrl}}/orders/:orderId",
    "pathParams": [{ "key": "orderId", "value": "{{orderId}}", "description": "Id of the order." }],
    "description": "One order by its id.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('gives the order back', () => { mandor.expect(mandor.response.status).to.equal(200); mandor.expect(mandor.response.json()).to.have.property('id'); });"
        }
    },
    "examples": [
        {
            "name": "Found",
            "status": "200",
            "body": { "id": "ord-1", "status": "pending", "items": [] },
            "schema": {
                "type": "object",
                "required": ["id", "status", "items"],
                "properties": {
                    "id": { "type": "string" },
                    "status": { "enum": ["pending", "paid"] },
                    "items": { "type": "array" }
                }
            }
        }
    ]
}
```

Sent alone, `orderId` has no value yet. Hand one for this send:

```json send_request
{ "id": "<id of Get order>", "variables": { "orderId": "ord-1" } }
```

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Delete order",
    "method": "DELETE",
    "url": "{{baseUrl}}/orders/:orderId",
    "pathParams": [{ "key": "orderId", "value": "{{orderId}}" }],
    "description": "Cancels and removes an order.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('removes it', () => { mandor.expect(mandor.response.status).to.equal(204); });"
        }
    },
    "examples": [{ "name": "Deleted", "status": "204", "body": "" }]
}
```

Guides ([docs.md](docs.md)):

```json create_doc
{
    "workspace": "Shop",
    "title": "Getting started",
    "text": "## Base url\n\n`{{baseUrl}}`, per environment.\n\n## Authentication\n\nOAuth2 client credentials. Ask for `clientId` and `clientSecret`.\n\n## First order\n\n1. Create order.\n2. Get order with its id.\n\n## Errors\n\nEvery error answers `{ \"error\": \"…\" }`."
}
```

Whole run. In order, so `orderId` flows.

```json run_collection
{ "id": "<id of Shop API>", "strict": true }
```

Green: export.

```json export_document
{
    "workspace": "Shop",
    "format": "openapi",
    "path": "/path/to/shop/openapi.json",
    "version": "1.0.0"
}
```

## Report back

- The workspace to open in the app. Requests, examples, docs: counts and names.
- `passed`, `totals.unverified`, `totals.differs` of the last run. Anything not green: which and why.
- Where the document is, `notWritten` and `partly` from its answer.
- What the person must do: type `clientSecret` in the app, approve scripts to run them there.
