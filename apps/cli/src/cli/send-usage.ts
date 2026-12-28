/** What `mandor send --help` prints. */
export const SEND_USAGE = `Usage: mandor send [options] <url>
       mandor send [options] curl <arguments of curl>
       mandor send [options] '<a curl command>'
       mandor send [options] -          Read the command from stdin

Sends one request without creating anything, with the network, proxy, redirects and limits of
"mandor run". The options of Mandor go first: everything from the first word that is not one of
them is the curl, with or without the word "curl" (curl has its own --json).

An option of Mandor written after the url sends nothing, unless a -- came before the curl.

It prints the status, time, headers and body. The -o <file> of curl writes the body as --out
does; with both, --out wins. Any other option of curl that changes the send or its output and
Mandor does not follow is named, and the request is sent without it. A file the command names,
as -d @file or -F field=@file, is read; --save keeps no file, and says which.

Options:
  --workspace <name>    Take {{variables}} from this workspace of Mandor Request, by name or id.
                        Without it there are no variables
  --env <name>          The environment of that workspace, by name or id; without it, its default
  --var <name=value>    Set a variable for this send; repeatable
  --save "<workspace>/<collection>/<name>"
                        Keep the request sent, as written, in a collection or folder that is there
  --json                Print one JSON document, for a program
  --out <file>          Write the body there as it arrived: the only way out for one that is not text
  --origin <name>       Read only the origin with this name
  --repo <dir>          Read the repo in this folder instead of the origins of this machine;
                        repeatable
  -h, --help            Show this help

A secret of the environment is read from MANDOR_VAR_<NAME> and printed as [redacted].

Exit codes: 0 a whole answer came, whatever its status; 1 none came, or it came cut; 2 the
command is written wrong; 130 cancelled.

Examples:
  mandor send https://api.example.com/health
  mandor send curl -X POST https://api.example.com/orders -H 'Content-Type: application/json' -d '{"sku":"tea"}'
  mandor send --workspace Shop --env Local '{{baseUrl}}/orders'
  mandor send --save "Shop/Orders/List orders" https://api.example.com/orders
`;
