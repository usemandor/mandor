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

Every moment: `mandor.variables`, `mandor.test`, `mandor.expect`, `mandor.crypto`, `console`,
`atob`, `btoa`, `URLSearchParams`, `URL`, `TextEncoder`, `TextDecoder`, `crypto`, timers,
`structuredClone`. One send runs the scripts of its collection, its folders, then its own.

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
- `mandor.expect` reads as chai 4: `equal`, `eql`, `deep.equal`, `include`, `keys`, `members`,
  `oneOf`, `property`, `nested.property`, `a`, `empty`, `ok`, `above`, `least`, `within`, `closeTo`,
  `lengthOf`, `match`, `string`, `instanceof`, `throw`, `satisfy`. No `should`, no `assert`, no
  plugins: a word that is not there throws and says which one. All of them: SCRIPTS.md.

## See it red once

A test that never failed may check nothing. Before you trust it:

- Code not written yet: send first, watch it fail, then write the code.
- Code works: change the expected value, send, read `failure: "tests"`, put it back.

## Chain requests

One sets a variable; the next ones of the same run use it.

```js
mandor.variables.set('token', mandor.response.json().token);
```

`mandor.variables` has `get`, `has`, `set`, `replaceIn` (which also fills the built-in ones, such
as `{{$uuid}}` or `{{$randomEmail}}`). A value is text: compare `Number(mandor.variables.get('n'))`.
In your tools and the CLI a value lasts one run: check a chain with `run_collection` on the folder,
or hand the value in `variables` of one `send_request`. In the app it stays on that machine: the
person sends the login once, then any other request. Write guides for the app.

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
        "content": { "email": "{{email}}", "password": "{{password}}" }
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
            "body": { "token": "session-1" },
            "schema": {
                "type": "object",
                "required": ["token"],
                "properties": { "token": { "type": "string" } }
            }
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
            "body": { "email": "buyer@example.com" },
            "schema": {
                "type": "object",
                "required": ["email"],
                "properties": { "email": { "type": "string" } }
            }
        }
    ]
}
```

```json run_collection
{ "id": "<id of Session>", "strict": true }
```

"Logged in" holds an invented token. An answer with a token is documented by hand, never with
`saveExample` ([examples.md](examples.md)).

## Ask another route

`await mandor.sendRequest(…)` answers what `mandor.response` has: `status`, `headers`, `time`, `to`,
`text()`, `json()`. No `body`. No `{{name}}` in what you pass is filled: use `replaceIn`.

```js
const other = await mandor.sendRequest({
    url: mandor.variables.replaceIn('{{baseUrl}}/v2/orders'),
});

mandor.test('both routes answer the same', () => {
    mandor.expect(other.status).to.equal(mandor.response.status);
    mandor.expect(other.json()).to.eql(mandor.response.json());
});
```

## Before the request

```js
mandor.request.headers.set('X-Sent-At', String(Date.now()));
```

It writes `url`, `headers`, `query` and `body` of this send. Not auth, TLS or settings.

## Limits that bite

- Not there: `pm`, `bru`, `insomnia`, `tests`, `responseBody`, `require`, `import`, `fetch`,
  `CryptoJS`. A Postman script fails with `ReferenceError`, and the message says whose API it is:
  rewrite it to `mandor.*`.
- `await mandor.sendRequest({ url, method, headers, body })`: 10 per run, 10 s each, no redirects, no
  cookies, no secrets.
- A secret is unreadable: `get` gives `undefined`, and `{{secret}}` in a field the script wrote stays
  literal. A script that changes the host makes the whole send go without secrets. So: secrets in the
  body, headers or auth of the item, host in the environment.
- No AES, RSA or PBKDF2.
- 5 s of running time per script; 30 s for all the scripts of one send, waits included.
- `onBeforeRequest` breaks: the request is not sent.

## Sign a request

```js
const at = String(Date.now());
const signature = mandor.crypto.hmac('sha256', '{{apiSecret}}', at + mandor.request.body).hex;

mandor.request.headers.set('X-Sent-At', at);
mandor.request.headers.set('X-Signature', signature);
```

`hash(alg, data)` and `hmac(alg, key, data)`: `md5`, `sha1`, `sha256`, `sha384`, `sha512`. Read
`.hex`, `.base64`, `.base64url` or `.bytes`. A secret is written `'{{name}}'`, never read with
`get`; the person stores its value.

A text signed is filled as the send fills it, `{{name}}` of every variable included, so signing
`mandor.request.body` signs what goes out. Do not sign a text with a built-in variable
(`{{$timestamp}}`, `{{$uuid}}`): the send makes it anew, and the console says
`signed-dynamic-value name=$timestamp`. Set a variable with `mandor.variables.replaceIn` first
and write that variable in the request.

## Who runs them

Your scripts run here when `permission` is `test` or more. In the app, only after the person approves
each: tell them.
