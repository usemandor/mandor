import type { CollectionRunStep, RequestAnswer, SendEvent, SentRequest } from '@mandor/runner';
import { fileExists, isFolder, itemFile } from '@mandor/store-fs';

import { agentRun, type ExecuteContext } from './agent-run.js';
import { answerKeeper } from './answer-example.js';
import { answered } from './answer-view.js';
import type { McpContext } from './mcp-context.js';
import { findNode, nodeIdOf, type NodePlace } from './node-place.js';
import { sentRequest } from './run-view.js';
import type { SendInput } from './send-input.js';
import { sentView, wentOut } from './sent-view.js';
import { streamed, streamLimit } from './stream-limit.js';
import { readerOf, secretsHint } from './withheld-view.js';

/** A skipped script as the agent reads it: what it is, without its source. */
export type SkippedView = Omit<RequestAnswer['skippedScripts'][number], 'source'>;

/** Taken as each answer comes, so the source of a skipped script is not kept to the end of a run. */
export function skippedView({ skippedScripts }: RequestAnswer): SkippedView[] {
    return skippedScripts.map(({ name, level, event, bytes }) => ({ name, level, event, bytes }));
}

/** A place that sends by itself: a message of Realtime goes over a connection (`test_connection`). */
export async function sendable(context: McpContext, id: string): Promise<NodePlace> {
    const place = await findNode(context, id);

    if (place.found.workspace.kind !== 'sync') {
        throw new Error(
            `"${place.found.workspace.name}" is a workspace of Mandor Realtime: its messages go over a connection. Send them with test_connection, which takes the connection and their ids.`,
        );
    }

    return place;
}

/** A step as the agent reads it: by the id the other tools take, with the scripts it skipped. */
export function stepView(place: NodePlace, step: CollectionRunStep, skipped: SkippedView[] = []) {
    return { ...step, id: nodeIdOf(place.found.workspace.id, step.id), skippedScripts: skipped };
}

/** Sends a saved request as a run of one, and tells it with what really left. */
export async function sentSaved(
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

    const limit = streamLimit(input, signal);
    const run = await agentRun(
        context,
        { place, input, watch, live: limit.live },
        (answer) => {
            answers.push(answer);
        },
        limit.signal,
    ).finally(limit.end);
    const [step] = run.steps;
    const [answer] = answers;

    if (step === undefined) {
        throw new Error(
            `"${input.id}" was not sent: ${run.unreadable[0]?.message ?? 'cancelled'}.`,
        );
    }

    const response = answer?.response ?? null;

    const view = sentRequest(
        stepView(place, step, answer === undefined ? [] : skippedView(answer)),
    );

    return {
        ...streamed(view, limit.told(response)),
        ...secretsHint([step], readerOf(context)),
        ...(left === undefined ? {} : { request: sentView(left) }),
        ...answered(response),
        ...(await keep(response)),
    };
}
