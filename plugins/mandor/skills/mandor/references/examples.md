# Examples and schemas

An example is one answer of a request: status, body, headers, schema. It is the contract: each send
checks the body against the schema of the example with that status, and export writes it into
OpenAPI.

**Every status the API answers has an example with `schema`.** 201, 400, 401, 404: all of them.

| Field         | What it is                                          |
| ------------- | --------------------------------------------------- |
| `name`        | names it; a new name adds, the same name changes    |
| `status`      | **text**: `"200"`, `"404"`, `"default"`             |
| `contentType` | `application/json` when none                        |
| `body`        | the response body, as **text**                      |
| `headers`     | `[{"name": "Location", "value": "/orders/1"}]`      |
| `schema`      | JSON Schema, as JSON **text**                       |
| `request`     | what the request sends otherwise to get this answer |

A header also takes `description` and `schema`; `["Location", "/orders/1"]` is read too.

A new request takes them all in `examples`. Later: `save_example` changes only the fields sent; to
rewrite the whole list at once, `update_request` with `examples`.

```json save_example
{
    "id": "<id of Get order>",
    "expectedHash": "<hash of Get order>",
    "name": "Not found",
    "status": "404",
    "body": "{ \"error\": \"not found\" }",
    "headers": [{ "name": "Cache-Control", "value": "no-store" }],
    "schema": "{\"type\":\"object\",\"required\":[\"error\"],\"properties\":{\"error\":{\"type\":\"string\"}}}",
    "request": { "pathParams": [{ "key": "orderId", "value": "nope" }] }
}
```

`request` only documents how to get that answer; a send does not use it. To check the 404 live, make
it a request with its own test and example:

```json create_request
{
    "parent": "<id of Orders>",
    "name": "Get unknown order",
    "url": "{{baseUrl}}/orders/nope",
    "description": "An id nobody has.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('says not found', () => { mandor.expect(mandor.response.status).to.equal(404); });"
        }
    },
    "examples": [
        {
            "name": "Not found",
            "status": "404",
            "body": "{ \"error\": \"not found\" }",
            "schema": "{\"type\":\"object\",\"required\":[\"error\"],\"properties\":{\"error\":{\"type\":\"string\"}}}"
        }
    ]
}
```

```json send_request
{ "id": "<id of Get unknown order>" }
```

## Written once for many requests

A `401` or a `500` every request under a collection answers the same way is written on the
collection or folder, not in each request. `save_example` and `delete_example` take its id, with
the hash of `get_folder`. There it has no `request`.
`create_collection`, `create_folder` and `update_folder` also take the whole list as
`responses`.

```json get_folder
{ "id": "<id of Orders>" }
```

```json save_example
{
    "id": "<id of Orders>",
    "expectedHash": "<hash of Orders>",
    "name": "Unauthorized",
    "status": "401",
    "body": "{ \"error\": \"token\" }",
    "schema": "{\"type\":\"object\",\"required\":[\"error\"]}"
}
```

- A request takes it by status code. Its own example of that code wins; so does a closer folder.
- `4XX` and `default` are codes too. The most exact one judges an answer.
- `get_item` lists what a request takes in `inherited`, and `get_folder` of `fromId` reads one.
- A request that does not answer one: `update_request` with `notInheritedResponses: ["401"]`.
  `[]` takes them all again.
- `contract` says `from` when the example that judged was one of these.

## Schema that catches things

- `required` with every field the API always sends.
- `type` or `enum` per field. Object with nothing required passes anything.
- Write it from the contract or the code, not copied from one answer.

## Read `contract`

| `result`       | Means                               | Do                                      |
| -------------- | ----------------------------------- | --------------------------------------- |
| `matches`      | body meets the schema               | good                                    |
| `differs`      | `differences`: field, expected, got | fix the server, or the example if wrong |
| `undocumented` | no example of that status           | add one                                 |
| `no-schema`    | example has no `schema`             | add it; fine for an empty body          |
| `unchecked`    | says why                            | tell the person                         |

The example is picked by the status that came. Its `Content-Type` is compared, the type only:
another one is `differs`; an example with a JSON shape and none declared expects JSON. A documented
header that did not come is named in `missingHeaders`; no header value is compared, and `result`
stays.

Told only when there is something to say:

- `undocumentedFields`: came, and the schema does not name them. Add them, or fix the server.
- `sentBody`: the body you sent breaks `bodySchema`. Right only if you sent it wrong on purpose.
  With a `note` and no differences it could not be checked (it nests too deep, or the schema could
  not be applied): that is not a pass, say so.
- On a write: `schemaErrors` (that schema is no JSON Schema) and `exampleMismatches` (an example
  does not meet its own schema). Saved as sent: fix it now.

## Keep the real answer

`send_request` with `saveExample: {name, schema?}` saves what came: status, content type, headers
(no cookies or sessions) and the whole body. One of that name is written over; its schema stays.
Without `schema` and with none held, one is written from the body.

1. Send, see the test green. Never save before: you would document a failure.
2. Send again with `saveExample`.

```json send_request
{
    "id": "<id of Get order>",
    "variables": { "orderId": "ord-1" },
    "saveExample": { "name": "Found" }
}
```

3. Read `savedExample`: `saved`, `contract` of the body as kept (hiding a secret can break the
   schema), or `reason` why not: no answer, not text, over 1 MB, request changed meanwhile.
4. Look at what it holds: ids and dates of one run are in it.

**Never `saveExample` on a login or OAuth answer.** It hides only what a variable marks as secret. A
token the server made is kept as it came and travels with the repo. Use `save_example` with an
invented value.

## Remove

```json delete_example
{ "id": "<id of Get order>", "expectedHash": "<hash of Get order>", "name": "Not found" }
```
