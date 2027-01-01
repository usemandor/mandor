---
name: mandor
description: Build, test and document an API in Mandor, over its MCP server (`mandor mcp`) or its CLI (`mandor`). Use whenever the person wants to design or build an API and keep its docs in Mandor; add, fix or delete requests, gRPC calls, GraphQL operations, messages or connections; write getting started and guides; set environments and secrets; write request tests or run a collection; add a local or remote origin; see or restore its changes; export OpenAPI or AsyncAPI; import OpenAPI, Postman, Insomnia, Bruno, HAR or AsyncAPI; write a `.mandor.yaml` workspace file; or run Mandor in CI.
---

# Mandor

API collections, kept as files on the person's machine. Two apps show them live: what you write
appears on screen while you work. One workspace belongs to one app.

| App      | `app`      | Holds                                                                          |
| -------- | ---------- | ------------------------------------------------------------------------------ |
| Request  | `request`  | HTTP, GraphQL and gRPC requests                                                |
| Realtime | `realtime` | WebSocket, Socket.IO, GraphQL, SSE, MQTT, STOMP and gRPC connections, messages |

Tree: origin → workspace → collection → folder → item. A workspace also holds environments, docs,
which are read in order, models, JSON Schemas with a name, and, in Request, shared responses,
answers with a name. Docs, and models with shared responses, may sit in folders.

## Way in

1. `mandor` MCP tools present: use them.
2. No tools, shell present: everything works from the CLI, same input, same answers. Read
   [references/cli.md](references/cli.md) first. Every tool runs as `mandor tool <name>`; plain
   commands: `mandor ls`, `mandor run`, `mandor send`, `mandor curl`, `mandor import`,
   `mandor export`, `mandor validate`, `mandor schema`. Work of many writes is one batch, `mandor tool --batch`, not one call each.
3. Both: write with the tools; `mandor run` and `mandor export --check` for scripts and CI.
4. Person wants the MCP server and has none: they run one of these, with the
   [permission](#permissions) the job needs.

    ```sh
    claude plugin install mandor --marketplace usemandor/mandor --config permission=test
    claude mcp add mandor -- npx -y @usemandor/cli mcp --permission test
    ```

## Read before the job

| Job                                                                 | Read                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------ |
| Build an API and its documentation, from nothing or from code       | [references/design-api.md](references/design-api.md)         |
| Requests: url, params, headers, auth, body, settings, moves         | [references/requests.md](references/requests.md)             |
| Examples and schemas: the contract of each status                   | [references/examples.md](references/examples.md)             |
| Models: types with a name that any schema calls                     | [references/models.md](references/models.md)                 |
| Scripts, tests, chaining requests                                   | [references/scripts.md](references/scripts.md)               |
| Environments, variables, secrets, globals                           | [references/environments.md](references/environments.md)     |
| Docs and descriptions: getting started, guides                      | [references/docs.md](references/docs.md)                     |
| Realtime: connections, messages, operations, test them              | [references/realtime.md](references/realtime.md)             |
| Origins: add a local or remote one, create a workspace              | [references/origins.md](references/origins.md)               |
| Import a document; export OpenAPI or AsyncAPI                       | [references/import-export.md](references/import-export.md)   |
| Write or fix a `.mandor.yaml` file                                  | [references/workspace-file.md](references/workspace-file.md) |
| Any work from a shell or a script: `mandor` commands, `mandor tool` | [references/cli.md](references/cli.md)                       |
| Run in CI, parse a saved report                                     | [references/ci.md](references/ci.md)                         |

## Rules

Strict. Every job.

1. **Change through tools.** They check each change and save it in the history the app syncs.
   Hands off the files of workspaces; no git on them. Exception: a `.mandor.yaml` the person handed
   you or asked for.
2. **Read, then write.** Reads and writes answer a `hash`. Update and delete take it as
   `expectedHash`. Refused: the person edited. Read again, redo on what is there now. Same field
   changed by both: ask.
3. **A field you send replaces the whole field.** Lists (`headers`, `query`, `pathParams`, `tags`)
   and groups (`body`, `auth`, `scripts`, `graphql`, `settings`). One header more: send every header
   you read, plus the new one. A field you leave out stays.
4. **Copy ids** exactly as a tool gave them.
5. **Secrets by name.** Create `secret: true` with no value. The person types it in the app. Never
   ask for it; never write it in an item, variable, script, doc, file or answer. Pasted in chat: do
   not repeat or store it. Answers show `[redacted]`. A login the assignment gives you, a test user's
   too, is a secret: save its name, hand the value in `variables` of each send or run. That saves
   nothing. A doc names the variables and who to ask, not the values: docs travel in the export.
6. **No host in a url.** `{{baseUrl}}/orders`, with `baseUrl` in each environment. Choose
   `environment` in every send and run. Another address is another environment, never `variables`.
7. **Send only where asked.** A send goes to the url written. A host the person did not name: ask.
8. **Missing permission: say which.** The person decides. No detour through `mandor run` in a shell
   unless they ask. Never edit your own MCP configuration.
9. **Say "checked" or "sent".** `passed` only means nothing failed.
10. **Server wrong: fix the server.** The test and the schema say the contract. Never bend them to
    make a bug pass.
11. **Delete only on request,** or your own probes.
12. **A real answer becomes an example only after its test is green.** Before, you document a
    failure. `saveExample` hides only what a variable marks as secret: an answer with a token the
    server made (login, OAuth) gets `save_example` with an invented value instead.
13. **A response many requests share is written once,** as a shared response: `save_response`
    with `addTo`.

## The cycle

Say first which workspace you write in, so the person opens it in the app. Small steps, so they
watch the work grow and can stop you early. Write one
request, check it, then the next. Not twenty writes and one run at the end.

1. **Register** the request with its description, its examples with schema, and its test.
2. **Send** it: `send_request`, or `test_connection`.
3. **Check**: read `passed`, `verified`, `failure`, `contract` ([Verdict](#verdict)).
4. **Fix** what is wrong: the request if you wrote it wrong, the server if it breaks the contract.
   Send again.

Done: every request is `passed` and `verified`, `contract` `matches` (`no-schema` only where no
body comes back), and every doc and description is written. Anything else: name it and why.

No permission to send: register all, read back with `get_item`, say **nothing was sent**.

## Tools

| Job                 | Tools                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------- |
| Origins             | `list_origins`, `add_origin`, `empty_origin`, `remove_origin`                            |
| History             | `list_changes`, `get_change`, `restore_change`                                           |
| Workspaces          | `list_workspaces`, `create_workspace`, `update_workspace`, `delete_workspace`            |
| Tree                | `list_items`, `get_item`, `move_node`, `delete_items`                                    |
| Collections/folders | `create_collection`, `create_folder`, `get_folder`, `update_folder`, `delete_folder`     |
| HTTP                | `create_request`, `update_request`                                                       |
| GraphQL over HTTP   | `create_graphql_request`, `update_graphql_request`                                       |
| GraphQL schemas     | `list_graphql_schemas`, `save_graphql_schema`, `delete_graphql_schema`                   |
| gRPC                | `create_grpc_request`, `update_grpc_request`                                             |
| gRPC definitions    | `list_grpc_definitions`, `save_grpc_definition`, `delete_grpc_definition`                |
| Examples            | `save_example`, `delete_example`                                                         |
| Environments        | `list_environments`, `create_environment`, `update_environment`, `delete_environment`    |
| Globals             | `get_globals`, `update_globals`                                                          |
| Docs                | `list_docs`, `get_doc`, `create_doc`, `update_doc`, `delete_doc`                         |
| Models              | `list_models`, `get_model`, `create_models`, `update_model`, `delete_model`              |
| Shared responses    | `get_response`, `save_response`, `delete_response`                                       |
| Connections         | `list_connections`, `create_connection`, `update_connection`                             |
| Realtime messages   | `create_message`, `update_message`, `create_socketio_message`, `update_socketio_message` |
| Realtime MQTT       | `create_mqtt_message`, `update_mqtt_message`                                             |
| Realtime STOMP      | `create_stomp_message`, `update_stomp_message`                                           |
| Realtime gRPC       | `create_grpc_message`, `update_grpc_message`                                             |
| Realtime GraphQL    | `create_graphql_operation`, `update_graphql_operation`                                   |
| Documents           | `import_document`, `export_document`                                                     |
| Send                | `send_request`, `run_collection`, `test_connection`                                      |

Try an address before registering it: `send_request` with `curl` (a url or a curl command, with an
optional `workspace`) sends and saves nothing. A saved request as curl: `get_item` with
`"as": "curl"`.

Missing from your list: the send tools, when permission is `write`. Input of each tool: its schema.
`auth`, `body`, lines and scripts: the schema says them in one line; the references show each.

Only the person can: type a secret value; approve a script in the app; stay connected in Realtime.

## Read the answer

### Verdict

`send_request` and each request of `run_collection` answer `status`, `passed`, `verified`,
`failure`, `tests`, `error`, `logs`, `contract`. When a send fails after the status arrived (cut,
timed out, cancelled, too large), `send_request` still answers `response` with what came and
`incomplete: true`: read it, but nothing checked it.

| Answer                             | Means                                        | Do                                             |
| ---------------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `passed`, `verified`               | Tests ran, all passed                        | Say checked                                    |
| `passed`, not `verified`           | Sent. No test looked, even at a 500          | Read `status`, `graphqlErrors`; add a test     |
| `failure: "tests"`                 | A test failed                                | Read `tests`; fix request or server            |
| `failure: "error"`                 | No answer, or a script broke                 | Read `error.code`, `error.message`, `logs`     |
| `failure: "status"`                | Strict, no test, 400 or more, gRPC not `0`   | Read the answer; fix, add a test               |
| `failure: "graphql-errors"`        | Strict, no test, GraphQL errors inside a 200 | Read the answer; fix, add a test               |
| `failure: "graphql-unread"`        | Strict, no test, GraphQL too large to read   | Read it yourself; add a test                   |
| `failure: "contract"`              | Strict, the answer differs from its example  | Read `contract.differences`                    |
| `failure: "contract-unchecked"`    | Strict, a schema was there, nothing judged   | Read `contract.note`; not a pass               |
| `failure: "contract-undocumented"` | Strict, no example of status, own ones exist | Add the example of that status                 |
| `failure: "contract-sent-body"`    | Strict, 2xx to a body `bodySchema` refuses   | Fix the server, or the schema                  |
| `contract.result` `matches`        | Body meets a schema among its status ones    | Good                                           |
| `contract.result` `differs`        | Field, expected, got: in `differences`       | Fix the server, or the example if it was wrong |
| `contract.result` `undocumented`   | No example of that status                    | Add one                                        |
| `contract.result` `no-schema`      | Example of that status has no schema         | Add the schema                                 |
| `contract.note` on non-JSON        | XML or text under an object schema: unread   | Say not checked; write a test                  |
| `contract.undocumentedFields`      | Came, the schema does not name it            | Add it to the schema, or fix the server        |
| `contract.uncheckedPatterns`       | A `pattern` too costly to run was skipped    | Drop its nested repeats; test that field       |
| `contract.sentBody`                | The body you sent breaks `bodySchema`        | Fix it, unless wrong on purpose                |
| `contract.sentBody.note`           | The body you sent could not be checked       | Not a pass: say it was not checked             |
| `schemaErrors`                     | A write saved a schema that is none          | Fix it now                                     |
| `exampleMismatches`                | A write saved an example its schema refuses  | Fix it now                                     |
| `missingModels`                    | A schema calls a model nobody has            | Take `similar`, or make the model              |
| `missingResponses`                 | A request calls a shared response nobody has | Take `similar`, or make the response           |
| `undefinedVariables`               | Nothing defines it: saved or sent as written | Define it, or a script sets it; send again     |
| `brokenExamples`                   | A new schema of a model breaks these         | Fix each, or the schema                        |
| `queryErrors`                      | The saved GraphQL schema refuses the query   | Fix it now                                     |
| `logsOmitted`, `requestsOmitted`   | The run was cut to fit                       | `send_request` the one you need                |
| `itemsOmitted` of `list_items`     | The listing was cut to fit                   | `list_items` with `under`                      |
| `redirects`, `serverMs`            | Where it went before answering; server time  | Check the method after a 301, 302, 303         |
| `commitError`                      | On disk, not in the history                  | Stop, tell the person; never create it again   |
| `committed: false` alone           | A `--repo` folder, or nothing new to save    | Normal: go on                                  |
| `commitPending`                    | The batch is still open: saved when it ends  | Go on                                          |
| `sameNameAs`                       | Another there had the name (and method)      | Sent twice? Delete one, if the person says so  |
| `skippedScripts` not empty         | Permission below `test`: tests never ran     | Say so                                         |
| `unreadable` not empty             | A file did not load; never sent              | Say which                                      |
| `secretsWithheld`                  | These secrets went as `{{name}}`, on purpose | Do what `secretsHint` says; not a server fault |
| `redirectNotFollowed`              | A 3xx led to a non-HTTP address, like an app | Good if expected: the 3xx is the answer        |

- `request` of `send_request`: what really left, secrets hidden. A 401 or 400 you do not understand: read
  it before touching the request.
- `test_connection` gives the same verdict: `passed`, `verified`, `failure`, `tests`. Its `failure`:
  `error`, `send`, `subscribe`, `publish`, `ack`, `tests`, `graphql-errors`, `contract`,
  `contract-unchecked`, `wait` or `closed`.
  `ended` is no verdict.
  [references/realtime.md](references/realtime.md).
- `totals.unverified` counts requests no test looked at; `totals.differs`, contracts that differ.
  `strict: true` in `run_collection` (`--strict` in the CLI) fails bad ones.
- `error.code` `auth-interactive`: that OAuth flow needs a browser; only the app sends it.

## Permissions

One value, set by the person: `--permission` of `mandor mcp`, or `permission` of the plugin
(`/plugin configure mandor@usemandor`).

| `permission`      | Opens                                               | Without it                              |
| ----------------- | --------------------------------------------------- | --------------------------------------- |
| `write` (default) | Read and write everything; nothing is sent          |                                         |
| `send`            | `send_request`, `run_collection`, `test_connection` | Those tools do not exist                |
| `test`            | Also run scripts, so tests check answers            | Everything is unverified                |
| `test-secrets`    | Also values from `MANDOR_VAR_<NAME>`                | A secret goes out as literal `{{name}}` |

Same, one flag each: `--allow-execute`, `--allow-scripts`, `--allow-secrets-env`. Not mixed with
`--permission`.

Only one app in play: `--app request` or `--app realtime` offers its tools and the shared ones.

Permission too low: finish what you can, then tell the person the value the rest needs and why. For
example: "Registered 6 requests, sent none. To test them, set permission to `test`
(`/plugin configure mandor@usemandor`, or add the server with `--permission test`)."

Scripts run: in the app once the person approves each one there, yours too; in MCP with
`test` or more; in the CLI always, unless `--no-scripts`.
