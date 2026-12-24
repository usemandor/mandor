# 1.2.0 — A message of Socket.IO is a kind of item.

The same file as 1.1.1, version 1. A minor: it adds a kind of item and takes nothing a file said.

- `socketio` is an item of Realtime: a message sent over Socket.IO. Its `event` is the event it is
  emitted as, written only when it is not the name of the item, and never blank. Its `expectAck`
  says whether to wait for the server to acknowledge it. The rest it says as a `message` does.
- A `message` is a message of WebSocket, and `expectAck` is no longer described in it. A file that
  writes it there stays valid, and the key is not used.
- A reader of 1.1.x refuses a file that holds a `socketio`: it does not know the kind.
- Two files in `conformance/` cover it: `valid/socketio-message` and `invalid/socketio-event-blank`.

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
