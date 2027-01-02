import type { McpServer } from '@modelcontextprotocol/server';

import type { ExecuteContext } from '../agent-run.js';
import { jsonResult } from '../tool-result.js';
import { TOOL_HINTS } from '../tool-hints.js';
import { SHOWN_FRAME_BYTES } from './frame-view.js';
import { MOST_MESSAGES, MOST_OTHER_LINES, MOST_SHOWN_BYTES } from './stop-rule.js';
import { TEST_INPUT } from './test-input.js';

const DESCRIPTION = [
    'Opens a saved WebSocket, Socket.IO, GraphQL, Server-Sent Events (sse), MQTT, STOMP or gRPC',
    'connection of Realtime,',
    'sends the saved items in "send", listens and closes. To read what a server says on its own (a',
    'subscription, stream, topic or destination), give "waitFor"; sse takes no "send". An mqtt or',
    'stomp one sends once its subscriptions are answered.',
    'Answers as send_request does: `tests` (each with its `event`), `verified` (a test ran;',
    'when false, judge the frames yourself), `passed` and `failure`: `error` (not opened, or a script',
    'broke), `send` (a message did not leave), `call` (a gRPC one ended here or cut), `ack` (one, or',
    'the answer of a query or call, never came), `tests`, `status` (gRPC not OK),',
    '`graphql-errors` (the server refused an operation), `contract` (something differs),',
    '`contract-unchecked`, these four only with "strict" (the first two with no test),',
    '`publish` or `subscribe` (the broker refused one), `wait` ("waitFor" never met), or `closed`',
    '(the server hung up on an error and no test ran).',
    'Also `opened`, each frame in order with its direction and `ms` (an ack carries `replyTo`, a GraphQL',
    'result `message` and `operationId`, a gRPC one `grpc`), and in `ended` why it stopped: `settled`',
    '(the first answer to what was sent, or each call ending; with no answer due, after 0.5 s; 2 s of',
    'silence on calls or with an onMessage script), `condition` ("waitFor" met), `closed`',
    '(see `closure`), `timeout`, `cancelled`,',
    `\`max-messages\` (${String(MOST_MESSAGES)} in, or ${String(MOST_OTHER_LINES)} other lines) or \`max-bytes\``,
    `(${String(MOST_SHOWN_BYTES / 1024)} KB; a frame is cut at ${String(SHOWN_FRAME_BYTES / 1024)} KB).`,
    '`contract` of a frame says whether it meets the schema of its message: what left, its own; what',
    'arrived, the saved Socket.IO message of its event (Socket.IO, sse) or the message of the `event`',
    'its JSON names (WebSocket, sse),',
    'one with `direction: "incoming"` first, named in `contract.message`. A JSON object with no',
    '`event` is read against every `incoming` message with no `channel`: `unmatched` says it met none',
    'of the `tried`.',
    'An `incoming` message is one the server sends: put it in "send" only on purpose.',
].join(' ');

/** The tool that dials: registered beside those that send, under the same permission. */
export function registerConnectionTestTool(server: McpServer, context: ExecuteContext): void {
    server.registerTool(
        'test_connection',
        {
            title: 'Test a connection',
            description: DESCRIPTION,
            inputSchema: TEST_INPUT,
            annotations: TOOL_HINTS.send,
        },
        async (input, ctx) => {
            // The socket libraries load with the first test, not with every start of the CLI.
            const { testConnection } = await import('./connection-test.js');

            return jsonResult(await testConnection(context, input, ctx.mcpReq.signal));
        },
    );
}
