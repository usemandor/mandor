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
  ls [address]    List the workspaces of this machine, with what each one holds
  import <path>   Import an OpenAPI, Postman, Insomnia, Bruno, HAR or AsyncAPI document
  export <address> Write a workspace, collection or folder as OpenAPI, AsyncAPI, Postman...
  validate <file> Check a workspace file of Mandor against the format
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

/** What `mandor run --help` prints. */
export const RUN_USAGE = `Usage: mandor run <address> [options]
       mandor run --id <id> [options]

Sends the requests under the address one after the other, in the order the app shows them,
runs their scripts and tests, and exits with a code that says how it went. Only the
collections of Mandor Request run.

The address names a workspace, a collection, its folders and a request by the names the app
shows, joined with "/": "Payments/Orders/Create order". A name keeps its own "/", as in
"Payments/Orders/GET /orders/{id}". "mandor ls" prints every name and id.

What to run:
  --id <id>                Name the target by its id instead, as "mandor ls" prints it
  --tags <list>            Run only the requests with one of these tags
  --exclude-tags <list>    Leave out the requests with one of these tags
  --bail                   Stop at the first request that does not pass
  --strict                 Fail a request no test checked when it answers 400 or more, with
                           errors of GraphQL, or with a GraphQL answer too large to check;
                           and any request whose answer differs from its example, in
                           body or Content-Type (default: only a failed test fails it).
                           What differs is told with and without it
  --no-scripts             Send the requests without running their scripts: no test runs
                           (it cannot go with --strict)

Values:
  --env <name>             Resolve against this environment, by name or id
                           (default: the default environment of the workspace)
  --var <name=value>       Set a variable for the run, above every value the files give;
                           a script that sets the same name wins over it

Network:
  --cacert <file>          Trust the authority in this PEM file, beside the bundled ones
  --insecure               Send without verifying the certificate of the server

Output:
  --json                   Print the run as one JSON document on stdout, for a program,
                           instead of the report for a person
  --out <dir>              Write the reports for CI into this folder:
                           mandor-results.json and mandor-junit.xml
  --reporter <list>        Write only these of them: json, junit

Where the collections are (default: the origins Mandor shows on this machine):
  --origin <name>          Read only the origin with this name
  --repo <dir>             Read the repo in this folder instead, as on a machine without
                           Mandor, like a CI job

  -h, --help               Show this help

--var, --cacert and --repo repeat; --tags, --exclude-tags and --reporter also take several
names with commas. The report for a person is drawn live in a terminal, and plain in a pipe
or a CI job; NO_COLOR turns its colors off.

Examples:
  mandor run "Payments/Orders"
  mandor run Payments/Orders --env Staging --var token=$API_TOKEN
  mandor run Payments --tags smoke --exclude-tags slow --bail
  mandor run --id payments/orders/create --json
  mandor run Payments/Orders --out reports --reporter junit

Variables from the process:
  A variable the environment or the globals declare can also come from the environment of the
  process, as MANDOR_VAR_<NAME>: the name in capitals, every character that is not a letter or
  a digit turned into "_" (api-key is MANDOR_VAR_API_KEY). --var wins over it.
  A value marked secret stays in the app that keeps it: a run gets it only from --var or from
  MANDOR_VAR_<NAME>. No script reads it, no report prints it, and it never goes where a script
  moved a request. Without one, {{name}} is sent as written.

Exit codes:
  0    every request answered and every test passed; a request no test checked passes,
       and the report counts it as not verified
  1    a request or a test failed, or a file under the address could not be read; with
       --strict, also a request no test checked that answered 400 or more, with errors
       of GraphQL, or with a GraphQL answer too large to check for errors, and an answer
       that differs from the schema of its example
  2    the command is written wrong, or the address matches nothing, more than one thing, or
       nothing a run sends
  130  the run was cut with Ctrl+C, a SIGTERM or a closed terminal
`;

/** What `mandor ls --help` prints. */
export const LIST_USAGE = `Usage: mandor ls [address] [options]

Lists the workspaces of Mandor Request and Mandor Realtime on this machine as a tree: their
collections, folders and requests, the method and tags of each request, and the id of each
one for "mandor run --id".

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

Imports a document into a workspace that is there, as importing a collection does in the app:
OpenAPI, Postman, Insomnia, Bruno or HAR into a workspace of Mandor Request, and AsyncAPI into
one of Mandor Realtime. The workspace says which app it belongs to. A folder is read whole.
A workspace file of Mandor makes a workspace of its own: import it in its app.

Importing the same document again updates what it wrote before, and counts what it left as it
was apart, as unchanged. What a person edited since stays as it is, and what the document no
longer carries stays unless --prune removes it.

Options:
  --workspace <name>   The workspace to import into, by name or id, as "mandor ls" prints it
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

Examples:
  mandor import openapi.yaml --workspace Payments
  mandor import ./bruno-collection --workspace Payments --prune
  mandor import openapi.yaml --workspace Payments --repo . --dry-run --json

Exit codes:
  0    the document was imported, or would be with --dry-run
  1    the document cannot be read as its format, or an entry could not be written
  2    the command is written wrong, or the workspace or the document is not one it imports
  130  Ctrl+C, a SIGTERM or a closed terminal cut it before it wrote anything
`;

/** What `mandor validate --help` prints. */
export const VALIDATE_USAGE = `Usage: mandor validate <file> [options]

Checks a workspace file of Mandor Request or Mandor Realtime against the format, the way the
apps read it when they import it: what passes here imports. It prints each problem with the
line and the column it is at. It reads only that file: it sends nothing to the network,
writes nothing and opens no origin or secret.

A key the format does not list is a warning: the apps leave it out and read the rest.

Options:
  --strict      Make a key the format does not list an error
  --json        Print the report as one JSON document, for a program
  -h, --help    Show this help

--json prints { reportVersion, valid, formatVersion, app, problems }. Each problem has a
severity ("error" or "warning"), its path (the keys down to the field, joined with "."; empty
for the file itself), a message, and its line and column, from 1.

Examples:
  mandor validate shop.mandor.yaml
  mandor validate shop.mandor.yaml --strict
  mandor validate shop.mandor.yaml --json

Exit codes:
  0    the file meets the format; a warning is told and does not fail it
  1    the file has an error, or with --strict a key the format does not list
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
