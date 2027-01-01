import { type RequestRan, sendLoose, type SendEvent, type SentRequest } from '@mandor/runner';

import { curlCommand, readCurl } from '../send/curl-command.js';
import { curlItem } from '../send/curl-item.js';
import { noticeText } from '../send/curl-notes.js';
import { loosePlace, type PlaceAsk, type SendPlace, workspacePlace } from '../send/send-place.js';
import { TOOL_WORDS } from '../run/unresolved-host.js';
import { executeDeps, type ExecuteContext } from './agent-run.js';
import { answered } from './answer-view.js';
import { sentRequest } from './run-view.js';
import { findWorkspace } from './served-workspace.js';
import { type StreamAsk, streamed, streamLimit, type StreamTold } from './stream-limit.js';
import { sentView, wentOut } from './sent-view.js';
import type { HintReader } from '../run/secrets-hint.js';
import { readerOf, secretsHint } from './withheld-view.js';
import { assertApp } from './workspace-app.js';

export type SendCurlInput = StreamAsk & {
    curl: string;
    workspace?: string | undefined;
    environment?: string | undefined;
    variables?: Record<string, string> | undefined;
    saveExample?: unknown;
};

function noStdin(): Promise<string> {
    return Promise.reject(new Error('An agent writes the command in "curl": there is no stdin.'));
}

/** The request of the command. A file it names is never read: an agent never picks a file. */
async function agentCurl({ curl, saveExample }: SendCurlInput) {
    if (saveExample !== undefined) {
        throw new Error(
            '"saveExample" keeps the answer of a saved request: save this one with create_request, then send it by its id.',
        );
    }

    const read = readCurl(await curlCommand([curl.trim()], noStdin));

    const output = read.output === null ? [] : [read.output];
    const paths = [...read.files.map((file) => file.path), ...output];

    if (paths.length > 0) {
        throw new Error(
            `Nothing was sent: the command names a file (${paths.join(', ')}), and you never name a file. Write its data in the command or leave it out, or ask the person to send it.`,
        );
    }

    return read;
}

async function placeOf(context: ExecuteContext, input: SendCurlInput): Promise<SendPlace> {
    const { workspace, environment } = input;
    const ask: PlaceAsk = {
        environment: environment ?? null,
        vars: [],
        env: context.allow.secretsEnv ? context.io.env : {},
        agent: input.variables,
        words: TOOL_WORDS,
        join: 'pass "workspace"',
    };

    if (workspace === undefined) {
        if (environment !== undefined) {
            throw new Error('"environment" is one of a workspace: pass "workspace" too.');
        }

        return loosePlace(ask);
    }

    const found = await findWorkspace(context, workspace);

    assertApp(found, 'request');

    return workspacePlace(found, ask);
}

/** The answer as send_request tells it, of a request that has no id: it is in no collection. */
function told(
    { step, response }: RequestRan,
    left: SentRequest | undefined,
    { reader, stream }: { reader: HintReader; stream: StreamTold | undefined },
) {
    return {
        ...streamed(sentRequest(step), stream),
        id: undefined,
        name: undefined,
        trail: undefined,
        ...secretsHint([step], reader),
        ...(left === undefined ? {} : { request: sentView(left) }),
        ...answered(response),
    };
}

/**
 * Sends a curl an agent wrote, saving nothing. Its url is written by the call, not by the repo,
 * so it gets a secret only when an environment names where it goes.
 */
export async function sentCurl(context: ExecuteContext, input: SendCurlInput, signal: AbortSignal) {
    const { request, notices } = await agentCurl(input);
    const where = await placeOf(context, input);
    let left: SentRequest | undefined;

    function watch(event: SendEvent): Promise<void> {
        left = wentOut(event);

        return Promise.resolve();
    }

    const limit = streamLimit(input, signal);
    const live = { ...limit.live, timed: request.settings.timeoutMs !== undefined };

    try {
        const { workspaceId, environmentId, variables } = where;
        const result = await sendLoose(
            executeDeps(context, where.host, () => undefined, { watch, live }),
            { ...where.place, urlByCall: true },
            { workspaceId, environmentId, variables, request: curlItem(request) },
            AbortSignal.any([context.io.signal, limit.signal]),
        );

        if (!result.ok) {
            throw new Error(result.error.message);
        }

        const stream = limit.told(result.value.response);

        return {
            ...told(result.value, left, { reader: readerOf(context), stream }),
            warnings: notices.map(noticeText),
        };
    } finally {
        limit.end();
        await where.drop();
    }
}
