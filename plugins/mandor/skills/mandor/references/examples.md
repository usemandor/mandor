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
| `headers`     | `[["Location", "/orders/1"]]`                       |
| `schema`      | JSON Schema, as JSON **text**                       |
| `request`     | what the request sends otherwise to get this answer |

A new request takes them all in `examples`. Later: `save_example` changes only the fields sent.

```json save_example
{
    "id": "<id of Get order>",
    "expectedHash": "<hash of Get order>",
    "name": "Not found",
    "status": "404",
    "body": "{ \"error\": \"not found\" }",
    "headers": [["Cache-Control", "no-store"]],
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

The example is picked by the status that came. Headers are not compared.

`send_request` can also keep the answer it got: `saveExample: {name}` saves it whole, secrets
hidden, with `schema` when you give one. Read it after: ids and dates of one run are in it.

## Remove

```json delete_example
{ "id": "<id of Get order>", "expectedHash": "<hash of Get order>", "name": "Not found" }
```
