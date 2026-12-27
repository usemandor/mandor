import {
    type CollectionRunStep,
    memoryTokenStore,
    type RequestAnswer,
    type SendEvent,
    type SentRequest,
} from '@mandor/runner';
import type { HttpResponse } from '@mandor/schema';
import { fileExists, isFolder, itemFile } from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { agentRun, type ExecuteContext, RUN_INPUT, type RunInput } from './agent-run.js';
import { answerKeeper, SAVE_ANSWER } from './answer-example.js';
import { answerView } from './answer-view.js';
import { registerConnectionTestTool } from './connection-test/test-connection-tool.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { findNode, nodeIdOf, type NodePlace } from './node-place.js';
import { runProgress, type TellRun } from './run-progress.js';
import { sentView, wentOut } from './sent-view.js';
import { offers } from './app-tools.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { secretsHint, withheldView } from './withheld-view.js';

/** A skipped script as the agent reads it: what it is, without its source. */
type SkippedView = Omit<RequestAnswer['skippedScripts'][number], 'source'>;

/** Taken as each answer comes, so the source of a skipped script is not kept to the end of a run. */
function skippedView({ skippedScripts }: RequestAnswer): SkippedView[] {
    return skippedScripts.map(({ name, level, event, bytes }) => ({ name, level, event, bytes }));
}

/** A place that sends by itself: a message of Realtime goes over a connection (`test_connection`). */
async function sendable(context: McpContext, id: string): Promise<NodePlace> {
    const place = await findNode(context, id);

    if (place.found.workspace.kind !== 'sync') {
        throw new Error(
            `"${place.found.workspace.name}" is a workspace of Mandor Realtime: its messages go over a connection. Send them with test_connection, which takes the connection and their ids.`,
        );
    }

    return place;
}

/** A step as the agent reads it: by the id the other tools take, with the scripts it skipped. */
function stepView(place: NodePlace, step: CollectionRunStep, skipped: SkippedView[] = []) {
    return { ...step, id: nodeIdOf(place.found.workspace.id, step.id), skippedScripts: skipped };
}

/**
 * What the agent reads of an answer: the answer itself, the errors of GraphQL it carried inside a
 * 200 when it carried any, and whether it was too large to be read for them, so a pass nobody
 * checked does not hide what it says, nor that nobody looked.
 */
function answered(response: HttpResponse | null) {
    if (response === null) {
        return { response: null };
    }

    const { graphqlErrors, graphqlUninspected } = response;

    return {
        response: answerView(response),
        ...(graphqlErrors === undefined ? {} : { graphqlErrors }),
        ...(graphqlUninspected === undefined ? {} : { graphqlUninspected }),
    };
}

const SEND_INPUT = toolArguments({
    id: z.string().describe('The id of a request, as list_items gives it.'),
    environment: RUN_INPUT.shape.environment,
    variables: RUN_INPUT.shape.variables,
    saveExample: SAVE_ANSWER.optional().describe(
        'Keeps the real answer as an example of the request.',
    ),
});

async function sent(
    context: ExecuteContext,
    input: z.infer<typeof SEND_INPUT>,
    signal: AbortSignal,
) {
    const place = await sendable(context, input.id);
    const { root } = place.found.repo;

    if (await isFolder(root, place.found.workspace.id, place.path)) {
        throw new Error(`"${input.id}" is a folder: run_collection runs what it holds.`);
    }

    if (!(await fileExists(itemFile(root, place.found.workspace.id, place.path)))) {
        throw new Error(`No request has the id "${input.id}". list_items gives the ids there are.`);
    }

    const keep = await answerKeeper(context, { id: input.id, place, wanted: input.saveExample });
    const answers: RequestAnswer[] = [];
    let left: SentRequest | undefined;

    function watch(event: SendEvent): Promise<void> {
        left = wentOut(event);

        return Promise.resolve();
    }

    const run = await agentRun(
        context,
        { place, input, watch },
        (answer) => {
            answers.push(answer);
        },
        signal,
    );
    const [step] = run.steps;
    const [answer] = answers;

    if (step === undefined) {
        throw new Error(
            `"${input.id}" was not sent: ${run.unreadable[0]?.message ?? 'cancelled'}.`,
        );
    }

    const response = answer?.response ?? null;

    return {
        ...stepView(place, step, answer === undefined ? [] : skippedView(answer)),
        ...secretsHint(step),
        ...(left === undefined ? {} : { request: sentView(left) }),
        ...answered(response),
        ...(await keep(response)),
    };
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

    return {
        passed: run.passed,
        totals: run.totals,
        durationMs: run.durationMs,
        stopped: run.stopped,
        unreadable: run.unreadable.map((each) => ({ ...each, id: nodeIdOf(workspaceId, each.id) })),
        ...withheldView(run.steps.map((step, index) => stepView(place, step, skipped[index]))),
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
                description:
                    'Sends one request of Request to the url written in it and answers its status, headers, body (cut at 32 KB) and the tests of its scripts. `request` is what really left: method, url, headers and body (cut at 32 KB), every secret hidden. `secretsWithheld` names the secrets that went as `{{name}}`, and `secretsHint` says what to do. `passed` is true when an answer came and no test failed; `verified` is false when no test checked the request, and then its status, its `graphqlErrors` and its `graphqlUninspected` (a GraphQL answer too large to check for errors) are yours to judge. `contract` holds the answer to the example of its status, the whole body to its schema and the Content-Type to its own: `matches`, `differs` (each field, what was expected, what came), `undocumented` (no example of that status), `no-schema`, or `unchecked` with why; it changes neither `passed` nor `verified`. Only when there is something to tell, it also names `undocumentedFields` (came, the schema does not name them), `missingHeaders` (documented, did not come) and `sentBody` (how the body that left breaks `bodySchema`). "saveExample" keeps the answer as an example of the request: status, content type, headers but those of cookies and sessions, and the whole body with every secret hidden. `savedExample` gives its new `hash` and `contract` of the body as kept (hiding a secret can break it), or why it was not kept: no answer, not text, over 1 MB, or the request changed meanwhile.',
                inputSchema: SEND_INPUT,
                annotations: TOOL_HINTS.send,
            },
            async (input, ctx) => jsonResult(await sent(context, input, ctx.mcpReq.signal)),
        );
        server.registerTool(
            'run_collection',
            {
                title: 'Run a collection',
                description:
                    'Runs a collection, folder or request of Request in order and answers each request: status, tests, logs and why it failed (`failure`). No bodies: send_request one to read its answer. `secretsWithheld` names the secrets that went as `{{name}}`, on the run when every request lost the same ones, else on each. `passed` is true when no request erred and no test failed; `totals.unverified` counts the requests no test checked, passed or failed (one of them that passed rests on nothing but having been sent), and `strict` fails those that answer 400 or more, with errors of GraphQL or with a GraphQL answer too large to check for errors (`graphql-unread`). Each request tells `contract` as send_request does and `totals.differs` counts the ones that differ; `strict` fails those too (`contract`), tests or not.',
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
