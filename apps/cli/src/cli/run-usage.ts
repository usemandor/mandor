/** What `mandor run --help` prints. */
export const RUN_USAGE = `Usage: mandor run <address> [options]
       mandor run --id <id> [options]

Sends the requests under the address one after the other, in the order the app shows them,
runs their scripts and tests, and exits with a code that says how it went. Only the
collections of Mandor Request run.

The address names a workspace, a collection, its folders and a request by the names the app
shows, joined with "/": "Payments/Orders/Create order". A workspace named alone runs every
collection of it. A name keeps its own "/", as in
"Payments/Orders/GET /orders/{id}". "mandor ls" prints every name and id.

What to run:
  --id <id>                Name the target by its id instead, as "mandor ls" prints it
  --tags <list>            Run only the requests with one of these tags
  --exclude-tags <list>    Leave out the requests with one of these tags
  --bail                   Stop at the first request that does not pass
  --strict                 Fail a request no test checked when it answers 400 or more, with
                           a gRPC status other than OK, with errors of GraphQL, or with a
                           GraphQL answer too large to check.
                           And any request whose answer differs from its example, in body
                           or Content-Type ("contract"); has a schema it could not be
                           judged against ("contract-unchecked"); has a status with no
                           example, when the request has examples of its own and a
                           response of it has a schema ("contract-undocumented");
                           or accepts with a 2xx a body its bodySchema refuses
                           ("contract-sent-body"). Default: only a failed test fails it.
                           What differs is told with and without it
  --no-scripts             Send the requests without running their scripts: no test runs
                           (it cannot go with --strict)

Values:
  --env <name>             Resolve against this environment, by name or id
                           (default: the default environment of the workspace)
  --var <name=value>       Set a variable for the run, above every value the files give;
                           a script that sets the same name wins over it
  --file <field>=<path>    Send this file in the form field of that name, in every request
                           that has it; repeat it for a field with several files. A field
                           no request of the run has is refused
  --body-file <path>       Send this file as the binary body; refused when none is binary
                           (a file never comes with the workspace: each one is chosen in the
                           app, or named here)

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

--var, --file, --cacert and --repo repeat; --tags, --exclude-tags and --reporter also take several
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
  moved a request. Without one, {{name}} is sent as written. A --var that changes the address
  does take the secret there, in run and in send: you wrote it.

Exit codes:
  0    every request answered and every test passed; a request no test checked passes,
       and the report counts it as not verified
  1    a request or a test failed, or a file under the address could not be read; with
       --strict, also a request no test checked that answered 400 or more, a gRPC status
       other than OK, errors of GraphQL or a GraphQL answer too large to check for errors,
       and a request that fails its contract (see --strict)
  2    the command is written wrong, or the address matches nothing, more than one thing, or
       nothing a run sends
  130  the run was cut with Ctrl+C, a SIGTERM or a closed terminal
`;
