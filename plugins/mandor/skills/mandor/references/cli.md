# The CLI

`mandor`: one program, no app open, no account. Needs Node 22.19 or later. Reads the origins Mandor
shows on this machine, from any folder.

```sh
npm install --global @usemandor/cli
npx -y @usemandor/cli ls
```

Many commands in a row: install it, `npx` starts slower. `mandor <command> --help` is the last word;
`mandor --version` says which one you have.

## Which command

| You want                                        | Command                            |
| ----------------------------------------------- | ---------------------------------- |
| Start a repo without the app                    | `mandor init`                      |
| Names and ids of everything                     | `mandor ls`                        |
| Create, edit, delete, read one thing            | `mandor tool <name>`               |
| Send and test a request, a folder, a collection | `mandor run`                       |
| Send a url or a curl, saving nothing            | `mandor send`                      |
| A saved request as a curl command               | `mandor curl`                      |
| Send Realtime messages                          | `mandor tool test_connection`      |
| Bring an OpenAPI, Postman, AsyncAPI... in       | `mandor import`                    |
| Write openapi.json, asyncapi.json, Postman...   | `mandor export`                    |
| Know if the contract file is out of date        | `mandor export` with `--check`     |
| Check a `.mandor.yaml`, or a whole origin       | `mandor validate`, `mandor schema` |
| Give the tools to an agent                      | `mandor mcp`                       |

MCP tools in your list: use them to write, they are one process and faster. The CLI fits scripts, CI,
`ls`, `run` of a big collection and `--check`.

## Start a repo: `mandor init`

```sh
mandor init api --app request --name "Payments"
```

`--app` is `request` or `realtime`. It writes `mandor.yaml` and keeps `.mandor/` out of git; a repo
already there stays as it is, and nothing is committed. Then `mandor tool create_workspace` with
`--repo api`.

## Address

Names the app shows, joined with `/`: `Payments/Orders/Create order` is workspace, collection,
request. Quote it when it has spaces. Two things with the same name: exit 2, use `--id` with the id
`mandor ls` prints.

```sh
mandor ls
mandor ls "Payments/Orders" --json
mandor run --id payments/orders/create
```

## Edit: `mandor tool`

Every tool of the server, same input, same answer, same refusals. All the other references apply:
their JSON goes here as it is.

```sh
mandor tool
mandor tool create_request --help
mandor tool list_items '{"workspace":"Payments"}'
mandor tool create_request --input request.json
mandor tool run_collection --input run.json --permission test
```

- Input with quotes or many lines: write a file, `--input request.json`; or stdin with `-`.
  PowerShell and cmd break JSON written as an argument.
- Answer: JSON on stdout. Take `id` and `hash` from it for the next call. `--json`: one line.
- Sends need `--permission send` or `test` in that command. Without it: exit 2, it names the flag.
- Update and delete need `expectedHash`: read first, as over MCP.
- Many writes: `--batch`. One process, one call a line, in order:
  `{"tool":"create_request","input":{…}}`. One answer a line: `line`, `ok`, `value` or `error`.
  A failed line does not stop the rest; `--stop-on-error` does. Exit not 0 when one failed.
  `--permission` still needed. The whole batch is one save, at its end.

```sh
mandor tool --batch calls.jsonl
mandor tool --batch calls.jsonl --stop-on-error
```

## Try without saving: `mandor send`

```sh
mandor send https://api.example.com/health
mandor send --workspace Payments --env Local '{{baseUrl}}/orders' --json
mandor send --var token=$API_TOKEN curl -X POST https://api.example.com/orders -d 'sku=tea'
mandor send --save "Payments/Orders/List orders" https://api.example.com/orders
mandor send --out report.pdf https://api.example.com/report
```

- Options of Mandor first; from the first other word on, it is the curl, with or without `curl`.
  A whole command in quotes, or `-` to read it from stdin. One of Mandor written after the url
  sends nothing (exit 2).
- `--workspace` and `--env` give `{{variables}}`; `--var` sets one. `--origin` and `--repo` as in
  the other commands.
- `--save` keeps the request as written; it keeps no file, and warns of each one. `--out`, or
  curl's `-o`, writes the body as it arrived.
- An option of curl that would change the send or its output and is not followed (`-i`, `-f`,
  `--retry`, `-w`) is named in `warnings`.
- Exit 0 means a whole answer came, at any status: read the status.
- `-d @file` and `-F field=@file` are read here. Through `mandor tool send_request` with `curl`
  no file is ever read.

## A request as curl: `mandor curl`

```sh
mandor curl "Payments/Orders/Create order" --env Staging
mandor curl --id payments/orders/create --var sku=tea
```

Sends nothing. Variables resolved, inherited auth written, every secret left as `{{name}}`.
A body or field that waits for a file is said on stderr: the command does not carry it.
`--repo` and `--origin` pick where it reads.

## Test: `mandor run`

Request only. Runs scripts and tests top to bottom, in the order of the app.

```sh
mandor run "Payments/Orders" --strict
mandor run "Payments/Orders" --env Staging --var token=$API_TOKEN --json
mandor run Payments --tags smoke --exclude-tags slow --bail
mandor run Payments --strict --out reports --reporter junit
```

- `--strict` always, to say "checked": it fails a request with no test that answers 400 or more, and
  any answer that differs from its example, was not judged against its schema, has a status with no
  example on a request with own examples and a schema, or accepts a body `bodySchema` refuses.
- A workspace alone (`mandor run Payments`) runs every collection of it.
- `--var name=value`: for this run only, above every other value. It takes a secret too, and prints it
  nowhere; but it stays in the history of the shell. Better `MANDOR_VAR_<NAME>`.
- A `--var` that changes the address, in `run` or `send`, does not hold a secret back: it goes
  there, because the person wrote it.
- Files: none travel in a workspace. A run takes the ones the person picked in the app on that
  machine; with no app, the person names them: `--file <field>=<path>`, `--body-file <path>`. Never
  pick one yourself: ask which. A field or a body that no request of the run has: exit 2.
- `--no-scripts`: no test runs; nothing is checked. Not with `--strict`.
- `--json`: read `passed`, `totals`, `steps`, `unreadable`, `stopped`. Never read the drawn report.
- `--cacert ca.pem`: private authority. `--insecure`: only if the person asks.
- One value set by a request reaches the next ones of that run, and no other run.

In a pipeline: [ci.md](ci.md).

## Bring in: `mandor import`

```sh
mandor import openapi.yaml --workspace Payments --dry-run --json
mandor import openapi.yaml --workspace Payments
mandor import ./bruno-collection --workspace Payments --prune
mandor import openapi.yaml --new-workspace Payments
```

`--workspace` takes one that is there. `--new-workspace [name]` makes one from the document: an
environment per server, requests on `{{baseUrl}}`, the auth on the workspace; a new API from a
whole contract goes this way. Same document again, with `--workspace`: updates what it wrote,
leaves what a person edited. `--prune` also removes what the document no longer has: look at
`--dry-run` first. Scripts of another app (Postman, Insomnia, Bruno) come in as they were and the
report says which use its API; `--convert-scripts` rewrites them and lists what is left.

## Take out: `mandor export`

```sh
mandor export "Payments/Orders" --format openapi --out openapi.json
mandor export "Payments/Orders" --format openapi --env Production --variables resolve --out openapi.json
mandor export Payments --format openapi --title "Payments API" --doc-version 2.0.0 --doc "Getting started" --out partner.yaml
mandor export Payments --format postman --without scripts,docs --tags partner --exclude-tags draft
mandor export "Payments/Orders" --format openapi --out openapi.json --check
```

- Formats. Request: `openapi`, `postman`, `insomnia`, `bruno`, `mandor`. Realtime: `asyncapi`,
  `insomnia`, `bruno`, `mandor`.
- `.json` in `--out` writes JSON, else YAML. `--json-document`: JSON to stdout too. No `--out`: stdout.
- `--variables keep` (default) leaves `{{name}}` and declares it; `resolve` writes values of the first
  `--env`. A secret stays by name in both.
- With `keep`, examples of an `openapi` or `asyncapi` that show a `{{name}}` are told on stderr with
  where (exit 0): give the field an example in its schema, or use `--variables resolve`.
- `--env`, `--doc`, `--connection`: keep only those named; repeat for more.
- A collection takes no doc and no connection unnamed, as in the app. An `asyncapi` of one then has
  none of the workspace's servers, and stderr names the connections left out (exit 0).
- `--check` writes nothing: exit 1 when the file is not what the workspace exports now. Same options as
  the export that wrote it.
- stderr tells what the format could not carry. Pass it on.
- A model a schema calls (`openapi`, `asyncapi`) or a shared response a request calls, and the
  workspace does not have: named on stderr with what calls it (`mandor tool export_document`
  answers them as `missingModels`, `missingResponses`). The file is written, exit 1: make it or fix
  the call, and export again.

## Workspace files

```sh
mandor validate shop.mandor.yaml --strict --json
mandor validate ./collections
mandor schema --out workspace.schema.json
```

In a folder with a `mandor.yaml`, `validate` also checks every example, body and payload against
its schema (`brokenExamples` with `--json`): a warning, an error with `--strict`. A value with a
`{{variable}}` is not judged, nor the body of a request whose every example is a 4xx: it is there
to be refused. Each finding names its `item`: a request by its address, as `ls` writes it, a model
or a shared response by its name.

[workspace-file.md](workspace-file.md).

## Where it reads

- Default: every origin of both apps. `--origin <name>`: one.
- `--repo <dir>`: a checkout, on a machine with no app. Writes there are not committed: the job does it.
  They answer `committed: false` with no `commitError`, which is normal.
- In an origin of Mandor each write is one commit. Mandor sends it when it syncs; never push it.

## Exit codes

| Code | Means                                                                     | Do                        |
| ---- | ------------------------------------------------------------------------- | ------------------------- |
| 0    | Done. In `run`, nothing failed: read `totals.unverified`                  |                           |
| 1    | A test failed; `--check` found a difference; a document cannot be read;   | Read the answer; fix      |
|      | an export calls a model or a shared response that is not there            |                           |
| 2    | Command or JSON written wrong; address of nothing or of two; missing flag | Read stderr; fix the call |
| 3    | `mandor tool`: the tool refused                                           | Do what the message says  |
| 130  | Cut with Ctrl+C or a signal                                               | Go on, as below           |

Data on stdout, words on stderr: parse only stdout.

A batch cut short: every line done was already answered on stdout, so send from the first line with
no answer. Output lost: `list_items` says what is there.
