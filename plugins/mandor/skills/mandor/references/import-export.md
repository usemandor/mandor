# Import and export

## Import

API document exists: import it. Never retype it request by request.

- `import_document`; CLI `mandor import openapi.yaml --workspace Payments --json`.
- Into Request: OpenAPI, Postman, Insomnia, Bruno, HAR. Into Realtime: AsyncAPI. `.mandor.yaml`:
  refused, the person imports it in the app.

1. Dry run. Writes nothing.

```json import_document
{ "workspace": "Shop", "paths": ["/path/to/openapi.yaml"], "dryRun": true }
```

2. Read `outcome` of each entry. `unchanged` is an update that would write what the workspace already
   holds. `kept-out` says why in `keptOut`: `edited` (the person changed it, theirs stays),
   `conflict` (its place is taken), `not-pruned`, or what the app has no place for.
3. Import. Same document again changes only what changed.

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

### Variables: keep or resolve

| `variables`      | Document holds                                            | Use when                                    |
| ---------------- | --------------------------------------------------------- | ------------------------------------------- |
| `keep` (default) | names: servers as `{baseUrl}` variables, the rest `{{…}}` | publishing, sharing, committing             |
| `resolve`        | values of `environment` (or the default one)              | a reader or tool that cannot fill the names |

Person says nothing: `keep`. A secret is never written, either way.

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
{ "workspace": "Shop live", "format": "asyncapi", "path": "/path/to/shop/asyncapi.yaml" }
```

Other options: `without` (parts to leave out).

Read the answer and report: `operations`, `notWritten` and `partly` (did not fit the format, with
why), `leftAsVariables`, `asText` (a `{{name}}` outside quotes in JSON left as text). Then open the
file and check it says what you expect.
