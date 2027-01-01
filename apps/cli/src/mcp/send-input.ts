import { z } from 'zod';

import { RUN_INPUT } from './agent-run.js';
import { SAVE_ANSWER } from './answer-example.js';
import { toolArguments } from './input-schema.js';
import { STREAM_LIMITS } from './stream-limit.js';

/** What `send_request` is asked. */
export const SEND_INPUT = toolArguments({
    id: z.string().optional().describe('The id of a request, as list_items gives it.'),
    curl: z
        .string()
        .optional()
        .describe(
            'Instead of "id": a url, or a curl command, sent without saving anything. It names no file.',
        ),
    workspace: z
        .string()
        .optional()
        .describe('With "curl": the workspace of Request whose variables resolve its {{name}}.'),
    environment: RUN_INPUT.shape.environment,
    variables: RUN_INPUT.shape.variables,
    saveExample: SAVE_ANSWER.optional().describe(
        'Keeps the real answer as an example of the request.',
    ),
    maxEvents: z
        .number()
        .int()
        .min(1)
        .max(5000)
        .optional()
        .describe(
            `Of an answer of events (text/event-stream): stops after this many. Absent, ${String(STREAM_LIMITS.events)}.`,
        ),
    maxSeconds: z
        .number()
        .positive()
        .max(600)
        .optional()
        .describe(
            `Of an answer of events: stops this long after it started. Absent, ${String(STREAM_LIMITS.seconds)}. The timeout of the request still cuts it.`,
        ),
});

export type SendInput = z.infer<typeof SEND_INPUT>;

/** What `send_request` tells of itself; a client cuts what runs past 2048 characters. */
export const SEND_DESCRIPTION = [
    'Sends one request of Request to the url written in it, or with "curl" a url or curl command that',
    'is not saved (`warnings` names what of it is not followed), and answers its status, headers, body',
    '(cut at 32 KB) and tests.',
    '`passed`: an answer came and no test failed. `verified`: a test checked it; when false, judge its',
    'status, `graphqlErrors` and `graphqlUninspected` (too large to look for errors) yourself.',
    '`contract` holds the answer to the example of its status, the body to its schema and the',
    'Content-Type to its own: `matches`, `differs` (each field, expected, got), `undocumented` (no',
    'example of that status), `no-schema` or `unchecked` with why; it changes neither `passed` nor',
    '`verified`. It names, when there are any, `undocumentedFields`, `missingHeaders` and `sentBody`',
    '(how the body that left breaks `bodySchema`).',
    '`request` is what really left, every secret hidden. `secretsWithheld`: secrets that went as',
    '`{{name}}`, and `secretsHint` what to do. `undefinedVariables`: names nothing defines, sent as',
    'written. `redirects`: each hop followed; `redirectNotFollowed`: a 3xx to an address that is not',
    'http(s), as the sign-in of a mobile app ends. `serverMs`: the exchange alone, `durationMs` the',
    'scripts too. `logs`: its console, cut at 200 lines or 32 KB (`logsOmitted`).',
    'A send that failed after the head arrived says why in `error` and answers what came with',
    '`response.incomplete`: nothing judged it.',
    'An answer of events is heard up to "maxEvents" or "maxSeconds": `stream` counts them and says why',
    'it `stopped`: `closed`, `cut`, or one of the two, which is no error.',
    '"saveExample" keeps the answer as an example of the request, without cookies or sessions and with',
    'every secret hidden; `savedExample` gives its new `hash` and `contract` as kept, or why it was not kept.',
    'A file goes as the person chose it in the app: with none chosen nothing is sent and the error names',
    'the field. Ask the person to choose it; you never name a file.',
].join(' ');
