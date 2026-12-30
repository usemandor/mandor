/**
 * Where the skill that teaches an agent this CLI and the MCP server is found. It is installed
 * the way every skill is, by whoever wants it: the CLI writes no skill into a folder of theirs.
 */
const SKILL_HINT = `Working with an AI agent? The mandor skill teaches it this CLI and "mandor mcp":
  npx skills add usemandor/mandor
`;

/** What `mandor` and `mandor --help` print. */
export const MAIN_USAGE = `Usage: mandor <command> [options]

Commands:
  init [folder]   Start a repo in a folder, without the app
  run <address>   Run a collection, a folder or a request of Mandor Request
  send <url>      Send a url or a curl command, without creating anything
  curl <address>  Print a saved request as a curl command
  ls [address]    List the workspaces of this machine, with what each one holds
  import <path>   Import an OpenAPI, Postman, Insomnia, Bruno, HAR or AsyncAPI document
  export <address> Write a workspace, collection or folder as OpenAPI, AsyncAPI, Postman...
  validate <path> Check a workspace file of Mandor, or a folder, against the format
  schema [--out]  Print the JSON Schema of the workspace file, for an editor
  mcp             Serve the workspaces of this machine to an agent, over MCP
  tool [name]     Run a tool of "mandor mcp" from here, or list them

Options:
  -h, --help      Show this help
  -v, --version   Show the version

It runs from any folder and reads the origins Mandor shows on this machine. On a machine
without Mandor, like a CI job, point it at a repo with --repo <dir>.

Run "mandor <command> --help" for the options of a command.

${SKILL_HINT}`;

/** What `mandor ls --help` prints. */
export const LIST_USAGE = `Usage: mandor ls [address] [options]

Lists the workspaces of Mandor Request and Mandor Realtime on this machine as a tree: their
collections, folders and requests, the method and tags of each request, the id of each one for
"mandor run --id", and the models and shared responses each workspace has.

Options:
  --json            Print the listing as one JSON document, for a program
  --origin <name>   Read only the origin with this name
  --repo <dir>      Read the repo in this folder instead of the origins of this machine,
                    as on one without Mandor, like a CI job; repeatable
  -h, --help        Show this help

Examples:
  mandor ls
  mandor ls Payments/Orders
  mandor ls --json
`;

/** What `mandor import --help` prints. */
export const IMPORT_USAGE = `Usage: mandor import <file or folder>... --workspace <name> [options]
       mandor import <file or folder>... --new-workspace [name] [options]

Imports a document into a workspace that is there, as importing a collection does in the app:
OpenAPI, Postman, Insomnia, Bruno or HAR into a workspace of Mandor Request, and AsyncAPI into
one of Mandor Realtime. The workspace says which app it belongs to. A folder is read whole.

With --new-workspace the import makes a workspace of its own, as the app does: what the document
says of its servers becomes environments, the requests start with {{baseUrl}} and the workspace
carries the auth. The document says which app it is for. A workspace file of Mandor comes in only
this way.

Importing the same document again updates what it wrote before, and counts what it left as it
was apart, as unchanged. Of a request a person edited since, each part they did not touch takes
what the document says now and each one they did stays as it is; what the document no longer
carries stays unless --prune removes it.

Options:
  --workspace <name>   The workspace to import into, by name or id, as "mandor ls" prints it
  --new-workspace [name]
                       Make a workspace for the document; without a name it takes the document's.
                       Write it after the files, or with "="
  --convert-scripts    Write in mandor. what the scripts name of Postman, Insomnia, Bruno,
                       CryptoJS or Node, and say what is left to convert by hand
  --prune              Also remove what the document wrote before and no longer carries; what
                       a person edited since is never pruned
  --dry-run            Tell what the import would do, and write nothing
  --json               Print what it did as one JSON document, for a program
  --origin <name>      Look for the workspace only in the origin with this name
  --repo <dir>         Look in the repo in this folder instead of the origins of this machine,
                       as on one without Mandor, like a CI job; repeatable
  -h, --help           Show this help

In an origin of Mandor the import is saved as one change, and Mandor sends it with the rest
when it syncs. In a folder handed with --repo nothing is committed: that is the job's to do.
The value of a secret the document brings is left out; fill it in Mandor.
Scripts of another app come in as they were unless --convert-scripts is given.

Examples:
  mandor import openapi.yaml --workspace Payments
  mandor import openapi.yaml --new-workspace Payments
  mandor import ./bruno-collection --workspace Payments --prune
  mandor import openapi.yaml --workspace Payments --repo . --dry-run --json

Exit codes:
  0    the document was imported, or would be with --dry-run
  1    the document cannot be read as its format, or an entry could not be written
  2    the command is written wrong, or the workspace or the document is not one it imports
  130  Ctrl+C, a SIGTERM or a closed terminal cut it before it wrote anything
`;

/** What `mandor validate --help` prints. */
export const VALIDATE_USAGE = `Usage: mandor validate <file|folder> [options]

Checks a workspace file of Mandor Request or Mandor Realtime against the format, the way the
apps read it when they import it: what passes here imports. It prints each problem with the
line and the column it is at. It reads only what it is given: it sends nothing to the network,
writes nothing and opens no origin or secret.

Given a folder, it checks every *.mandor.yaml, *.mandor.yml and *.mandor.json file in it and,
in one with a mandor.yaml, names the stored files the apps cannot read, every "$ref" to a
model or a shared response its workspace does not have and every example, request body and
message payload that does not meet the schema written for it, a model or not. A value with a
{{variable}} is not judged.
A folder with neither is a mistake of the command.

A key the format does not list is a warning: the apps leave it out and read the rest. So is a
call to a model or a shared response that is not there: what calls it is sent and read, and
nothing is judged by it.
So is an example that does not meet its schema: it is kept and sent as written.

Options:
  --strict      Make a key the format does not list, a missing model or shared response, or an
                example that does not meet its schema an error
  --json        Print the report as one JSON document, for a program
  -h, --help    Show this help

--json prints { reportVersion, valid, formatVersion, app, problems }. Each problem has a
severity ("error" or "warning"), its path (the keys down to the field, joined with "."; empty
for the file itself), a message, and its line and column, from 1. For a folder it prints
{ reportVersion, valid, files, unreadable, missingModels, brokenExamples }: each file with its
report, each stored file that cannot be read with its reason, each missing model with the file,
its item, the place in it, the name written and, when one resembles it, the name in similar, and
each broken example with its item, the place in it and each field that differs. missingResponses
is there when a request calls a shared response nobody has: each with its item, the place in it,
the name and similar. An item is the address of a request, as ls writes it, or the name of a model
or a shared response.

Examples:
  mandor validate shop.mandor.yaml
  mandor validate shop.mandor.yaml --strict
  mandor validate shop.mandor.yaml --json
  mandor validate .

Exit codes:
  0    the file meets the format; a warning is told and does not fail it
  1    the file has an error, or with --strict any warning
  2    the command is written wrong, or the file cannot be read
  130  Ctrl+C, a SIGTERM or a closed terminal cut it
`;

/** What `mandor schema --help` prints. */
export const SCHEMA_USAGE = `Usage: mandor schema [options]

Prints the JSON Schema of the workspace file this version of Mandor writes: the same format
"mandor validate" checks a file against. Point an editor at it to check the file as it is typed.

Options:
  --out <file>  Write it to a file, in a folder that is made if it is not there
  -h, --help    Show this help

A schema says the shape of the file and no more: the name of a doc, the url of a connection and
the order of the waits of a retry are checked by "mandor validate" and by the apps.

Examples:
  mandor schema --out workspace.schema.json

Exit codes:
  0    the schema was printed or written
  2    the command is written wrong, or the file cannot be written
  130  Ctrl+C, a SIGTERM or a closed terminal cut it
`;

/** What `mandor mcp --help` prints. */
export const MCP_USAGE = `Usage: mandor mcp [options]

Serves the workspaces of this machine to an AI agent over MCP, on stdin and stdout: it lists and
reads collections, environments and docs; it creates, updates and deletes collections, folders,
requests, messages and connections; and it imports API documents. An agent starts it, a person
does not: add it to the agent once, for example

  claude mcp add mandor -- npx -y @usemandor/cli mcp

Every edit carries the hash of what the agent read, and nothing that changed since is
overwritten. In an origin of Mandor each change is saved in its history, and Mandor sends it
when it syncs; the server never sends anything. The value of a secret variable never reaches
the agent.

Nothing is sent to the network unless you allow it. --permission says how far, from the least:
  write         files only; what a server started with none of these does
  send          also sends requests, runs collections and tests connections, to the url
                written in each item
  test          also runs the scripts of what it sends, their tests included
  test-secrets  also gives each secret its value, from MANDOR_VAR_<NAME> in the environment of
                the server: the agent can then send it to any url it writes in a request
The --allow-* flags say the same one at a time.

Options:
  --origin <name>       Serve only the origin with this name
  --repo <dir>          Serve the repo in this folder instead of the origins of this machine;
                        repeatable. Nothing is committed there
  --permission <value>  write, send, test or test-secrets; written without any --allow-*
  --app <name>          request or realtime: offer only the tools of that app and the shared ones
  --allow-execute       Let the agent send requests and run collections
  --allow-secrets-env   Read MANDOR_VAR_* when sending, secrets included; needs --allow-execute
  --allow-scripts       Run the scripts of what is sent; needs --allow-execute
  -h, --help            Show this help

${SKILL_HINT}`;
