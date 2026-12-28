import {
    type CollectionRunStep,
    memoryTokenStore,
    type RequestAnswer,
    type SendEvent,
    type SentRequest,
} from '@mandor/runner';
import { fileExists, isFolder, itemFile } from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { agentRun, type ExecuteContext, RUN_INPUT, type RunInput } from './agent-run.js';
import { answerKeeper, SAVE_ANSWER } from './answer-example.js';
import { answered } from './answer-view.js';
import { registerConnectionTestTool } from './connection-test/test-connection-tool.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { findNode, nodeIdOf, type NodePlace } from './node-place.js';
import { runProgress, type TellRun } from './run-progress.js';
import { sentCurl } from './send-curl.js';
import { sentView, wentOut } from './sent-view.js';
import { offers } from './app-tools.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { cappedRequests, sentRequest } from './run-view.js';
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

const SEND_INPUT = toolArguments({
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
});

type SendInput = z.infer<typeof SEND_INPUT>;

/** A saved request by its id, or a curl that is in no collection: one of the two. */
function sendOne(context: ExecuteContext, input: SendInput, signal: AbortSignal) {
    const { id, curl, workspace, ...rest } = input;

    if (curl !== undefined && id === undefined) {
        return sentCurl(context, { ...rest, curl, workspace }, signal);
    }

    if (id !== undefined && curl === undefined && workspace === undefined) {
        return sent(context, { ...rest, id }, signal);
    }

    throw new Error(
        'Pass "id" to send a saved request, or "curl" to send one that is not: one of the two. "workspace" goes with "curl".',
    );
}

async function sent(
    context: ExecuteContext,
    input: Omit<SendInput, 'id' | 'curl' | 'workspace'> & { id: string },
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

    const keep = await answerKeeper(context, { id: place.id, place, wanted: input.saveExample });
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
        ...sentRequest(stepView(place, step, answer === undefined ? [] : skippedView(answer))),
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

    const { requests, ...withheld } = withheldView(
        run.steps.map((step, index) => stepView(place, step, skipped[index])),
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
                description:
                    'Sends one request of Request to the url written in it, or with "curl" a url or curl command that is not saved (with `warnings` naming what of it is not followed; create_request saves it), and answers its status, headers, body (cut at 32 KB) and the tests of its scripts. A send that failed once the head had arrived (cut, timed out, cancelled, over the size) says why in `error` and still answers what came, `response.incomplete` true: it is not judged against any schema and no test of it runs. `request` is what really left: method, url, headers and body (cut at 32 KB), every secret hidden. `secretsWithheld` names the secrets that went as `{{name}}`, because the destination moved or nothing gave them a value, and `secretsHint` says what to do. `undefinedVariables` names what nothing defines and so went as written: a `{{name}}` of the url, query, headers, body or auth, and a `:name` of the path with no value. `redirects` lists each hop it followed (status, from, to and the method it went on with) and `serverMs` is the time of the exchange alone, `durationMs` counting the scripts too. `logs` is its console, up to 200 lines and 32 KB (`logsOmitted` counts the rest). `redirectNotFollowed` is where a 3xx led that is not http(s), as the sign-in of a mobile app ends: the answer is that 3xx. `passed` is true when an answer came and no test failed; `verified` is false when no test checked the request, and then its status, its `graphqlErrors` and its `graphqlUninspected` (a GraphQL answer too large to check for errors) are yours to judge. `contract` holds the answer to the example of its status, the whole body to its schema and the Content-Type to its own: `matches`, `differs` (each field, what was expected, what came), `undocumented` (no example of that status), `no-schema`, or `unchecked` with why; it changes neither `passed` nor `verified`. Only when there is something to tell, it also names `undocumentedFields` (came, the schema does not name them), `missingHeaders` (documented, did not come) and `sentBody` (how the body that left breaks `bodySchema`). "saveExample" keeps the answer as an example of the request: status, content type, headers but those of cookies and sessions, and the whole body with every secret hidden. `savedExample` gives its new `hash` and `contract` of the body as kept (hiding a secret can break it), or why it was not kept: no answer, not text, over 1 MB, or the request changed meanwhile. A file field or a binary body goes with the file the person chose in the app; with none chosen nothing is sent and the error names the field: ask the person to choose it. You never name a file.',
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
                    'Runs a collection, folder or request of Request in order and answers each request: status, tests, logs and why it failed (`failure`). No bodies: send_request one to read its answer. Each console comes with its first 50 lines (`logsOmitted` counts the rest) and past 100 requests the failed ones come first (`requestsOmitted`); `totals` counts every request, and send_request tells more of one by its id. `secretsWithheld` names the secrets that went as `{{name}}`, on the run when every request lost the same ones, else on each; `undefinedVariables` on a request names what went as written because nothing defines it. `passed` is true when no request erred and no test failed; `totals.unverified` counts the requests no test checked, passed or failed (one of them that passed rests on nothing but having been sent), and `strict` fails those that answer 400 or more, with errors of GraphQL or with a GraphQL answer too large to check for errors (`graphql-unread`). Each request tells `contract` as send_request does and `totals.differs` counts the ones that differ; `strict` fails those too (`contract`), tests or not, and also an answer not judged against its schema (`contract-unchecked`), a status with no example on a request with examples of its own and a schema in some response of it (`contract-undocumented`) and a 2xx to a body `bodySchema` refuses (`contract-sent-body`); a 4xx to that body does not fail for it.',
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
