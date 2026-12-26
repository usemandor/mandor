<div align="center">

<img src="apps/sync/resources/icon.png" width="88" alt="Mandor Request" />&nbsp;&nbsp;&nbsp;<img src="apps/async/resources/icon.png" width="88" alt="Mandor Realtime" />

# Mandor

**The API client that lives on your disk.**

Send HTTP, GraphQL, WebSocket and Socket.IO from two fast desktop apps.<br />
No account. No cloud of ours. No telemetry. Free and open source.

[**Download**](https://usemandor.com/#download) · [Website](https://usemandor.com/) · [Español](README.es.md) · [Sponsor](#sponsor-mandor)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/request-dark-2560.webp" />
  <img src="site/shots/request-light-2560.webp" width="100%" alt="Mandor Request after sending POST {{baseUrl}}/v1/orders: the JSON body of the order on the left, the 201 Created response in 16 ms on the right." />
</picture>

## Open it and send

Most API clients started as tools and turned into platforms: a sign-in before your first request,
your collections in someone else's cloud, a paid plan for the feature you used yesterday.

Mandor goes the other way. You open it, type a URL and send. Everything you build is a plain file
in a folder you own, and all of it works offline, today and in ten years.

|                       | **Mandor**                              | **A typical cloud API client**   |
| --------------------- | --------------------------------------- | -------------------------------- |
| Before the first send | nothing                                 | an account and a sign-in         |
| Where your work lives | YAML and Markdown files on your disk    | the vendor's servers             |
| Team sync             | a repository you already have, no seats | a plan per seat                  |
| Secrets               | your operating system's secure storage  | the vendor's cloud               |
| Telemetry             | none                                    | usually                          |
| Price                 | free and open source                    | a free tier, then a subscription |

## Two apps, each built for its job

A request that answers once and a socket that keeps talking are different jobs, so each gets its
own workbench instead of one crowded window. Install one or both: they share collections,
environments, docs and sync.

### Mandor Request: for everything that answers once

- **HTTP with every method**, the new `QUERY` included, and the URL sent exactly as you wrote it,
  encoded once.
- **GraphQL** completed from the server's schema, with the docs of every type beside the editor.
- **Environments and variables.** `{{baseUrl}}` goes from Local to Staging in one click. A
  variable you have not defined stays as text and never blocks a send.
- **OAuth 2.0** with PKCE or client credentials, set once on a collection or a folder and
  inherited by everything below.
- **Cookies** kept and sent back the way a browser would, and a **history** of every send with its
  response, kept private and never synced.
- **JSON Schema validation** of bodies, marked while you type; generate a schema from a response
  in one click.
- **Code snippets** in curl, PowerShell, fetch, axios, PHP, Python, Go, Java and C#.
- **Bring your collections.** Imports OpenAPI (3.2 included), Postman, Insomnia, Bruno, HAR and
  curl. Import the same document again later and only what changed is updated.

### Mandor Realtime: for everything that keeps talking

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/realtime-dark-2560.webp" />
  <img src="site/shots/realtime-light-2560.webp" width="100%" alt="Mandor Realtime connected to a Socket.IO server: the order:update message in the composer, and the Activity log with each event sent and its acknowledgement." />
</picture>

- **WebSocket, Socket.IO (v2 to v4) and GraphQL over WebSocket**, each connection saved with its
  URL, headers and environment.
- **A live activity log** of every frame in and out, with its timing and the full detail of each
  message.
- **Socket.IO done right.** JSON goes out as a value, events arrive whole, and each
  acknowledgement is linked to the message it answers, even when it arrives late.
- **Reconnection that tells you why** a connection dropped, and session recording.
- **Per-message schemas** that check what you send.
- **AsyncAPI in and out.** Import a document as ready-to-use connections and messages, or export
  your workspace as one.

## Docs and requests, side by side

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/docs-dark-2560.webp" />
  <img src="site/shots/docs-light-2560.webp" width="100%" alt="Mandor Request split in two: the Orders API doc on the left, with its table of states and a sequence diagram, and the Create order request with its 201 response on the right." />
</picture>

**Your team's knowledge lives with the calls.** Getting started, authentication, error codes,
webhooks, a changelog: write them as Markdown pages in the workspace, with tables, code and Mermaid
diagrams drawn in place. They sync with everything else, so the next person who opens the
workspace finds the guide next to the request it explains, not in a wiki nobody updates.

**As many tabs as you need, in one window.** Open requests, docs and connections side by side:
split the view, drag a tab from one group to another, and read the doc while you send the request
it describes.

## What both apps share

**Collections that carry their context.** Folders hold their own variables, auth, headers and
docs, and everything below inherits them.

**Secrets that stay put.** Mark a value as secret and it goes to your system's secure storage. It
is never written to your files and never synced.

**Sync without a vendor.** Point your work at a repository you already have. Mandor keeps it in
sync in the background with your own credentials, with no commands and no jargon. When two people
edit the same field, you see both versions side by side and choose. It never rewrites history on
the other end.

**Scripts, sandboxed.** JavaScript before and after a request, to sign, chain or test. Scripts run
in an isolated sandbox with no file system, no modules and no access to the app, and a script that
came from someone else waits for your approval. [SCRIPTS.md](SCRIPTS.md) has the details.

**Move in, move out.** Export a workspace, a collection or a folder as OpenAPI, AsyncAPI, Postman,
Insomnia, Bruno or a Mandor file. Nothing keeps you here but the app itself.

**Docs that go with the API.** Exporting a collection to OpenAPI or AsyncAPI, you pick the requests,
the servers and the docs of your workspace that go in it. Your getting started and your error guide
open the document as sections of its description, so any viewer shows them above the endpoints.

**A real desktop tool.** A command palette, keyboard-first navigation, light and dark themes,
English and Spanish.

## Your data, in the open

```text
mandor.yaml
workspaces/
  q7m2x9c4k1ta/                 # Payments
    workspace.yaml
    environments/
      h3v8n0r5w2pe.yaml         # Staging: its variables, secrets excluded
    collections/
      b6d1s7y3f9qz/             # Orders
        collection.yaml         # its variables, auth, headers and scripts
        u4k8e2m6t0jc.yaml       # Create order: one file per request
    connections/                # sockets of Mandor Realtime
    docs/
      r1g5p9a3x7lw.md           # a Markdown page
.mandor/                        # private to this machine: history, never synced
```

No database, no binary blobs, no lock-in. If Mandor disappeared tomorrow, your work would still
open in any text editor.

A whole workspace also fits in one file of the [open format](https://usemandor.com/open-format.html),
whose JSON Schema is published, so your editor completes and checks it:

```yaml
# yaml-language-server: $schema=https://usemandor.com/schemas/workspace/1.1.1/workspace.schema.json
```

## The same work, in your terminal and CI

`mandor`, the command line, runs your collections with their scripts and tests and exits with a
code your pipeline understands. It needs Node 22.19 or later.

```sh
npm install -g @usemandor/cli
mandor ls                                          # every workspace on this machine
mandor run "Payments/Orders" --env Staging         # a collection, a folder or one request
mandor import openapi.yaml --workspace Payments    # OpenAPI, Postman, Insomnia, Bruno, HAR, AsyncAPI
mandor export Payments --format openapi --out openapi.yaml
mandor validate payments.mandor.yaml               # check a file against the open format
```

In a terminal the report is drawn live and in color; `--json` prints one JSON document for a
program instead. Secrets come only from `--var` or from variables named `MANDOR_VAR_<NAME>`, and no
report prints them. In GitHub Actions:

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

Keep your published OpenAPI honest: `mandor export --check` writes nothing and fails when the file
in your repository no longer matches the collection it comes from.

Give a client one page with what they need: the requests, the server and the docs you choose, drawn
by any OpenAPI viewer. With Redocly it is one HTML file you can send or host anywhere, and
`--inlineBundle` keeps its scripts inside it:

```sh
mandor export "Payments/Public" --format openapi --env Production \
  --doc "Getting started" --doc Errors --out payments.yaml
npx @redocly/cli build-docs payments.yaml --inlineBundle --output payments.html
```

## Let your AI agent use it

`mandor mcp` serves your workspaces to an AI agent over MCP. The agent reads them, creates and
updates collections, requests, messages and connections, and imports API documents. Every edit
checks that nothing changed since the agent read it, and lands in the history Mandor syncs.

```sh
claude mcp add mandor -- npx -y @usemandor/cli mcp
```

Nothing reaches the network unless you allow it:

| Flag                  | Lets the agent                                                    |
| --------------------- | ----------------------------------------------------------------- |
| `--allow-execute`     | send requests and run collections, to the URL written in each one |
| `--allow-secrets-env` | send secrets, read from `MANDOR_VAR_<NAME>` of the server         |
| `--allow-scripts`     | run the scripts and tests of what it sends                        |

Or say it all in one value: `--permission write`, `send`, `test` or `test-secrets`. The value of
a secret never reaches the agent.

In Claude Code, the `mandor` plugin installs the server and the skill that teaches the agent to
work with Mandor, and asks what the agent may do:

```
/plugin install mandor --marketplace usemandor/mandor
```

Any other agent: install the skill from [skills.sh](https://skills.sh), with `-g` for every project:

```sh
npx skills add usemandor/mandor
```

## Principles

- **Local first.** Everything works offline, forever. Nothing that works locally today will ever
  require a server.
- **No account.** Not now, and not as an upsell later.
- **No telemetry.** The apps send nothing about you or your work. Besides the traffic you send,
  they only ask GitHub whether a newer version exists, and in **Manual** mode not even that.
- **Your secrets stay yours.** A value you mark as secret never leaves your machine.
- **Nothing runs behind your back.** Code you did not write does not run until you say so.

## Install

Windows (installer), macOS (dmg) and Linux (AppImage, deb). Mandor is in **beta**: get the latest
of each app from the [website](https://usemandor.com/#download) or from
[Releases](https://github.com/usemandor/mandor/releases). On Windows and from the AppImage the app
updates itself; on macOS and from the deb it tells you when a new version is out.

> [!NOTE]
> **Unsigned installers.** The installers carry no code-signing certificate yet, so the system
> asks once before the first launch:
>
> - **Windows.** SmartScreen says it protected your PC: choose **More info → Run anyway**. With
>   Smart App Control on, Windows does not run an unsigned app at all.
> - **macOS.** The first launch is refused. Open **System Settings → Privacy & Security** and
>   choose **Open Anyway** next to the name of the app.
> - **Linux.** Make the AppImage executable and run it, or install the deb with
>   `sudo apt install ./<file>.deb`.

Every release carries `SHA256SUMS` and a provenance attestation: GitHub signs that each file came
out of this repository's release workflow, at that tag. With the
[GitHub CLI](https://cli.github.com):

```sh
gh attestation verify <file> --repo usemandor/mandor
```

To hear of each release: **Watch → Custom → Releases**.

## Sponsor Mandor

Mandor is free and stays free. One developer builds and maintains it. If it saves you or your team
time, [sponsoring it on GitHub](https://github.com/sponsors/joalvm) keeps it moving. Sponsorship
pays for:

- **Signed installers**: an Apple Developer account and a Windows code-signing certificate, so the
  system stops warning you before the first launch.
- **Time** to maintain two apps and a command line on Windows, macOS and Linux.

A one-time sponsorship helps as much as a monthly one, and a company can sponsor from its GitHub
organization, with its logo in this README. Can't sponsor? A star, a bug report or a word to a
colleague helps too.

## Contributing

Pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the code is laid out
and which gates a change has to pass; your first pull request asks you to sign the [CLA](CLA.md).
Vulnerabilities are reported privately, as [SECURITY.md](SECURITY.md) describes. Issues are open:
tell us what your current client gets wrong.

## License

Mandor is free software under the [GNU Affero General Public License v3.0 only](LICENSE).
Copyright (C) 2026 Alejandro Vilchez. The names and logos are trademarks and are not covered by
the license: see [TRADEMARKS.md](TRADEMARKS.md).
