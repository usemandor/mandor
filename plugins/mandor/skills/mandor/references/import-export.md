# Import and export

## Import

API document exists: import it. Never retype it request by request. No document, Mandor owns the
contract: [design-api.md](design-api.md#mandor-owns-the-contract).

- `import_document`; CLI `mandor import openapi.yaml --workspace Payments --json`.
- Into Request: OpenAPI, Postman, Insomnia, Bruno, HAR. Into Realtime: AsyncAPI. A `.mandor.yaml`
  only with `newWorkspace`: it is a whole workspace ([workspace-file.md](workspace-file.md)).
- A whole contract into a workspace of its own (environments per server, `{{baseUrl}}`, workspace
  auth): `newWorkspace` instead of `workspace`, its name or `""` for the document's; CLI
  `--new-workspace [name]`. Two origins would take it: add `origin`.
- Scripts of another app (Postman, Insomnia, Bruno) come in as written: `convertScripts: true`
  converts them; `scripts` of the answer names what is left to do by hand.
- An AsyncAPI server with no WebSocket, Socket.IO, MQTT or STOMP transport stays out and is named;
  the rest comes in.
- MQTT travels in AsyncAPI with its 0.2.0 bindings, both ways: connection, CONNECT settings, last
  will, and each message's topic, QoS, retain and MQTT 5 properties. Subscriptions ride in
  `x-mandor-connection`, so only a Mandor document brings them; in another one, a message the
  server sends enters `incoming`: subscribe to it yourself. Bruno, Insomnia and Postman have no
  MQTT: it stays out and is named.
- STOMP travels in AsyncAPI as the `stomp` and `stomps` protocols, whose bindings are empty: the
  connection settings, subscriptions and headers ride in `x-mandor-*`, so only a Mandor document
  brings them back. Bruno, Insomnia and Postman have no STOMP: it stays out and is named.
- A `grpc` connection and its messages have no place in AsyncAPI, Bruno, Insomnia or Postman: they
  stay out and are named.
- An `sse` connection has no place in AsyncAPI or Bruno: it stays out and is named. Insomnia keeps
  it as its Event Stream request.
- AsyncAPI brings every message of every operation and of its `reply`: those the server sends are
  saved with `direction: "incoming"`.
- A channel parameter or a server variable with no default enters as `{{name}}`: give it a value in
  an environment before sending.

1. Dry run. Writes nothing.

```json import_document
{ "workspace": "Shop", "paths": ["/path/to/openapi.yaml"], "dryRun": true }
```

2. Read `outcome` of each entry. `unchanged` is an update that would write what the workspace already
   holds. `kept-out` says why in `keptOut`: `edited` (the person changed it, theirs stays),
   `conflict` (its place is taken), `not-pruned`, or what the app has no place for.
3. Import. Same document again changes only what changed. An OpenAPI document cannot say
   `{{var}}`: where a request holds one and the document shows nothing, or the schema's example, the
   variable stays.

```json import_document
{ "workspace": "Shop", "paths": ["/path/to/openapi.yaml"] }
```

4. Report written, `unchanged`, kept out and `failed`; `degradations`; `secretsWithoutValue` for
   the person to fill.
5. Imported requests have no tests: add them and run ([scripts.md](scripts.md)).

`prune: true` removes what the document no longer has: only when asked. What a person edited since is
never removed.

## Export

`export_document` writes a file of this machine; `path` is **absolute**. `.json` gives JSON, else
YAML. Put it in the project of the API. Export after a green run.

Formats: `openapi` (Request), `asyncapi` (Realtime); also `mandor`, `postman`, `insomnia`, `bruno`.

### All of it or a part

| Option        | What comes out                                                                      |
| ------------- | ----------------------------------------------------------------------------------- |
| `workspace`   | the whole workspace                                                                 |
| `id`          | one collection, folder or request (`list_items` gives ids), in place of `workspace` |
| `tags`        | only requests and messages that wear one of these tags                              |
| `excludeTags` | all but those that wear one of these                                                |
| `connections` | only these connections as servers of an AsyncAPI, by name or id                     |

With `id`, no doc and no connection comes unless `docs` or `connections` name it, and
`connectionsLeftOut` names the connections an AsyncAPI went without: its servers. Messages and
requests made only to test stay out of the contract with `excludeTags: ["check"]`.

```json export_document
{ "id": "<id of Orders>", "format": "openapi", "path": "/path/to/shop/orders.yaml" }
```

### Variables: keep or resolve

| `variables`      | Document holds                                                              | Use when                                    |
| ---------------- | --------------------------------------------------------------------------- | ------------------------------------------- |
| `keep` (default) | names, not values: guides and descriptions keep `{{name}}`; `servers` below | publishing, sharing, committing             |
| `resolve`        | values of `environment` (or the default one)                                | a reader or tool that cannot fill the names |

`keep` and `servers`: each environment with a `baseUrl` is one, with its address; with no
environment it stays `{baseUrl}`.

`resolve` writes them in guides and descriptions too. Person says nothing: `keep`. A secret is never
written, either way.

```json export_document
{
    "workspace": "Shop",
    "format": "openapi",
    "path": "/path/to/shop/openapi.json",
    "version": "1.0.0",
    "title": "Shop API",
    "docs": ["Getting started", "Checkout flow"],
    "overwrite": true
}
```

```json export_document
{
    "workspace": "Shop",
    "format": "openapi",
    "path": "/path/to/shop/openapi.local.yaml",
    "variables": "resolve",
    "environment": "Local"
}
```

A file already there is not replaced unless you say so:

```json export_document fails
{ "workspace": "Shop", "format": "openapi", "path": "/path/to/shop/openapi.json" }
```

```text
overwrite: true
```

```json export_document
{
    "workspace": "Shop live",
    "format": "asyncapi",
    "path": "/path/to/shop/asyncapi.yaml",
    "excludeTags": ["check"]
}
```

Other options: `without` (parts to leave out).

Read the answer and report: `operations`, `notWritten` and `partly` (did not fit the format, with
why), `leftAsVariables`, `asText` (a `{{name}}` outside quotes in JSON left as text),
`variablesInExamples` (examples still show a `{{name}}`: give the field an example in its schema, or
export with `variables: "resolve"`). Then open the file and check it says what you expect.

In an OpenAPI example a `{{name}}` gives way to the example its schema brings (`examples` or
`example`): a parameter or a header writes none of its own, a body field takes the first.

`unresolvedExamples`: an example keeps a `{{name}}` that nothing resolves and so breaks its schema,
and the schema brings no example to show instead; it is left out. Export with `variables: "resolve"`
and an `environment` that defines it, write a real value in the example, or give the field an
example in the schema, `"examples": ["Secret-123"]`. A secret stays out either way.

`missingModels` (`openapi`, `asyncapi`): schemas call these models and none is there, each with
what calls it. The document points at nothing: `create_models` or fix the call, then export again.

`missingResponses`: the same, of shared responses. No example of them was written: `save_response` or
fix the call, then export again.

Same method and path twice: one is written, the others are in `notWritten`. A repeated `operationId`
is written once; the other request gets one from its route. CLI: `mandor export` says both on stderr,
with name and place, and still exits 0. A missing model or shared response exits 1.
