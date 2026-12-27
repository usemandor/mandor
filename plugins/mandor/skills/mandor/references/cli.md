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
| Send Realtime messages                          | `mandor tool test_connection`      |
| Bring an OpenAPI, Postman, AsyncAPI... in       | `mandor import`                    |
| Write openapi.json, asyncapi.json, Postman...   | `mandor export`                    |
| Know if the contract file is out of date        | `mandor export` with `--check`     |
| Check a `.mandor.yaml`                          | `mandor validate`, `mandor schema` |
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
  `--permission` still needed. Each write is its own commit.

```sh
mandor tool --batch calls.jsonl
mandor tool --batch calls.jsonl --stop-on-error
```

## Test: `mandor run`

Request only. Runs scripts and tests, in the order of the app.

```sh
mandor run "Payments/Orders" --strict
mandor run "Payments/Orders" --env Staging --var token=$API_TOKEN --json
mandor run Payments --tags smoke --exclude-tags slow --bail
mandor run Payments --strict --out reports --reporter junit
```

- `--strict` always, to say "checked": it fails a request with no test that answers 400 or more, and
  any answer that differs from its example, in body or `Content-Type`.
- `--var name=value`: for this run only, above every other value. It takes a secret too, and prints it
  nowhere; but it stays in the history of the shell. Better `MANDOR_VAR_<NAME>`.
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
```

The workspace has to be there: `mandor tool create_workspace`. Same document again: updates what it
wrote, leaves what a person edited. `--prune` also removes what the document no longer has: look at
`--dry-run` first.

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
- `--env`, `--doc`, `--connection`: keep only those named; repeat for more.
- `--check` writes nothing: exit 1 when the file is not what the workspace exports now. Same options as
  the export that wrote it.
- stderr tells what the format could not carry. Pass it on.

## Workspace files

```sh
mandor validate shop.mandor.yaml --strict --json
mandor schema --out workspace.schema.json
```

[workspace-file.md](workspace-file.md).

## Where it reads

- Default: every origin of both apps. `--origin <name>`: one.
- `--repo <dir>`: a checkout, on a machine with no app. Writes there are not committed: the job does it.
- In an origin of Mandor each write is one commit. Mandor sends it when it syncs; never push it.

## Exit codes

| Code | Means                                                                     | Do                        |
| ---- | ------------------------------------------------------------------------- | ------------------------- |
| 0    | Done. In `run`, nothing failed: read `totals.unverified`                  |                           |
| 1    | A test failed; `--check` found a difference; a document cannot be read    | Read the answer; fix      |
| 2    | Command or JSON written wrong; address of nothing or of two; missing flag | Read stderr; fix the call |
| 3    | `mandor tool`: the tool refused                                           | Do what the message says  |
| 130  | Cut with Ctrl+C or a signal                                               | Run it again              |

Data on stdout, words on stderr: parse only stdout.
