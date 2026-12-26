---
name: mandor
description: Work with API collections kept in Mandor, over its MCP server (`mandor mcp`) or its CLI (`mandor`). Use when the person wants to add, fix or delete API requests, GraphQL operations, messages or connections; import an OpenAPI, Postman, Insomnia, Bruno, HAR or AsyncAPI document; write or check a `.mandor.yaml` workspace file; write request scripts or tests; run a collection and read its result; or run Mandor in CI.
---

# Mandor

API collections, kept as files on the person's machine. Two apps show them. One workspace belongs
to one app.

| App               | Holds                                                                                  | Who sends     |
| ----------------- | -------------------------------------------------------------------------------------- | ------------- |
| Request, `sync`   | HTTP and GraphQL requests                                                              | app, MCP, CLI |
| Realtime, `async` | WebSocket, Socket.IO and GraphQL connections; messages and GraphQL operations for them | app only      |

## Way in

1. `mandor` MCP tools present: use them. CLI then only for `validate` and `schema`.
2. No tools, shell present: CLI, `npx @usemandor/cli <command>`. Lists, runs, imports, validates.
   Cannot edit one item.
3. Must create or edit an item, no tools: give the person this command, with the flags of
   [Permissions](#permissions) the job needs after `mcp`. The person runs it:

    ```sh
    claude mcp add mandor -- npx -y @usemandor/cli mcp --allow-execute
    ```

Arguments are in the schema of each tool and in `mandor <command> --help`. Here: what those do not
say.

Read the reference before the job:

| Job                                      | Read                                                         |
| ---------------------------------------- | ------------------------------------------------------------ |
| Write or fix a `.mandor.yaml` file       | [references/workspace-file.md](references/workspace-file.md) |
| Write or fix a script or a test          | [references/scripts.md](references/scripts.md)               |
| Run in a CI job, or parse a saved report | [references/ci.md](references/ci.md)                         |

## Rules

Strict. Every job.

1. **Change through tools.** MCP or CLI: they check each change and save it in the history the app
   syncs. Hands off the files of the workspaces; no git on them. One exception: a `.mandor.yaml` the
   person handed you or asked for. That one you edit.
2. **Read, then write.** `get_item`, `list_connections` and every write answer a `hash`. Update and
   delete take it as `expectedHash`. Refused means the person edited since: read again, redo the
   change on what is there now. Same field changed by both: ask.
3. **A field you send replaces the whole field.** Lists (`headers`, `query`, `pathParams`, `tags`)
   and groups (`body`, `auth`, `scripts`, `graphql`). One header more: send every header you read,
   each line with all its keys, plus the new one. A field you leave out stays.
4. **Copy ids.** `<workspace id>/<path>`, exactly as a tool listed it.
5. **Secrets by name.** Write `{{name}}`. The person types the value in the app. Never ask for it,
   never write it in an item, script, file or answer. Pasted in the chat: do not repeat or store it.
   Answers show it as `[redacted]`.
6. **Send only where asked.** A send goes to the url written in the item. Not a host the person
   named: ask first.
7. **Say "checked" or "sent".** `passed` only means nothing failed. Count what a test checked apart
   from what was only sent.
8. **A flag is missing: name it.** The person decides. No detour through `mandor run` in a shell
   unless they ask.
9. **Delete only on request, or your own leftovers** of a probe.

## Find

| Want                      | MCP                               | CLI                                  |
| ------------------------- | --------------------------------- | ------------------------------------ |
| Workspaces, and their app | `list_workspaces`                 | `mandor ls --json`                   |
| Collections and items     | `list_items` (`under` narrows it) | `mandor ls "Payments/Orders" --json` |
| One item whole            | `get_item`                        | none                                 |
| Variables                 | `list_environments`               | none                                 |
| Connections               | `list_connections`                | none                                 |
| Docs of the workspace     | `list_docs`, `get_doc`            | none                                 |
| Origins: where they live  | `list_origins`                    | none                                 |

A repository the person names, url or folder, not yet listed: `add_origin` brings its workspaces.
Never a password or token in the url.

CLI address: names the app shows, joined with `/`. A name keeps its own `/`:
`"Payments/Orders/GET /orders/{id}"`. Matches more than one thing: exit 2, then
`mandor run --id <id>` with an id `ls` printed.

## Register

1. `list_workspaces`: take one of the right app. None: `create_workspace` makes one, or the person imports a
   [workspace file](references/workspace-file.md) you write.
2. `list_items`: reuse the collection or folder that fits. None fits: `create_collection`,
   `create_folder`, with the settings `update_folder` takes.
3. `list_environments`: use the variable names that exist. One is missing: `update_environment` adds it.
4. Create or update with the tool of that kind. No tool writes another kind.

    | Item                       | Create                     | Update                     |
    | -------------------------- | -------------------------- | -------------------------- |
    | HTTP request               | `create_request`           | `update_request`           |
    | GraphQL request            | `create_graphql_request`   | `update_graphql_request`   |
    | Realtime WebSocket message | `create_message`           | `update_message`           |
    | Realtime Socket.IO message | `create_socketio_message`  | `update_socketio_message`  |
    | Realtime GraphQL operation | `create_graphql_operation` | `update_graphql_operation` |
    | Realtime connection        | `create_connection`        | `update_connection`        |

5. HTTP or GraphQL request: write its test. `--allow-execute` on: send it, read the
   [verdict](#verdict). Off, or Realtime: read it back.

Done when every item asked for exists, each was sent or read back, and the person knows what is left
for them: secrets, variables, scripts to approve.

Shapes:

- **Url**: `{{baseUrl}}/orders/{id}`. `{{name}}` is a variable; `{id}` takes its value from
  `pathParams`. A variable nobody defines goes out as literal text.
- **Line** of `headers`, `query`, `pathParams`, `params`: `key`, `value`. Optional: `enabled` (`false`
  keeps it unsent), `description`, `required`, `schema` (JSON text), `meta`.
- **Auth**: absent inherits from folder, collection, workspace. `{ "type": "none" }` sends none.
- **Body** `form`: a field with `kind: "file"` sends the file its `value` names.
- **GraphQL request**: no method, no HTTP body; goes out as a POST of JSON.
  `graphql: { query, variables, operationName }`, `variables` is JSON **text**. `schema` is the id of
  a schema saved in the workspace; absent, the schema comes from introspection.
- **Message** of Realtime: one kind per transport, and each is sent only by its connection. A
  Socket.IO message is emitted as its `event`, or as its name when it has none.
- **GraphQL operation** of Realtime: same `graphql` block; query, mutation or subscription. No url:
  the open GraphQL connection sends it. After a drop only a subscription resumes; a query or mutation
  under way is reported lost, never sent twice.
- **Connection**: `websocket` and `graphql` dial `ws://` or `wss://`; `socketio` dials `http://` or
  `https://`. `graphql` group: `protocol` (`auto`, `graphql-transport-ws`, or `graphql-ws`, the legacy one),
  `connectionParams` (JSON text), `ackTimeoutMs`, `schema`.
- **Delete**: `delete_items` takes many ids, each with its hash; one stale hash and nothing is
  deleted. `delete_folder` takes a folder or collection already empty.
- **Example** of a request: a new request takes all of them in `examples`; `save_example` adds or
  changes one by name; `delete_example` takes it out.
- **Collection or folder**: `get_folder` reads its description, variables, auth, headers and
  scripts; `update_folder` writes them.
- **Workspace**: `create_workspace` in an origin of one app, `update_workspace` for its name,
  auth and default environment, `delete_workspace` to take it away.
- **Environment**: `create_environment`, `update_environment` (some variables by name),
  `delete_environment`. A secret goes with `secret: true` and no value.
- **Doc**: `create_doc`, `update_doc`, `delete_doc`: markdown pages of a workspace, such as a
  getting started.
- **Globals**: `get_globals` and `update_globals`, the variables every workspace of an origin
  shares.
- **GraphQL schema**: `list_graphql_schemas`, `save_graphql_schema`, `delete_graphql_schema`. A
  saved one goes by its id in `schema` of a GraphQL request or connection.
- **Move or reorder**: `move_node` takes a collection, folder or item to another place.

## No tool for these

The person does them in the app: say where and what, with exact names. For a new workspace, a
[workspace file](references/workspace-file.md) never carries the value of a secret.

- Type the value of a secret.
- Stay connected to a connection of Realtime; `test_connection` opens it, sends and closes.
- Approve a script.

## Import

API document exists: import it. Never retype it request by request.

- MCP `import_document`; CLI `mandor import openapi.yaml --workspace Payments --json`.
- Into Request: OpenAPI, Postman, Insomnia, Bruno, HAR. Into Realtime: AsyncAPI. `.mandor.yaml`:
  refused, the person imports it in the app.

1. Dry run: `dryRun: true`, `--dry-run`. Writes nothing.
2. Read `outcome` of each entry. `unchanged` is an update that would write what the workspace
   already holds: nothing is written for it. `kept-out` says why in `keptOut`: `edited` (the person
   changed it, theirs stays), `conflict` (its place is taken), `not-pruned`, or what the app has no
   place for.
3. Import. Same document again updates only what changed; the rest comes back `unchanged`.
4. Report entries written, `unchanged`, kept out and `failed`; `degradations`; and
   `secretsWithoutValue`, for the person to fill in.

`prune` deletes what the document no longer has: only when the person asks. What a person edited since is never pruned; it comes back `kept-out` as `edited`.

## Export

Contract out of Mandor: export it. Never write the document by hand.

- MCP `export_document`; CLI `mandor export "Payments" --format openapi --out openapi.json`.
- `path` absolute. A file there stays unless `overwrite: true`. `.json` writes JSON, else YAML.
- OpenAPI from Request, AsyncAPI from Realtime.
- `variables: "keep"` (default) leaves `{{name}}`; `"resolve"` writes the values of the
  environment. A secret is never written.
- Report `operations`, and name what is in `notWritten`, `partly` and `leftAsVariables`.

## Run

- MCP `send_request`: one request, with `response`, its body cut at 32 KB (`truncated`).
  `saveExample: {name}` keeps that answer, whole and with secrets hidden, as an example.
  `run_collection`: a collection or folder, in the order of the app, no bodies.
- MCP `test_connection`: a Realtime connection, the messages in `send`, every frame back, and the
  [verdict](#verdict) of the tests of its scripts.
- CLI `mandor run "Payments/Orders" --env Staging --json`. Also `--tags`, `--bail`, `--strict`,
  `--no-scripts`, `--var name=value`. Exit 0: nothing failed. 1: something failed. 2: wrong command or
  address. 130: cut.
- Each call starts clean: variables a script set and cookies end with it. Login, then a request with
  its token: one `run_collection` over the folder of both.
- `variables` (CLI `--var`) wins over the environment, for that call only. In MCP, if one changes the
  host, that request goes without secrets and without token.

### Verdict

Each request answers `status`, `passed`, `verified`, `failure`, `tests`, `error`, `logs`.

| Answer                      | Means                                                                  | Do                                             |
| --------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- |
| `passed`, `verified`        | Tests ran, all passed                                                  | Say checked                                    |
| `passed`, not `verified`    | Sent. No test looked, even at a 500                                    | Read `status`, `graphqlErrors`; add a test     |
| `failure: "tests"`          | A test failed                                                          | Read `tests`; fix the request, or tell the bug |
| `failure: "error"`          | No answer, or a script broke                                           | Read `error.code`, `error.message`, `logs`     |
| `failure: "status"`         | Strict, no test, answered 400 or more                                  | Read the answer; fix, add a test               |
| `failure: "graphql-errors"` | Strict, no test, GraphQL errors inside a 200                           | Read the answer; fix, add a test               |
| `failure: "graphql-unread"` | Strict, no test, GraphQL over 16 MiB: not read (`graphqlUninspected`)  | Read the answer yourself; add a test           |
| `skippedScripts` not empty  | MCP without `--allow-scripts`: those scripts and their tests never ran | Say so; name the flag                          |
| `unreadable` not empty      | A file did not load; never sent                                        | Say which                                      |

`test_connection` answers `passed`, `verified`, `failure` and `tests` the same way, and three
`failure` of its own: `send` (a message did not leave), `ack` (none came), `wait` (`waitFor` never
met). Not `verified`: judge the frames yourself.

- `totals.unverified` counts requests no test looked at. To fail the bad ones: `strict: true` in
  `run_collection`, `--strict` in the CLI. A request with tests is judged by its tests alone.
- `error.code` `auth-interactive`: that OAuth flow needs a browser; only the app sends it. Elsewhere:
  client credentials, or leave it out by tag.
- The server is wrong: report the bug with its answer. The test stays as the contract says.

Loop: register, send, read verdict, fix, send again. Done when every request asked for is `passed` and
`verified`, or you named each one that is not, and why.

## Permissions

The person sets them after `mcp` when adding the server. To change them: remove the server, add it
again. Without any, tools read and write, and nothing is sent.

| Flag                  | Opens                                                           | Without it                                  |
| --------------------- | --------------------------------------------------------------- | ------------------------------------------- |
| `--allow-execute`     | `send_request`, `run_collection`, `test_connection`             | Those tools do not exist                    |
| `--allow-secrets-env` | Values from `MANDOR_VAR_<NAME>` of the server, secrets included | A secret goes out as the literal `{{name}}` |
| `--allow-scripts`     | Scripts and tests of what is sent                               | No test runs: everything is unverified      |

The last two need the first. A secret typed in the app stays in the app: MCP reads it only from
`MANDOR_VAR_<NAME>`, the CLI from there or `--var`.

Scripts run: in the app, once the person approves each one there, yours included; in MCP, with
`--allow-scripts`; in the CLI, always, unless `--no-scripts`.
