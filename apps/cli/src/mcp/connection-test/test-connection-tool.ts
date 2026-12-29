import type { McpServer } from '@modelcontextprotocol/server';

import type { ExecuteContext } from '../agent-run.js';
import { jsonResult } from '../tool-result.js';
import { TOOL_HINTS } from '../tool-hints.js';
import { SHOWN_FRAME_BYTES } from './frame-view.js';
import { MOST_FRAMES, MOST_SHOWN_BYTES } from './stop-rule.js';
import { TEST_INPUT } from './test-input.js';

const DESCRIPTION = [
    'Opens a saved WebSocket, Socket.IO or GraphQL connection of Realtime to the url written in it,',
    'sends the saved items in "send", listens and closes.',
    'Answers its verdict as send_request does: `tests` (every mandor.test of onBeforeConnect,',
    'onConnect and onMessage, with its `event`), `verified` (a test ran; false means nothing checked',
    'what arrived, so judge the frames yourself), `passed` and `failure`: `error` (not opened, or a',
    'script ended in an error or did not finish), `send` (a message did not leave), `ack` (one asked',
    'for never came), `tests`, `contract` (only with "strict": something sent or received differs',
    'from the schema of its message) or `wait` ("waitFor" never met).',
    'Also `opened` (and `error` with its reason when not, `message` holding what the server',
    'answered), each frame in order with its direction',
    'and `ms` (acks carry `replyTo`; GraphQL results carry `message` and `operationId`), and why it',
    'stopped (`ended`): `settled` (what was sent got its ack, its result or a first answer; with',
    'nothing sent, as soon as it opened, or, when an onMessage script runs, once nothing has',
    'arrived for 2 s),',
    '`condition` ("waitFor" met), `closed` (the server closed',
    'it, see `closure`), `timeout`, `cancelled`,',
    `\`max-messages\` (${String(MOST_FRAMES)} frames) or \`max-bytes\` (${String(MOST_SHOWN_BYTES / 1024)} KB of them;`,
    `a frame is cut at ${String(SHOWN_FRAME_BYTES / 1024)} KB).`,
    'To read what a server says on its own, or a subscription, give "waitFor".',
    'A message with a schema answers `contract`: whether what left meets it. A frame that arrived',
    'answers `contract` too, against the saved message that owns its event (Socket.IO) or the',
    '`event` its JSON names (WebSocket, by `channel`), as the timeline of the app marks it: one',
    'with `direction: "incoming"` before the rest, named in `contract.message`. A WebSocket JSON',
    'object with no `event` is read against every `incoming` message with no `channel`:',
    '`contract.message` names the one it meets, and `unmatched` says it met none of the `tried`',
    '(with "strict" that fails as a difference does).',
    'A saved message with `direction: "incoming"` is one the server sends: it is sent all the',
    'same when "send" names it, as the app does, so name it only to send it on purpose.',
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
