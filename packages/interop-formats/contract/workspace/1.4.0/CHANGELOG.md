# 1.4.0 — A workspace carries its models and its shared responses.

The same file as 1.3.0, version 1. A minor: it adds optional keys and takes nothing a file said.

- A field of a `form` body may carry `contentType`: the type its part is sent as, on a text or on
  a file, `{{var}}` included. Without it, or empty, a text goes with no type and a file goes by
  its extension.
- A line of `query` or of the `params` of a connection may carry `bare`: the name is sent with no
  `=`.
- A file field and a `binary` body may carry `local`, `{id}`: the id under which each person chooses
  the file in their app. A workspace names no file: the `value` of a file field is written empty,
  and a binary body has no `file`.
- A binary message may carry `binaryEncoding`, `base64` or `hex`: how its `payload` is written.
- A doc may carry `folder`: the titles of the folders it is filed in, the outermost first. Without
  it the doc is at the top. The order of `docs` is the order they are read in.
- A workspace may carry `models`: its named JSON Schemas, each with `name`, `schema` as the text
  its person wrote, and optionally `description` and `folder`, as a doc has. A schema calls a model
  with `{"$ref": "Name"}`. The order of `models` is the order they are read in.
- A workspace may carry `responses`: the answers its requests share, each with `name`, what an
  example says (`status`, `contentType`, `body`, `headers`, `cookies`, `schema`) and optionally
  `folder`. An example that is only `{"$ref": "Name"}` is the shared response of that name.
- In `models` and in `responses` the `name` is unique, without telling upper from lower case.
- A header of a response of an example is written `{name, value}`, and may carry `description`
  and `schema`, the JSON Schema of its value. The pair `[name, value]` of earlier revisions is
  still read.
- A reader of 1.3.0 pays no attention to the optional keys. It refuses three of these shapes: a
  header of a response written `{name, value}`, an example that is only `$ref`, and a `binary`
  body that names no `file`.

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
