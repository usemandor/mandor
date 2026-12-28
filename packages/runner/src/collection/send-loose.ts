import {
    failure,
    type RequestScriptOutput,
    type Result,
    type SendResult,
    success,
} from '@mandor/ipc';
import type { HttpResponse, SendableItem } from '@mandor/schema';
import { bodyFile } from '@mandor/store-fs';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { decodedBytes } from '../request/response-of.js';
import type { SendObserver } from '../request/send-event.js';
import { scriptPlaceOf } from '../script/script-place.js';
import { scriptVariablesHolding } from '../script/script-variables.js';
import { requestRun, type RunSendDeps } from './request-run.js';
import { looseSource } from './request-source.js';
import type { CollectionRunInput } from './run-collection.js';
import { type RequestRan, runRequest } from './run-request.js';
import { openRunScratch } from './run-scratch.js';

/** A body as it arrived, secrets and all: its bytes, or the file of one too large to hold. */
export type ArrivedBody = { bytes: Uint8Array } | { file: string };

/** One request that is in no collection, and what it resolves against. */
export type LooseSend = Pick<CollectionRunInput, 'workspaceId' | 'environmentId' | 'variables'> & {
    request: SendableItem;
    /** Handed the body while the send still holds it, before it goes. */
    onBody?: ((body: ArrivedBody) => Promise<void>) | undefined;
};

type Arrived = HttpResponse | undefined;

function arrivedIn(outcome: SendResult): Arrived {
    return outcome.ok ? outcome.value : outcome.response;
}

async function handBody(input: LooseSend, response: Arrived, root: string): Promise<void> {
    const body = response?.body;

    if (body === undefined || body === null) {
        return;
    }

    await input.onBody?.(
        'ref' in body ? { file: bodyFile(root, body.ref) } : { bytes: decodedBytes(body) },
    );
}

/**
 * Sends a request the way a run sends each of its own, without it being in any collection:
 * nothing is read from disk for it nor written. It answers the step and the response of a run,
 * every secret hidden; only `onBody` is handed the answer as it came.
 */
export async function sendLoose(
    deps: RunSendDeps,
    place: EnvironmentPlace,
    input: LooseSend,
    signal: AbortSignal,
): Promise<Result<RequestRan>> {
    const scripts = await scriptPlaceOf(place, input);
    const variables = scriptVariablesHolding(scripts, input.variables ?? {});

    if (variables === null) {
        return failure('bad-request', 'The send was handed more values than a send may hold.');
    }

    let response: Arrived;
    const afterSend: SendObserver = async (event) => {
        response = arrivedIn(event.outcome);
        await deps.afterSend?.(event);
    };

    const scratch = await openRunScratch(deps.logger);
    const told = new Map<string, RequestScriptOutput[]>();
    const parts = { signal, told, variables, bodies: scratch.root };
    const run = requestRun({ ...deps, afterSend }, place, input, parts);
    const { name } = input.request;
    const method = 'method' in input.request ? input.request.method : null;
    const target = { id: '', name, trail: [name], method };

    try {
        const ran = await runRequest(run, target, looseSource(input.request));

        await handBody(input, response, scratch.root);

        return success(ran);
    } finally {
        await scratch.drop();
    }
}
