import type { McpServer } from '@modelcontextprotocol/server';

import type { ExecuteContext } from '../agent-run.js';
import { jsonResult } from '../tool-result.js';
import { TOOL_HINTS } from '../tool-hints.js';
import { SHOWN_FRAME_BYTES } from './frame-view.js';
import { MOST_FRAMES, MOST_SHOWN_BYTES } from './stop-rule.js';
import { TEST_INPUT } from './test-input.js';

const DESCRIPTION = [
    'Opens a saved WebSocket, Socket.IO, GraphQL, Server-Sent Events (sse), MQTT or STOMP',
    'connection of Realtime to its own url,',
    'sends the saved items in "send", listens and closes. To read what a server says on its own, a',
    'subscription, an sse stream (which takes no "send"), an mqtt topic or a stomp destination,',
    'give "waitFor". An mqtt or stomp one sends once what it subscribes is answered.',
    'Answers its verdict as send_request does: `tests` (each with its `event`), `verified` (a test ran;',
    'when false, judge the frames yourself), `passed` and `failure`: `error` (not opened, or a script',
    'broke), `send` (a message did not leave), `ack` (one asked for never came), `tests`,',
    '`graphql-errors` (the server refused an operation and no test ran), `contract` (something',
    'differs), `contract-unchecked` (a schema could not check it), these three only with "strict",',
    '`publish` or `subscribe` (the broker refused one), or `wait` ("waitFor" never met).',
    'Also `opened`, each frame in order with its direction and `ms` (an ack carries `replyTo`, a GraphQL',
    'result `message` and `operationId`), and in `ended` why it stopped: `settled` (what was sent got',
    'its first answer; with nothing sent, as soon as it opened, or after 2 s of silence when an',
    'onMessage script runs), `condition` ("waitFor" met), `closed` (by the server, see `closure`),',
    `\`timeout\`, \`cancelled\`, \`max-messages\` (${String(MOST_FRAMES)} frames) or \`max-bytes\``,
    `(${String(MOST_SHOWN_BYTES / 1024)} KB; a frame is cut at ${String(SHOWN_FRAME_BYTES / 1024)} KB).`,
    '`contract` of a frame says whether it meets the schema of its message: what left, its own; what',
    'arrived, the saved Socket.IO message of its event (Socket.IO, sse) or the message of the `event`',
    'its JSON names (WebSocket, sse),',
    'one with `direction: "incoming"` first, named in `contract.message`. A frame is judged whole,',
    'and the payload of a Socket.IO event whatever its form. A JSON object with no',
    '`event` is read against every `incoming` message with no `channel`: `unmatched` says it met none',
    'of the `tried`.',
    'A message with `direction: "incoming"` is one the server sends: name it in "send" only to send it',
    'on purpose.',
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
