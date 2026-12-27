# Scripts and tests

JavaScript on one moment of a request or a connection. Sandbox: one global object, `mandor`. Full
reference: [SCRIPTS.md](https://github.com/usemandor/mandor/blob/main/SCRIPTS.md).

| On         | Moment            | `mandor` also has                                        |
| ---------- | ----------------- | -------------------------------------------------------- |
| Request    | `onBeforeRequest` | `request` (writable), `sendRequest`                      |
| Request    | `onResponse`      | `request` (read only), `response`, `sendRequest`         |
| Connection | `onBeforeConnect` | `request` (writable: url, query, headers), `sendRequest` |
| Connection | `onConnect`       | `socket`, `sendRequest`                                  |
| Connection | `onMessage`       | `message`, `socket`                                      |

Every moment: `mandor.variables`, `mandor.test`, `mandor.expect`, `console`, `atob`, `btoa`,
`URLSearchParams`. One send runs the scripts of its collection, its folders, then its own.

`scripts` is one group: send every moment the item has, or the missing one is lost. `enabled: false`
keeps one without running it.

## Test

```js
mandor.test('creates the order', () => {
    const order = mandor.response.json();

    mandor.expect(mandor.response.status).to.equal(201);
    mandor.expect(order).to.have.property('id');
    mandor.expect(order.items).to.have.lengthOf(1);
});
```

- **Every request has a test.** No test: nothing is checked, even a 500 is `passed`.
- Every `expect` goes inside a `mandor.test`. A throw outside one is `failure: "error"`, not a failed
  test. The function may be `async`.
- One test per promise of the API: status **and** what the body must say. GraphQL: also that `errors`
  is absent, a 200 can carry them.
- Expected value: from the contract or the person, never from the answer you just saw. Neither says:
  test only the status and that the body parses, and tell the person what is left open.
- `mandor.response`: `status`, `time` (ms), `headers.get(name)`, `headers.has(name)`, `text()`,
  `json()`.
- `mandor.expect` is a small part of chai. Checks: `equal` (`===`), `eql` (deep), `include`, `match`,
  `a`, `an`, `property`, `lengthOf`, `above`, `below`, `true`, `false`, `null`, `undefined`, `exist`.
  Words between: `to`, `be`, `been`, `is`, `that`, `and`, `have`, `has`, `with`, `of`, `not`. Nothing
  else: no `should`, no `assert`, no `oneOf`.

## See it red once

A test that never failed may check nothing. Before you trust it:

- Code not written yet: send first, watch it fail, then write the code.
- Code works: change the expected value, send, read `failure: "tests"`, put it back.

## Chain requests

One sets a variable; the next ones of the same run use it.

```js
mandor.variables.set('token', mandor.response.json().token);
```

`mandor.variables` has `get`, `has`, `set`, `replaceIn`. In your tools and the CLI a value lasts one
run: check a chain with `run_collection` on the folder, or hand the value in `variables` of one
`send_request`. In the app it stays on that machine: the person sends the login once, then any other
request. Write guides for the app.

Login with password. Login and password live in the environment; the password is a secret.

```json update_environment
{
    "workspace": "Shop",
    "environment": "Local",
    "expectedHash": "<hash of Local>",
    "set": [
        { "name": "email", "value": "buyer@example.com" },
        { "name": "password", "secret": true }
    ]
}
```

```json create_folder
{ "parent": "<id of Shop API>", "name": "Session" }
```

```json create_request
{
    "parent": "<id of Session>",
    "name": "Log in",
    "method": "POST",
    "url": "{{baseUrl}}/auth/login",
    "auth": { "type": "none" },
    "body": {
        "type": "json",
        "content": "{ \"email\": \"{{email}}\", \"password\": \"{{password}}\" }"
    },
    "description": "Answers the session token.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('logs in', () => { mandor.expect(mandor.response.status).to.equal(200); }); mandor.variables.set('session', mandor.response.json().token);"
        }
    },
    "examples": [
        {
            "name": "Logged in",
            "body": "{ \"token\": \"session-1\" }",
            "schema": "{\"type\":\"object\",\"required\":[\"token\"],\"properties\":{\"token\":{\"type\":\"string\"}}}"
        }
    ]
}
```

```json create_request
{
    "parent": "<id of Session>",
    "name": "My profile",
    "url": "{{baseUrl}}/me",
    "auth": { "type": "bearer", "token": "{{session}}" },
    "description": "Who is logged in.",
    "scripts": {
        "onResponse": {
            "source": "mandor.test('knows who I am', () => { mandor.expect(mandor.response.status).to.equal(200); mandor.expect(mandor.response.json()).to.have.property('email'); });"
        }
    },
    "examples": [
        {
            "name": "Me",
            "body": "{ \"email\": \"buyer@example.com\" }",
            "schema": "{\"type\":\"object\",\"required\":[\"email\"],\"properties\":{\"email\":{\"type\":\"string\"}}}"
        }
    ]
}
```

```json run_collection
{ "id": "<id of Session>", "strict": true }
```

"Logged in" holds an invented token. An answer with a token is documented by hand, never with
`saveExample` ([examples.md](examples.md)).

## Before the request

```js
mandor.request.headers.set('X-Sent-At', String(Date.now()));
```

It writes `url`, `headers`, `query` and `body` of this send. Not auth, TLS or settings.

## Limits that bite

- Not there: `pm`, `bru`, `insomnia`, `require`, `import`, `fetch`, `setTimeout`. A Postman script
  fails with `ReferenceError`: rewrite it to `mandor.*`.
- `await mandor.sendRequest({ url, method, headers, body })`: 10 per run, 10 s each, no redirects, no
  cookies, no secrets.
- A secret is unreadable: `get` gives `undefined`, and `{{secret}}` in a field the script wrote stays
  literal. A script that changes the host makes the whole send go without secrets. So: secrets in the
  body, headers or auth of the item, host in the environment.
- No HMAC with a secret key, no hash built in.
- 5 s of running time per script; 30 s for all the scripts of one send, waits included.
- `onBeforeRequest` breaks: the request is not sent.

## Who runs them

Your scripts run here when `permission` is `test` or more. In the app, only after the person approves
each: tell them.
