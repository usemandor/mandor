# Scripts

A script is a short piece of JavaScript you write in Mandor, hooked to one moment of a request or
of a connection. It reads what is being sent or received, sets variables, writes tests, logs to the
console and, where the moment allows it, changes what goes out.

Scripts run inside a sandboxed interpreter (QuickJS compiled to WebAssembly) in a worker thread.
They have no file system, no network of their own, no modules, no timers and no access to Node or
to the window. Everything they can do goes through the objects listed below.

## Where scripts live

| App             | Moments                                                                                    | Where you write them                                   |
| --------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Mandor Request  | `onBeforeRequest` (Before the request), `onResponse` (After the response)                  | Scripts section of a request, a folder or a collection |
| Mandor Realtime | `onBeforeConnect` (Before connecting), `onConnect` (On connect), `onMessage` (On messages) | Scripts section of the connection settings             |

Each place holds at most one script per moment, with its own Enabled switch. In Mandor Request the
scripts of a moment run as a chain, from the collection down to the folders and then the request.

Scripts are saved in the same files as the request, folder, collection or connection, so they sync
with everything else.

## The API

Every moment has the names of JavaScript and of the web a script expects (`console`, `atob`,
`btoa`, `URLSearchParams` and those of [Web standards](#web-standards)), and one object, `mandor`,
with what Mandor gives. Every moment has `mandor.variables`, `mandor.test`, `mandor.expect` and
`mandor.crypto`; the rest of `mandor` depends on the moment:

| Moment            | Also in `mandor`                                                          |
| ----------------- | ------------------------------------------------------------------------- |
| `onBeforeRequest` | `request` (writable), `sendRequest`                                       |
| `onResponse`      | `request` (read only), `response`, `sendRequest`                          |
| `onBeforeConnect` | `request` (writable: url, query and headers), `sendRequest`               |
| `onConnect`       | `socket`, `sendRequest`                                                   |
| `onMessage`       | `message`, `socket` (no `sendRequest`: a frame never starts an HTTP call) |

A name of `mandor` that the moment does not have is `undefined`. Your own
names never clash with the API: `const response = await mandor.sendRequest(…)` and even
`const mandor = 1` are fine.

There is no `require`, `import`, `fetch`, `setTimeout`, `setInterval`, `pm`, `insomnia` or `bru`.

### `mandor.variables`

- `mandor.variables.get(name)` gives the value of a variable, or `undefined`. A variable marked
  secret is never readable: `get` gives `undefined` and the console says why.
- `mandor.variables.has(name)` says whether the variable exists, secret or not.
- `mandor.variables.set(name, value)` sets a script variable. The value is turned into text: after
  `set('n', 5)`, `get('n')` is `'5'`, so compare `Number(mandor.variables.get('n'))`.
- `mandor.variables.replaceIn(text)` fills `{{name}}` placeholders with the values a script may
  read. A secret placeholder stays as written. The built-in dynamic variables, such as `{{$uuid}}`
  or `{{$randomEmail}}`, are filled as in a request: one value per name within a text, a new one on
  each call, and a variable of that name wins.

Script variables live on this machine, per origin, workspace and environment. A script never writes
the environment: what it sets stays apart, is never synced, and ranks above everything written, so
the send it runs in already uses it, and so does every request after.

They are there when Mandor opens again, encrypted with a key of the system keychain. A Linux with no
keychain keeps them only until Mandor closes. `mandor run` and the MCP server keep them for one run.

The table of the environment, and the one of the globals for the environment in use, mark a variable
a script set and show what goes out. The button beside the mark goes back to the written value; so
does writing another value in the environment. The hover of `{{name}}` has the same button, and the command **Forget what scripts set** clears them all.

A variable marked secret stays secret when a script sets it: no script reads it back, and the
window, the log and the history never show it.

### `mandor.request`

- `mandor.request.url`, `mandor.request.method`: text. `{{var}}` placeholders are shown as written.
- `mandor.request.headers` and `mandor.request.query`: `get(name)` gives the first value, `has(name)` asks. Where
  the request is writable, `set(name, value)` replaces or adds and `delete(name)` removes. Header
  names match in any case. Headers include the ones inherited from the collection and folders, and
  `delete` removes those too.
- `mandor.request.body`: the body as text when its type is JSON, text or XML (an empty body becomes text
  when written). Any other type (form, multipart, file, GraphQL) reads as `undefined` and cannot be
  written; the console says so.

Auth, TLS, proxy and settings are not part of `mandor.request`. In Mandor Realtime, a script cannot write
the auth or the subprotocols of a connection.

### `mandor.response`

`mandor.response.status`, `mandor.response.time` (milliseconds),
`mandor.response.headers.get(name)` and `.has(name)`, `mandor.response.text()` and
`mandor.response.json()`. A body over the size set in the Scripts settings (2 MiB at first)
gives `undefined` from `text()` and `json()`, with a line in the console. It is never cut
silently.

### Headers and query

`mandor.request.headers`, `mandor.request.query`, `mandor.response.headers` and the headers of what
`sendRequest` gives back are lists of lines. Beside `get` and `has`, which read the first line of a
name:

- `forEach((value, name) => …)` and `for (const [name, value] of …)` walk every line, a repeated
  name once per line.
- `toObject()` is an object of the names; a name that repeats, as `set-cookie` does, holds the list
  of its values. Header names are in lower case; those of the query are as written.
- `console.log` and `JSON.stringify` show that same object.

### `mandor.test` and `mandor.expect`

`mandor.test(name, body)` declares a case. A case that throws, or whose promise is rejected, fails; the
cases after it still run. Results show in the Tests tab of the response (Mandor Request) or in the
activity line of the scripts (Mandor Realtime).

A function that takes an argument is handed `done`, as in Postman: the case passes when `done()` is
called, fails with what `done(error)` is given, and fails saying so if `done` is never called.

`mandor.expect(value)` is the `expect` of chai 4, the one Postman has, with the words scripts use:
the same meaning, and the same messages when an assertion fails.

- Chain words that say nothing: `to`, `be`, `been`, `is`, `that`, `which`, `and`, `have`, `has`,
  `with`, `at`, `of`, `same`, `but`, `does`, `still`, `also`.
- Words that change the next check: `not` (a second one leaves it negated), `deep`, `nested`, `own`,
  `ordered`, `any`, `all`, `itself`.
- Equality: `equal`, `equals`, `eq` (`===`; after `deep`, by value); `eql`, `eqls` (deep, as
  `deep-eql`: arrays, plain objects, maps, sets, dates, errors, cycles).
- What it is: `ok`, `true`, `false`, `null`, `undefined`, `NaN`, `exist`, `exists`, `finite`,
  `empty`; `a(type)`, `an(type)`; `instanceof(constructor)`, `instanceOf`.
- What it holds: `include`, `includes`, `contain`, `contains` (a part of a string, an item of an
  array, a `Set` or a `Map`, or every key and value of an object); `keys`, `key`; `members`;
  `oneOf(list)`; `property(name, value?)`, `ownProperty`, `haveOwnProperty`; `string(part)`.
- Numbers and dates: `above`, `gt`, `greaterThan`; `least`, `gte`; `below`, `lt`, `lessThan`;
  `most`, `lte`; `within(start, finish)`; `closeTo(number, delta)`, `approximately`.
- Size: `lengthOf(n)` or `length(n)`. After `length`, the comparisons above read the `length`, or
  the `size` of a `Map` or a `Set`: `to.have.length.above(2)`.
- Functions and the rest: `throw`, `throws`, `Throw`; `respondTo`; `satisfy`, `satisfies`; `match`,
  `matches`.
- A message of your own goes first, `expect(value, 'the id')`, or last in a check,
  `equal(1, 'the id')`. `mandor.expect.fail(message)` fails at once.

A failed assertion throws an `AssertionError`. Plugins, `should`, `assert` and the other words of
chai (`sealed`, `frozen`, `extensible`, `increase`, `change`, `decrease`, `by`, `arguments`) are not
there: a word of theirs, after `expect` or `response.to`, throws and says which one.

### `console`

`console.log`, `info`, `warn` and `error`. Lines go to the console panel, opened from the status
bar. Each line is cut at 4 KiB, and all the lines of a run at 1 MiB, with a mark. An object is
written as JSON; a `Map` as the list of its entries, a `Set` as the list of its items, and a regex
and a `BigInt` as they read. Inside an object or a list, `undefined`, a function and a symbol are
shown by what they are, and an error by its name and message.

The other names of `console` work too, and none of them ends a script:

- `debug`, `dirxml` and `dir` write as `log`; `trace` writes a line that starts with `Trace:`.
- `assert(condition, …)` writes an error when the condition does not hold, and the script goes on.
- `table(data, columns?)` writes a list or an object as a table of text.
- `group`, `groupCollapsed` and `groupEnd` indent the lines in between.
- `count`, `countReset`, `time`, `timeLog` and `timeEnd` count and measure under a label.
- `clear` does nothing: the console keeps what was written.

A promise that is rejected and that nothing waits for, from an `async` function too, is written as
an error with the name of what holds the script and the line. It does not fail the run.

### `atob`, `btoa`, `URLSearchParams`

`btoa` encodes text whose characters are all Latin-1, as in a browser: any other character throws.
`URLSearchParams` takes a query string, a list of pairs or an object, and has `append`, `delete`,
`get`, `getAll`, `has`, `set`, `toString`, `entries`, `keys`, `values` and iteration.

### `mandor.crypto`

Hashes and HMAC signatures, computed outside the sandbox and returned at once.

```js
const body = mandor.crypto.hash('sha256', mandor.request.body).hex;
const signature = mandor.crypto.hmac('sha256', '{{apiSecret}}', `${Date.now()}.${body}`).base64;

mandor.request.headers.set('X-Signature', signature);
```

- `hash(algorithm, data)` and `hmac(algorithm, key, data)`, with `md5`, `sha1`, `sha256`, `sha384`
  and `sha512`. Another name throws and lists these.
- Data and key are text (read as UTF-8), bytes (`ArrayBuffer` or a view) or a result of these two
  calls, so one signature can be the key of the next.
- The result reads as `.hex`, `.base64`, `.base64url` and `.bytes`; where a text is wanted it is its
  hex.
- A text is filled as the send fills it: every `{{name}}`, in the key and in the data, takes the
  same variable, `\\{{name}}` stays a literal `{{name}}`, and a value that names another is filled
  too. So `mandor.crypto.hmac('sha256', '{{apiSecret}}', mandor.request.body)` signs the body that
  goes out. A JSON body reads without its comments and trailing commas, as it is sent.
- A secret signs without being read: it is filled outside the sandbox. A secret with no value on
  this machine throws and names it; so does a key that still holds a `{{name}}` of no variable.
- A field a script wrote goes out without secrets, so sign with a secret the fields you wrote by
  hand, not one a script of yours rewrote.
- A built-in variable, such as `{{$timestamp}}` or `{{$uuid}}`, gets a new value on each send: a
  signature over it will not match, and the console says so by name. Take the value first and
  write it through a variable:
  `mandor.variables.set('at', mandor.variables.replaceIn('{{$timestamp}}'))`, then `{{at}}`.
- Bytes (`Uint8Array`, `ArrayBuffer`) are signed as they are, but for the `{{name}}` of a secret.
- A digest whose **data** held a secret is treated as one: it is blanked out in the console, in
  reports and in the log, since a short secret can be guessed from its hash. A signature whose
  secret is only the key shows: it is what you send.

### Web standards

They behave as in Node, and each is loaded only in a script that names it.

- `crypto.randomUUID`, `crypto.getRandomValues` and, of `crypto.subtle`, `digest` (SHA-1, SHA-256,
  SHA-384, SHA-512) and HMAC `importKey('raw', …)`, `sign` and `verify`. The rest rejects and names
  itself. `crypto.subtle` fills in no secret.
- `URL`, `TextEncoder`, `TextDecoder` (UTF-8 only) and `structuredClone`.
- `setTimeout`, `setInterval`, their `clear`, and `queueMicrotask`. The script ends when nothing is
  left to wait for, waiting counts against its running time, and no timer outlives the run.

### `mandor.sendRequest`

`await mandor.sendRequest({ url, method, headers, body })` makes an HTTP or HTTPS call and gives
back an object shaped like `mandor.response`. A failure rejects with the reason.

A function may follow the options, as in Postman: `mandor.sendRequest(options, (error, response) =>
…)`. It is called with `null` and the response, or with the reason of a request that failed.

- The shape of Postman is read too: a URL as text or `url.raw`, `header` as an object, a list of
  `{ key, value, disabled }` or `name: value` lines, and a `body` of mode `raw`, `urlencoded` or
  `graphql`. `formdata`, `file`, `auth`, `proxy` and `certificate` are refused, and nothing is sent.
- Main makes the call, with the proxy and the client certificates of this machine. The script does
  not choose them and cannot read them. It reaches what you reach, `localhost` included.
- No secret is resolved in it, no cookie jar is used, and redirects are not followed.
- Up to 10 calls per run, failed ones included; 10 seconds each. What it sends and what it gets
  back may each be as large as a body a script reads (2 MiB at first).

### `mandor.socket` and `mandor.message` (Mandor Realtime)

- `mandor.socket.send(text)` sends a text frame on the open connection. Placeholders are not resolved.
  Up to 10 per run and 100 per second per connection. Over Socket.IO it emits the `message` event.
- `mandor.message.text`, `mandor.message.direction` (`'incoming'` or `'outgoing'`),
  `mandor.message.binary` and `mandor.message.event` (the Socket.IO event name) describe the
  frame. Binary frames carry no bytes.

## Limits

| Limit                                 | Value                             |
| ------------------------------------- | --------------------------------- |
| Running time of one script            | 5 s, counting only while it runs  |
| A whole chain, network waits included | 30 s                              |
| Scripts in one chain                  | 32                                |
| Memory                                | 64 MiB                            |
| Size of a script                      | 1 MiB (a longer one does not run) |
| Body a script reads, writes or sends  | 2 MiB                             |
| What a script hands over, all in all  | 5 MiB                             |
| Lines of the console and tests        | 1 MiB                             |
| Script variables                      | 200, 64 KiB each, 2 MiB per scope |
| Messages waiting for `onMessage`      | 100, or 8 MiB, per connection     |

The running time of a script (5, 10, 30 or 60 s) and the size of a body (2, 5, 10 or 25 MB) are
settings of Mandor Request and Mandor Realtime, under **Settings → Scripts**. Four of the other
limits grow with them: a chain gets six times the time of one script, memory 24 bytes for each byte
of body and never under 64 MiB, what a script hands over twice the body and 1 MiB more, and the
queue of `onMessage` twice the body and never under 8 MiB. The CLI and the MCP server run with the
values of the table.

A script that goes past its time or memory is stopped. Messages that arrive while the queue of
`onMessage` is full are not run, and the activity counts them as dropped.

## When something fails

- `onBeforeRequest` fails or runs out of time: the request does not go out. **Send without scripts**
  sends it as it is.
- `onResponse` fails: the response is shown anyway.
- `onBeforeConnect` fails: the connection does not open. **Connect without scripts** opens it.
- `onConnect` or `onMessage` fails: the connection stays open, and the activity shows the error.

## Approval

A script you type in Mandor runs. A script that arrives in any other way does not run until you
approve it on this machine: one imported, pulled from the shared origin, or changed on disk by
something other than you. The Scripts section shows a band, **It does not run until you approve
it**, with an **Approve** button and, for all of them at once, **Trust this workspace**. A send runs the approved scripts of its chain and leaves the
others out, telling you which.

Approval is kept per machine, per workspace, per place and per moment, for that exact text. Editing
a text you approved keeps it approved; a text you did not approve stays unapproved while you edit
it. **Forget approvals**, in the Scripts settings, asks for every script again.

**Trust this workspace**, beside **Approve** and in the Scripts settings, approves the workspace
instead of one text: every script it has, and every one that arrives later by syncing, importing or
a program that writes its files, runs on this machine without asking. Use it where you trust whoever
can write there. Turning it off in the settings makes every script ask again, except those you typed
or approved one by one; **Forget approvals** takes it back too.

**Run scripts**, in the same settings, switches every script off at once without deleting or
unapproving anything. It is there for a fault in the engine; the console counts what did not run.

## Secrets

A value you marked secret in an environment travels only where you wrote it, and to a destination
no script chose.

- A script cannot read a secret. It can know that the variable exists, and sign with it through
  [`mandor.crypto`](#mandorcrypto).
- A field a script wrote resolves without secrets: `{{token}}` stays literal there. Fields the script
  did not touch resolve as usual.
- If a script changes the destination (host, port, scheme, or the `Host` header), the whole send
  goes without secrets and is marked. If the host comes from a login response, put it in the
  environment: then the destination is yours and the secrets go along.
- If a send a script influenced is redirected to another site, the headers that carry a secret are
  dropped, `Authorization` included. Where dropping them is not enough (a secret in the body of a
  307 or 308, or in the URL of the redirect) the redirect is not followed.
- A Socket.IO connection that may fall back to polling, and whose handshake a script influenced,
  opens without secrets for its whole life: polling follows redirects. Choose **WebSocket only** in
  the connection to avoid it.
- What a script receives (responses, the request sent) has the secrets of the session blanked out in
  the forms Mandor knows: as text, in a URL, in base64, in JSON. Not in every transformation. A very
  short secret blanks out every occurrence of its text.

## What approval promises, and what it does not

- Approving says who wrote the text on this machine. It does not say the script is harmless.
- Trusting a workspace says you trust everyone who can write in it: on a shared origin, a script
  another person pushes runs here with your next send, inside the same limits as any other.
- An HTTP call that went out cannot be undone. An approved script can delete on a server whatever
  its request is allowed to delete.
- A token a script saves from a login is a script variable, not a secret, unless the environment or
  the globals have a variable of that name marked secret. Without the mark it shows in the console
  and in the hover of `{{name}}`.
- What a script prints is cleaned of known secrets before it reaches the window, in the forms listed
  above.

## Not supported

- Reading a secret: refreshing a token with a secret `client_secret` or password sent by
  `mandor.sendRequest` cannot be done in a script, by design. Signing with one can, with
  [`mandor.crypto`](#mandorcrypto). Encryption (AES, RSA) and key derivation (PBKDF2) are not there.
- OAuth 2 is built in for client credentials and PKCE. There is no password grant.
- Modules, workspace-level scripts, a runner, removing a script variable from a script.

## Patterns

**Login, then use the token.** A separate login request carries its own secret. Its `onResponse`
saves the token:

```js
const body = mandor.response.json();
mandor.variables.set('token', body.access_token);
```

The requests after it use `{{token}}` in their auth or headers.

**A login that also gives the host** (for example an `instance_url`): put the host in the
environment by hand, not from the script. A host chosen by a script receives no secrets.

**Cookies.** `mandor.sendRequest` uses no cookie jar. Read the `set-cookie` header of the answer and send
it on yourself:

```js
const login = await mandor.sendRequest({ url: 'https://api.example.com/login', method: 'POST' });
const cookie = login.headers.get('set-cookie');
if (cookie !== undefined) {
    mandor.request.headers.set('Cookie', cookie.split(';')[0]);
}
```

**Body by type.** Check what the body is before writing it:

```js
if (mandor.request.body !== undefined) {
    const data = JSON.parse(mandor.request.body);
    data.sentAt = new Date().toISOString();
    mandor.request.body = JSON.stringify(data);
}
```

## Scripts from other apps

Importing never runs anything and never translates anything. Scripts from Postman, Insomnia and
Bruno go into the script of the same moment of the request, folder or collection, as they came.
Bruno's tests join the script after the response, past a blank line. None of them runs until you
approve it, so you can adjust it first. Exporting writes the scripts back as they are.

`pm`, `postman`, `insomnia`, `bru` and the loose globals of older Postman scripts (`tests`,
`responseBody`…) do not exist in Mandor: a script that uses them fails with a `ReferenceError`,
which in the app, the CLI and the MCP server says whose API it is and how to convert it. The editor
says so where it happens. Each use is underlined with the app it comes
from, and the bulb (`Ctrl+.`, `Cmd+.` on macOS) offers **Convert the whole script to mandor.** and,
when the lines of the caret hold only part of it, **Convert to mandor.** for those lines. The
conversion only rewrites the names below; comments, blank lines and everything else stay where
they were. What has no counterpart stays as it was, and stays underlined. Nothing converts on its
own: not on import, not on save, not on export.

What the bulb converts:

| Postman (`pm.`), Insomnia (`insomnia.`)                                                                               | Bruno                                                                         | Mandor                                          |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------- |
| `environment`, `variables`, `collectionVariables`, `globals` `.get`, `.set`, `.has` (Insomnia also `baseEnvironment`) | `bru.getEnvVar`, `bru.setEnvVar`, `bru.getVar`, `bru.setVar`, and their `has` | `mandor.variables.get`, `.set`, `.has`          |
| `variables.replaceIn(text)`                                                                                           | `bru.interpolate(text)`                                                       | `mandor.variables.replaceIn(text)`              |
| `request.headers.add({ key, value })`, `.upsert`                                                                      | `req.setHeader(name, value)`                                                  | `mandor.request.headers.set(name, value)`       |
| `request.headers.get`, `.has`, `.remove`                                                                              | `req.getHeader`, `req.deleteHeader`                                           | `mandor.request.headers.get`, `.has`, `.delete` |
| `request.method`                                                                                                      | `req.getMethod()`                                                             | `mandor.request.method`                         |
|                                                                                                                       | `req.getUrl()`                                                                | `mandor.request.url`                            |
| `response.code`                                                                                                       | `res.getStatus()`, `res.status`                                               | `mandor.response.status`                        |
| `response.json()`, `response.text()`                                                                                  | `res.getBody()`, `res.body`                                                   | `mandor.response.json()`, `.text()`             |
| `response.headers.get`, `.has`                                                                                        | `res.getHeader`                                                               | `mandor.response.headers.get`, `.has`           |
| `response.responseTime`                                                                                               | `res.getResponseTime()`, `res.responseTime`                                   | `mandor.response.time`                          |
| `test`, `expect`                                                                                                      | `test`, `expect`                                                              | `mandor.test`, `mandor.expect`                  |
| `sendRequest(options)`, with no callback                                                                              |                                                                               | `await mandor.sendRequest(options)`             |
| `postman.setEnvironmentVariable`, `getEnvironmentVariable`, `setGlobalVariable`, `getGlobalVariable`                  |                                                                               | `mandor.variables.set`, `.get`                  |

Values set this way are script variables: they stay on this machine and are never written to the
environment. A chain of `expect` or `response.to` with a word that Mandor does not have stays
whole, as it came. A header added as anything but an object with `key` and `value` stays as it
was. In the text given to `replaceIn`, `{{$guid}}` and `{{$randomUUID}}` become `{{$uuid}}`; a call
whose text names another built-in variable of Postman, such as `{{$randomColor}}`, stays as it is.

A value kept under a name is followed. After `const res = await pm.sendRequest(options)`, a
`.then((res) => …)` on it or `const res = pm.response`, what is read off `res` is converted as it
would be under `pm.response`: `res.code` becomes `res.status`, `res.responseTime` becomes
`res.time`. After `const env = pm.environment`, or another scope, `env.get`, `.set` and `.has` stay
as they are. When one of those reads has no counterpart (`res.status`, which in Postman is the text
of the status; `res.headers` taken whole; `const { code } = res`; `env.unset`), nothing of that
value is converted: the place it comes from and that read stay underlined, so the script fails there
instead of reading `undefined`. A response handed to a function of the script is not followed into
it: check there for `code` and `responseTime`.

The globals of the older API of Postman are converted too, where `mandor.` has their exact match:

| Older Postman                               | Mandor                                                     |
| ------------------------------------------- | ---------------------------------------------------------- |
| `tests['name'] = value`                     | `mandor.test('name', () => mandor.expect(value).to.be.ok)` |
| `responseBody`                              | `mandor.response.text()`                                   |
| `responseCode.code`, `responseTime`         | `mandor.response.status`, `mandor.response.time`           |
| `postman.getResponseHeader(name)`           | `mandor.response.headers.get(name)`                        |
| `environment.name`, `globals['name']`, read | `mandor.variables.get('name')`                             |
| `environment.hasOwnProperty(name)`          | `mandor.variables.has(name)`                               |
| `request.url`, `request.method`, read       | `mandor.request.url`, `mandor.request.method`              |
| `request.headers['name']`, read             | `mandor.request.headers.get('name')`                       |
| `request.headers.hasOwnProperty(name)`      | `mandor.request.headers.has(name)`                         |

A name the script declares, such as its own `data` or `tests`, is its own and stays. The others stay
underlined: `responseCode` in any other way, `responseHeaders`, `data`, `responseCookies`,
`iteration`, `responseBody.has(…)`, and `environment`, `globals` or `request.headers` written or
taken whole. So does `request` written to or used in any other way (`request.data`, `request.id`…),
and a `tests[…]` that is not a statement of its own, waits for something, or names a case that may
be written more than once: twice, or a fixed name inside a loop or a function. Postman kept only the
last result, so write by hand which one counts. `mandor.request.headers` finds a header in any case,
where the old `request.headers` found it only as it was written.

Signatures written with CryptoJS or with the `crypto` of Node are converted where `mandor.crypto`
gives the same signature:

| CryptoJS, `crypto` of Node                                        | Mandor                                       |
| ----------------------------------------------------------------- | -------------------------------------------- |
| `CryptoJS.MD5(data)`, `SHA1`, `SHA256`, `SHA384`, `SHA512`        | `mandor.crypto.hash('sha256', data)`         |
| `CryptoJS.HmacSHA256(data, key)` and its siblings                 | `mandor.crypto.hmac('sha256', key, data)`    |
| `.toString(CryptoJS.enc.Base64)`, `enc.Hex.stringify(…)`          | `.base64`, `.hex`, `.base64url`              |
| `enc.Base64.stringify(enc.Utf8.parse(text))`                      | `btoa(…new TextEncoder().encode(text))`      |
| `enc.Utf8.parse`, `enc.Base64.parse`, `enc.Hex.parse` when signed | the text, or its bytes                       |
| `createHash(alg).update(data).digest('hex')`, `createHmac`        | `mandor.crypto.hash(alg, data).hex`, `.hmac` |
| `require('crypto-js')`, `require('crypto')`                       | removed, once all it gave is converted       |

A key read from a variable you marked secret becomes `'{{name}}'`, so it keeps signing. What would
not sign the same stays underlined: AES, 3DES, PBKDF2, a `WordArray` read as words, a `Buffer`, a
secret that is cut or encoded before it signs.

What the bulb leaves, and how to write it by hand:

- `pm.sendRequest(options, callback)` → `mandor.sendRequest(options, callback)`, and inside the
  callback read `status` where Postman reads `code`, and `time` where it reads `responseTime`. The
  bulb does not follow the response into the callback, so it leaves the call. A request sent inside
  a function that is not `async` stays too.
- `pm.response.headers.each`, `.all` and `.toObject` → `mandor.response.headers.forEach` and
  `.toObject`. Postman hands over objects with `key` and `value` and keeps the last value of a
  repeated name, so the bulb does not guess it.
- `pm.environment.unset('x')` and the other `unset`: there is none. The button beside the mark of
  the variable removes what a script set.
- `pm.request.url` → `mandor.request.url`, a text and not an object; `pm.request.body.raw` →
  `mandor.request.body`.

With no equivalent: `pm.iterationData`, `pm.info`, `pm.cookies`, `pm.vault`,
`pm.execution.setNextRequest`, `pm.visualizer`, `pm.require`, `bru.runRequest`, `bru.setNextRequest`
and the other bundled libraries (lodash, moment, cheerio, ajv, xml2js, uuid…), and anything that
reads a secret.
