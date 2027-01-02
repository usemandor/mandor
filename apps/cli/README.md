# @usemandor/cli

`mandor` runs the collections of [Mandor Request](https://usemandor.com/) from a
terminal or a CI job: it sends the requests in the order the app shows them, runs their scripts
and tests, and exits with a code that says how it went.

It needs Node 22.19 or later, and nothing else: no account, no server, no app installed.

```sh
npm install -g @usemandor/cli
mandor ls                                   # every workspace on this machine, with names and ids
mandor run "Payments/Orders" --env Staging
```

Or without installing it: `npx @usemandor/cli run "Payments/Orders"`.

## Where it reads from

From any folder, `mandor` reads the origins Mandor shows on this machine. `--origin <name>`
reads only one of them. On a machine without Mandor, like a CI job, point it at the folder your
work syncs to with `--repo <dir>`.

## Commands

- `mandor ls [address]` lists the workspaces of Mandor Request and Mandor Realtime as a tree:
  collections, folders and requests, with the method, the tags and the id of each request, and the
  models and shared responses each one has.
- `mandor init [folder] --app request|realtime` starts an empty repo of Mandor, without the app:
  its `mandor.yaml`, with `.mandor/` kept out of git. A folder that holds one is left as it is.
  Nothing is committed.
- `mandor run <address>` runs a collection, a folder or a request. The address joins the names the
  app shows with `/`: `"Payments/Orders/Create order"`. A name keeps its own `/`, as in
  `"Payments/Orders/GET /orders/{id}"`. `--id <id>` names it by the id `ls` prints instead.
- `mandor send <url | curl …>` sends a request without creating anything, with `--workspace` and
  `--env` for its variables, and `--save` keeps it. The options of Mandor go before the curl;
  `--out <file>`, or curl's `-o`, writes the body as it arrived. A
  `text/event-stream` answer is written event by event while it arrives, until Ctrl+C.
- `mandor curl <address>` prints a saved request as a curl command. Every secret stays as
  `{{name}}`.
- `mandor import <file> --workspace <name>` brings an OpenAPI, Postman, Insomnia, Bruno, HAR or
  AsyncAPI document into a workspace, as the app does: its collections, with the environments and
  the connections it carries. Run it again and it updates what it wrote, and tells apart what it
  left as it was (`unchanged`); what you edited since, and what the document no longer has, stay
  as they are.
  `--new-workspace [name]` makes a workspace of the whole document instead, and is the only way in
  for a workspace file of Mandor.
  `--prune` removes what the document dropped, unless you edited it since: what a person edited is
  never pruned, and neither is an environment. `--dry-run` tells what it would do, `--json` prints
  it for a program.
- `mandor export <address> --format <format>` writes what the app exports: a workspace, a
  collection, a folder or a request, as OpenAPI, AsyncAPI, Postman, Insomnia, Bruno or the
  Mandor file. The address is the one `run` takes, and so are `--id`, `--tags` and
  `--exclude-tags`. The document goes to stdout, or to the file or folder `--out` names, and what
  it tells goes to stderr. `--title`, `--doc-version`, `--env`, `--doc`, `--connection` and
  `--without` tailor it for someone else: its title and version, only the environments you name,
  the docs and the connections that go with it, and none of the scripts, examples, docs,
  environments or variables. An OpenAPI or AsyncAPI document is JSON into a `.json` file, or on
  stdout with `--json-document`, and YAML otherwise. A `{{name}}` leaves as written;
  `--variables resolve` writes the value the environment of `--env`, or the default one, gives it,
  and names what it left. The value of a secret is never in it, with any of them. A model or a
  shared response that is called and not there is named on stderr, and the exit code is `1`.
- `mandor validate <file>` tells whether a workspace file (`.mandor.yaml`) meets the format, as the
  apps read it, with the line and the column of each problem. It reads that one file and nothing
  else. A key the format does not list is a warning, and an error with `--strict`. Given the folder
  of a repo of Mandor, it names the stored files that cannot be read, the calls to a model or a
  shared response that is not there and the examples that do not meet their schema; the calls and
  the examples are warnings, and errors with `--strict`. `--json` prints the report for a program.
- `mandor schema` prints the JSON Schema of that file, or writes it with `--out <file>`, for an
  editor to check the file as it is typed.

The main options of `run`:

| Option                                   | What it does                                                                                                                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--env <name>`                           | Resolve against this environment, by name or id                                                                                                                                                                     |
| `--var <name=value>`                     | Set a variable for the run, above what the files give; repeatable                                                                                                                                                   |
| `--file <field>=<path>`                  | Send this file in that form field; repeatable                                                                                                                                                                       |
| `--body-file <path>`                     | Send this file as the binary body                                                                                                                                                                                   |
| `--tags <list>`, `--exclude-tags <list>` | Run only, or leave out, the requests with these tags                                                                                                                                                                |
| `--bail`                                 | Stop at the first request that does not pass                                                                                                                                                                        |
| `--strict`                               | Fail a request no test checked when it answers 400 or more, with GraphQL errors, or with a GraphQL answer too large to check (over 16 MiB); and any answer that differs from its example, in body or `Content-Type` |
| `--no-scripts`                           | Send the requests without running their scripts, so no test runs                                                                                                                                                    |
| `--cacert <file>`, `--insecure`          | Trust another authority, or skip verifying certificates, in every send                                                                                                                                              |
| `--json`                                 | Print the run as one JSON document, for a program                                                                                                                                                                   |
| `--out <dir>`, `--reporter <json,junit>` | Write `mandor-results.json` and `mandor-junit.xml` for CI                                                                                                                                                           |

A workspace carries no files: a file field and a binary body travel without one, and each person
chooses it in the app. A run on the same machine takes what was chosen there; a CI job names it
with `--file` or `--body-file`, and a request with a file nobody chose fails naming the field.

A run holds each answer to the example of its status, and tells in the terminal, `--json` and
JUnit, only when there is something to say: what differs, the fields the schema does not name, the
documented headers that did not come and a body sent that breaks its schema. Only `--strict` fails a
request for it, and only for what differs.

`mandor <command> --help` lists every option of a command.

## Every tool from the terminal

`mandor tool` runs any tool an agent has over MCP, from a shell or a script: the same tools, the
same checks and the same answers. A tool takes one JSON object, as an argument, from a file with
`--input <file>`, or from stdin with `-`, and answers JSON on stdout.

```sh
mandor tool                              # every tool, one a line
mandor tool create_request --help        # what a tool does and what it takes
mandor tool list_items '{"workspace":"Payments"}'
mandor tool create_request --input request.json
echo '{"id":"payments/orders"}' | mandor tool run_collection - --allow-execute
```

Many calls at once go in one process with `--batch <file | ->`: one
`{"tool": "<name>", "input": {…}}` a line, run in order, and one JSON answer a line on stdout, with
`line`, `ok` and `value` or `error`. A line that fails does not stop the ones after it, unless
`--stop-on-error` is given, and the exit code is not `0` when any failed. The whole batch is saved to
the history as one change, when it ends.

```sh
mandor tool --batch calls.jsonl
```

`--permission`, `--allow-execute`, `--allow-scripts`, `--allow-secrets-env`, `--repo` and
`--origin` mean what they mean for [`mandor mcp`](#use-with-agents). `--json` writes the answer on one line even in a
terminal, and writes the list or the help of a tool as JSON. Ctrl+C cuts what the tool has open:
the request, the socket or the clone.

The exit code says how it went: `1` when what was sent answers `"passed": false`, `2` when the
command or its JSON is written wrong, `3` when the tool refuses, with its reason on stderr.

## Use with agents

`mandor mcp` serves your workspaces to an AI agent over MCP. Add it to the agent once:

```sh
claude mcp add mandor -- npx -y @usemandor/cli mcp
```

The agent can then list and read collections, environments, models, connections and docs; create and
update collections, folders, requests, examples, models, shared responses, messages and connections;
import an API document; and delete what it made. Everything it reads carries a hash, and every edit or deletion hands that
hash back: if the file changed since, because you saved it in the app, nothing is written and
the agent reads it again. The value of a secret variable never reaches it, and the values it hands
with a send are for that send only: a destination they move gets no secret and no token.
With `export_document` it writes a collection or a workspace to a file of this machine, as
`mandor export` does, and answers what the format had no place for.
`--origin <name>` or `--repo <dir>` limit what it sees. Added before Mandor was ever opened, it
starts all the same, and each tool asks to open Mandor once.

Nothing reaches the network unless you allow it. One value says how far:

```sh
claude mcp add mandor -e MANDOR_VAR_TOKEN=... -- npx -y @usemandor/cli mcp --permission test-secrets
```

| `--permission`    | What the agent can do                                                        |
| ----------------- | ---------------------------------------------------------------------------- |
| `write` (default) | Read and write what is saved; nothing is sent                                |
| `send`            | Also send requests, run collections and test connections, to the url written |
| `test`            | Also run the scripts of what it sends, so their tests check the answers      |
| `test-secrets`    | Also use `MANDOR_VAR_<NAME>` of the server's environment, secrets included   |

The flags say the same one at a time, and are not mixed with `--permission`:

| Flag                  | What the agent can do                                                     |
| --------------------- | ------------------------------------------------------------------------- |
| `--allow-execute`     | Send a request, run a collection and test a connection                    |
| `--allow-secrets-env` | Use `MANDOR_VAR_<NAME>` of the server's environment, secrets included     |
| `--allow-scripts`     | Run the scripts of what it sends; without it, their tests are not checked |

An agent allowed secrets can send them to any url it writes in a request: allow them where you
trust the agent with them. Whatever comes back to it reads `[redacted]` in place of a secret,
however the server echoed it.

### Claude Code plugin

The `mandor` plugin brings the server and the skill together. In Claude Code:

```
/plugin install mandor --marketplace usemandor/mandor
```

It asks what the agent may do, one of the `--permission` values above; change it later with
`/plugin configure mandor@usemandor`. Claude Code older than 2.1.275:
`claude plugin marketplace add usemandor/mandor`, then `claude plugin install mandor@usemandor`.

The server it starts is `npx -y @usemandor/cli mcp`: a `@usemandor/cli` installed in the project
takes its place.

### The skill alone

The `mandor` skill teaches the agent this CLI and the server: how to build and document an API,
register, import, run, test and export, and what never to ask for. Install it from
[skills.sh](https://skills.sh) like any skill, in the project or with `-g` for all of them:

```sh
npx skills add usemandor/mandor
```

## Saved to the history

What `mandor import`, `mandor tool` and `mandor mcp` write into an origin of Mandor is saved, one
change at a time, as the app saves it, and the app sends it on when it syncs. In a folder handed with `--repo` nothing is
committed: git there is yours, or your job's. `mandor` never pushes. An agent that leaves while a
write is under way does not cut it: `mandor mcp` finishes it before it exits.

## Secrets

A value marked secret stays in the app that keeps it. A run gets it only from `--var` or from a
variable of the process named `MANDOR_VAR_<NAME>` (`api-key` is `MANDOR_VAR_API_KEY`), and no
report prints it. Without one, `{{name}}` is sent as written.

## In GitHub Actions

```yaml
- uses: actions/checkout@v7
  with:
      repository: acme/api-collections # where your Mandor work syncs
      path: collections
      token: ${{ secrets.COLLECTIONS_TOKEN }}
- uses: actions/setup-node@v7
  with:
      node-version: 22
- run: npx @usemandor/cli run "Payments/Orders" --repo collections --env Staging --out reports
  env:
      MANDOR_VAR_API_TOKEN: ${{ secrets.API_TOKEN }}
- uses: actions/upload-artifact@v7
  if: always()
  with:
      name: mandor-reports
      path: reports # mandor-results.json and mandor-junit.xml
```

## Keeping a contract in step

`mandor export` writes the same bytes every time for the same workspace, so a file committed from
it can be checked. On a pull request, `--check` writes nothing: it compares the file with what the
workspace exports now and exits `1` naming the file when they differ.

```yaml
# on a pull request
- uses: actions/checkout@v7
- uses: actions/checkout@v7
  with:
      repository: acme/api-collections # where your Mandor work syncs
      path: collections
      token: ${{ secrets.COLLECTIONS_TOKEN }}
- uses: actions/setup-node@v7
  with:
      node-version: 22
- run: npx @usemandor/cli export "Payments" --format openapi --repo collections --out contracts/payments.yaml --check
```

On the main branch, the same command without `--check` writes the file, and a last step publishes
`contracts/`:

```yaml
# on the main branch, after the same three steps
- run: npx @usemandor/cli export "Payments" --format openapi --repo collections --out contracts/payments.yaml
- run: |
      git config user.name "contracts"
      git config user.email "contracts@users.noreply.github.com"
      git add contracts
      if ! git diff --cached --quiet; then
        git commit -m "docs: update the Payments contract"
        git push
      fi
```

## Handing a collection to someone else

After a deploy, export only what a partner may see: one folder, the requests tagged `partner`,
the production server as the only server, your own title and version, and the docs of your
workspace that explain it. A secret never leaves, with or without these options.

```yaml
- uses: actions/checkout@v7
  with:
      repository: acme/api-collections
      path: collections
      token: ${{ secrets.COLLECTIONS_TOKEN }}
- uses: actions/setup-node@v7
  with:
      node-version: 22
- run: >
      npx @usemandor/cli export "Payments/Public" --tags partner --format openapi
      --title "Payments API" --doc-version "$VERSION" --env Production
      --doc "Getting started" --doc Errors --repo collections --out dist/payments.yaml
  env:
      VERSION: ${{ github.ref_name }}
- run: npx @redocly/cli build-docs dist/payments.yaml --inlineBundle --output dist/payments.html
  env:
      REDOCLY_TELEMETRY: 'off' # without it, the page reports its use to Redocly from the browser of the reader
- uses: actions/upload-artifact@v7
  with:
      name: payments-api
      path: dist # the OpenAPI, and the page Redocly draws from it
```

What goes along with the requests, in an `openapi` and an `asyncapi`:

| Option                | What it does                                                                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--env <name>`        | Keep only this environment, by name or id, as the servers of an `openapi`; without it, every environment with a `baseUrl` is one                           |
| `--doc <name>`        | Put this doc, by its title or its file, in the description of the document: a section each, in the order given, that any viewer shows above the endpoints  |
| `--connection <name>` | Put this connection, by name or id, as a server of an `asyncapi`: its address with the value its environment gives to each variable, a secret by name only |

All three repeat. A collection or a folder takes no doc and no connection until one is named; a
whole workspace takes them all, and naming some keeps only those. A name nobody has, or one the
format has no place for, exits `2`.

For a partner who works in Postman, use `--format postman` instead; a Postman collection has no
place for `--doc-version`, so leave that option out.

## Exit codes

| Code  | Meaning                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`   | No request or test failed; a request no test checked passes, and the report counts it as not verified                                                                                                                                                                                                                                                                                                               |
| `1`   | A request or a test failed, a file under the address could not be read, an import could not write an entry, or a workspace file has an error; with `--strict`, also a request no test checked that answered 400 or more, with GraphQL errors or with a GraphQL answer too large to check for errors (over 16 MiB), an answer that differs from its example, or a key `validate` finds that the format does not list |
| `2`   | The command is written wrong, the address matches nothing, more than one or no request, the app does not import the document, or a file to import or validate cannot be read                                                                                                                                                                                                                                        |
| `3`   | A tool run with `mandor tool` refused: its reason is on stderr                                                                                                                                                                                                                                                                                                                                                      |
| `130` | Ctrl+C, a SIGTERM or a closed terminal cut the run, the import or the check                                                                                                                                                                                                                                                                                                                                         |

## License

AGPL-3.0-only. The package carries the license beside the program, in `dist/LICENSE`, and the
notices of the libraries it bundles in `dist/THIRD-PARTY-NOTICES.txt`. Each release is built by
the `release` workflow of [usemandor/mandor](https://github.com/usemandor/mandor) and published with
provenance.
