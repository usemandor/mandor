/** What `mandor tool --help` prints. */
export const TOOL_USAGE = `Usage: mandor tool [options]
       mandor tool <name> [<json> | -] [options]
       mandor tool <name> --input <file | -> [options]
       mandor tool --batch <file | -> [options]
       mandor tool <name> --help [--json]

Runs any tool of "mandor mcp" from a terminal or a script: the same tools, the same checks and
the same answers, secrets hidden. With no name, it lists them.

The input of a tool is one JSON object: written as an argument, read from a file with --input,
or read from stdin with "-". A tool that takes nothing needs none. PowerShell and cmd quote
JSON in their own ways: a file or stdin spares it.

--batch runs many calls in one start, which is far faster than one command each. Each line is
{"tool": "<name>", "input": {…}}, run in order, and each is answered on stdout by one line:
{"line": 1, "ok": true, "value": …} or {"line": 1, "ok": false, "error": "…"}. A line that fails
leaves the others to run. What the lines write is saved in the history of each origin once,
when the batch ends, also on Ctrl+C and --stop-on-error: a write answers "commitPending".

Options:
  --input <file>        Read the JSON from this file, or from stdin with "-"
  --batch <file>        Run one call a line from this file, or from stdin with "-"
  --stop-on-error       With --batch: stop at the first line that fails
  --json                Write the answer on one line even in a terminal; with no name or with
                        --help, write the list or the tool as JSON
  --origin <name>       Reach only the origin with this name
  --repo <dir>          Reach the repo in this folder instead of the origins of this machine;
                        repeatable. Nothing is committed there
  --permission <value>  write (the default), send, test (send, with scripts) or test-secrets
                        (test, with secrets from MANDOR_VAR_*); written without any --allow-*
  --app <name>          request or realtime: only the tools of that app and the shared ones
  --allow-execute       Run the tools that send: send_request, run_collection, test_connection
  --allow-secrets-env   Read MANDOR_VAR_* when sending, secrets included; needs --allow-execute
  --allow-scripts       Run the scripts of what is sent; needs --allow-execute
  -h, --help            Show this help, or the help of the tool named

The answer goes to stdout as JSON, indented in a terminal; everything else goes to stderr.

Examples:
  mandor tool
  mandor tool create_request --help
  mandor tool list_items '{"workspace":"Payments"}'
  mandor tool create_request --input request.json
  echo '{"id":"payments/orders"}' | mandor tool run_collection - --allow-execute
  mandor tool --batch requests.jsonl

Exit codes:
  0    the tool did what it was asked
  1    what was sent did not pass: the answer says "passed": false
  2    the command is written wrong, the JSON does not meet what the tool takes, or the tool
       needs a flag that was not written
  3    the tool refused, and says why
  130  Ctrl+C, a SIGTERM or a closed terminal cut it
With --batch, the code is that of the first line that failed.
`;
