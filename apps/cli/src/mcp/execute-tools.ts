import { memoryTokenStore } from '@mandor/runner';
import type { McpServer } from '@modelcontextprotocol/server';

import { agentRun, type ExecuteContext, RUN_INPUT, type RunInput } from './agent-run.js';
import { offers } from './app-tools.js';
import { registerConnectionTestTool } from './connection-test/test-connection-tool.js';
import type { McpContext } from './mcp-context.js';
import { nodeIdOf } from './node-place.js';
import { runProgress, type TellRun } from './run-progress.js';
import { cappedRequests } from './run-view.js';
import { sentCurl } from './send-curl.js';
import { SEND_DESCRIPTION, SEND_INPUT, type SendInput } from './send-input.js';
import { sendable, sentSaved, type SkippedView, skippedView, stepView } from './send-saved.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { readerOf, withheldView } from './withheld-view.js';

/** A saved request by its id, or a curl that is in no collection: one of the two. */
function sendOne(context: ExecuteContext, input: SendInput, signal: AbortSignal) {
    const { id, curl, workspace, ...rest } = input;

    if (curl !== undefined && id === undefined) {
        return sentCurl(context, { ...rest, curl, workspace }, signal);
    }

    if (id !== undefined && curl === undefined && workspace === undefined) {
        return sentSaved(context, { ...rest, id }, signal);
    }

    throw new Error(
        'Pass "id" to send a saved request, or "curl" to send one that is not: one of the two. "workspace" goes with "curl".',
    );
}

async function collection(
    context: ExecuteContext,
    input: RunInput,
    signal: AbortSignal,
    tell: TellRun | undefined,
) {
    const place = await sendable(context, input.id);
    const skipped: SkippedView[][] = [];
    const run = await agentRun(
        context,
        { place, input, tell },
        (answer) => {
            skipped.push(skippedView(answer));
        },
        signal,
    );
    const workspaceId = place.found.workspace.id;

    const { requests, ...withheld } = withheldView(
        run.steps.map((step, index) => stepView(place, step, skipped[index])),
        readerOf(context),
    );

    return {
        passed: run.passed,
        totals: run.totals,
        durationMs: run.durationMs,
        stopped: run.stopped,
        unreadable: run.unreadable.map((each) => ({ ...each, id: nodeIdOf(workspaceId, each.id) })),
        ...withheld,
        ...cappedRequests(requests),
    };
}

/**
 * The tools that send, only when the person started the server with `--allow-execute`: without
 * it they are not listed, and calling one is calling a tool that does not exist. Each sends to
 * the destination written in an item of the repo, where the person sees it. What they answer the
 * run already told with every secret hidden, the echoes of a server included.
 */
export function registerExecuteTools(server: McpServer, served: McpContext): void {
    const context: ExecuteContext = { ...served, tokens: memoryTokenStore() };

    if (offers(served, 'request')) {
        server.registerTool(
            'send_request',
            {
                title: 'Send a request',
                description: SEND_DESCRIPTION,
                inputSchema: SEND_INPUT,
                annotations: TOOL_HINTS.send,
            },
            async (input, ctx) => jsonResult(await sendOne(context, input, ctx.mcpReq.signal)),
        );
        server.registerTool(
            'run_collection',
            {
                title: 'Run a collection',
                description:
                    'Runs a collection, folder or request of Request in order and answers each request: status, tests, logs and why it failed (`failure`). No bodies: send_request one to read its answer. Each console comes with its first 50 lines (`logsOmitted` counts the rest) and past 100 requests the failed ones come first (`requestsOmitted`); `totals` counts every request, and send_request tells more of one by its id. `secretsWithheld` names the secrets that went as `{{name}}`, on the run when every request lost the same ones, else on each; `undefinedVariables` on a request names what went as written because nothing defines it. `passed` is true when no request erred and no test failed; `totals.unverified` counts the requests no test checked, passed or failed (one of them that passed rests on nothing but having been sent), and `strict` fails those that answer 400 or more, a gRPC status other than OK, errors of GraphQL or a GraphQL answer too large to check for errors (`graphql-unread`). Each request tells `contract` as send_request does and `totals.differs` counts the ones that differ; `strict` fails those too (`contract`), tests or not, and also an answer not judged against its schema (`contract-unchecked`), a status with no example on a request with examples of its own and a schema in some response of it (`contract-undocumented`) and a 2xx to a body `bodySchema` refuses (`contract-sent-body`); a 4xx to that body does not fail for it.',
                inputSchema: RUN_INPUT,
                annotations: TOOL_HINTS.send,
            },
            async (input, ctx) =>
                jsonResult(await collection(context, input, ctx.mcpReq.signal, runProgress(ctx))),
        );
    }

    if (offers(served, 'realtime')) {
        registerConnectionTestTool(server, context);
    }
}
