/** What `mandor curl --help` prints. */
export const CURL_USAGE = `Usage: mandor curl <address> [options]
       mandor curl --id <id> [options]

Prints a saved request of Mandor Request, of HTTP or GraphQL, as a curl command. Nothing is
sent. The address is the one of "mandor run": "Workspace/Collection/Request".

The url, headers, body and auth are written as a send would put them, with the variables of the
environment. A secret is never printed: it stays as {{name}}. A token of OAuth2 is not asked for.
What the command does not carry, as the file of a body, is said on stderr.

Options:
  --id <id>             Name the request by its id, as "mandor ls" prints it
  --env <name>          The environment, by name or id; without it, the default of the workspace
  --var <name=value>    Set a variable; repeatable
  --origin <name>       Read only the origin with this name
  --repo <dir>          Read the repo in this folder instead of the origins of this machine;
                        repeatable
  -h, --help            Show this help

Exit codes: 0 printed; 1 the request cannot be written as curl; 2 the command is written wrong.

Examples:
  mandor curl "Shop/Orders/List orders"
  mandor curl --env Local "Shop/Orders/List orders"
`;
