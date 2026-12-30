/** What `mandor export --help` prints. */
export const EXPORT_USAGE = `Usage: mandor export <address> --format <format> [options]
       mandor export --id <id> --format <format> [options]

Writes what the app exports, taken out of a workspace of Mandor Request or Mandor Realtime on
this machine: the document of a format, as the window writes it. An address that names a
workspace exports all of it, with its connections, environments and docs; one that names a
collection, a folder or a request exports that, and an openapi lists its environments as servers.
An asyncapi of those takes only the connections --connection names, as the app marks none, and
the ones left out are told.
The document goes to stdout and what is told goes to stderr, so it can be piped; --out writes it
to a file instead. What does not fit in the format is named there, with why.

The address names things as in "mandor run": by the names the app shows, joined with "/", as in
"Payments/Orders". "mandor ls" prints every name and id.

What to export:
  --format <format>        The format to write (required). Request writes openapi, postman,
                           insomnia, bruno and mandor; Realtime writes asyncapi, insomnia,
                           bruno and mandor
  --id <id>                Name the place by its id instead, as "mandor ls" prints it
  --tags <list>            Export only the items with one of these tags
  --exclude-tags <list>    Leave out the items with one of these tags

How it is tailored, for a delivery to somebody else:
  --title <text>           The title of the document, in place of the name of the workspace
  --doc-version <text>     Its version (openapi and asyncapi have a place for it)
  --env <name>             Keep only this environment, by name or id, as the servers (repeatable)
  --doc <name>             Put this doc, by its title or its file, in the description of an
                           openapi or an asyncapi, a section each in the order given; of a whole
                           workspace, keep only it (repeatable)
  --connection <name>      The same for a connection, by name or id: a server of an asyncapi
                           (repeatable)
  --without <list>         Leave out parts, separated by commas, of: scripts, examples, docs,
                           environments, variables
  --variables keep|resolve What becomes of a {{name}}: keep (default) leaves it as written, and
                           declares it in the servers; resolve writes its value, of the first
                           --env or else of the default environment. A secret, or a variable
                           that is off or defined nowhere, stays as {{name}} and is told. With
                           keep, an openapi or asyncapi whose examples show a {{name}} is told

Where it goes:
  --out <path>             Write to this file; or into this folder, when it is one that is there
                           or the format writes several files (bruno does). "-" is stdout.
                           An openapi or an asyncapi is JSON into a .json file, YAML otherwise
  --json-document          Write the openapi or the asyncapi as JSON, to stdout too
  --check                  Write nothing: compare the document with what --out holds, byte by
                           byte, and exit 1 naming each file that is missing or differs

Where the workspaces are (default: the origins Mandor shows on this machine):
  --origin <name>          Read only the origin with this name
  --repo <dir>             Read the repo in this folder instead, as on a machine without
                           Mandor, like a CI job; repeatable

  -h, --help               Show this help

--repo, --env, --doc and --connection repeat; --tags and --exclude-tags also take several names
with commas. The value of a secret is never in the document, whatever these options say.

Examples:
  mandor export "Payments/Orders" --format openapi --out openapi.yaml
  mandor export Payments --format mandor --out payments.mandor.yaml
  mandor export Payments --tags partner --format postman > payments.postman.json
  mandor export Payments --format openapi --title "Payments API" --doc-version 2.0.0 \\
    --env Production --without scripts,docs --out payments.yaml
  mandor export "Payments/Public" --format openapi --env Production \\
    --doc "Getting started" --doc Errors --out partner.yaml
  mandor export Payments --format openapi --out contracts/payments.yaml --check

Exit codes:
  0    the document was written, or with --check it is what --out holds
  1    with --check, a file at --out is missing or is not what the workspace exports now; or
       the document, written all the same, calls a model the workspace does not have (openapi
       and asyncapi) or lacks a shared response a request calls and the workspace does not
       have; stderr names each one and what calls it
  2    the command is written wrong, or the address matches nothing, more than one thing, or
       nothing the format writes, or the place to write cannot take the file
  130  Ctrl+C, a SIGTERM or a closed terminal cut it before it wrote anything
`;
