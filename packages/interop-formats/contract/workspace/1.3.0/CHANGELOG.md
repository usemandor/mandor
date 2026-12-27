# 1.3.0 — A saved answer says what it is, and a request says more of its contract.

The same file as 1.2.0, version 1. A minor: it adds optional keys and takes nothing a file said.

- An example of a request may carry `description`, what this answer is, and
  `responseDescription`, what the response of its status says in an OpenAPI document. Among the
  examples of one status, the first that writes `responseDescription` says it.
- A request of HTTP may carry `bodyRequired: false`: its body may be left out. Without the key, a
  body the request sends is required.
- A row of query, headers, path params or fields may carry `explode`: it is one item of a list
  sent by repeating its name, even when it is the only one.
- A request of HTTP or GraphQL may carry `summary` and `operationId`, what an API document says
  of the operation it is. A file could already hold them: now they are declared, and are text.
- A reader of 1.2.0 accepts a file that holds any of these keys and pays it no attention.

## What it covers

- `workspace.schema.json`: the JSON Schema (Draft 7) of the file, one branch for each app. It is
  what `mandor schema` writes.
- `examples/`: the complete file each app writes, ready to copy.
- `conformance/`: files a reader must accept and files it must refuse, and `cases.json`, which says
  of each one whether it is valid and where its first problem is. A refusal marked
  `schemaCannotSay` breaks a rule about a value that a JSON Schema cannot say: a validator of the
  schema accepts that file, and a reader of the format refuses it.
- `SHA256SUMS`: the sum of every other file of the revision, as `sha256sum` writes it.
- `LICENSE`: Apache-2.0, the license of everything in this folder.

## What does not change

A published revision never changes. A correction, a new optional key or a new format is another
revision, published at its own address.
