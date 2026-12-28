import { errors, type Dispatcher } from 'undici';

import { CutResponseError } from './cut-response-error.js';
import { responseOf, type AnsweredRequest } from './hop-response.js';
import type { RawResponseHandler } from './response-handler.js';
import type { BodyReader } from '../body/read-body.js';
import type { ConnectionPhases } from '../timing/connection-phases.js';
import type { SyncResponse } from '../response/sync-response.js';

/** The live pieces of one dispatch: what reads the body, what read the head, what carries the timings. */
export type HopParts = {
    agent: Pick<Dispatcher, 'close'>;
    reader: Pick<BodyReader, 'finish'> | undefined;
    handler: RawResponseHandler;
    phases: ConnectionPhases;
};

export type HopOutcome = {
    response: SyncResponse;
    phases: ConnectionPhases;
};

/**
 * Ends one dispatch: reads what is left of the body, closes the dispatcher either way, and answers
 * with the response of the hop. One that failed once its head had arrived throws a
 * `CutResponseError` with what there is of the response; before that, the error alone.
 */
export async function settleHop(
    parts: HopParts,
    request: AnsweredRequest,
    error?: Error,
): Promise<HopOutcome> {
    const { agent, reader, handler, phases } = parts;

    try {
        // An interim head, a 100 or a 103, is no response: nothing of it is kept.
        const body = handler.head.status < 200 ? undefined : await reader?.finish();
        const failed = error ?? body?.failure;

        if (body === undefined) {
            throw failed ?? new Error('the response ended without a head');
        }

        const response = responseOf(handler, phases, body, request);

        if (failed !== undefined) {
            throw new CutResponseError(failed, response);
        }

        return { response, phases };
    } finally {
        await agent.close().catch(unlessDestroyed);
    }
}

/** A send cancelled before its socket was up tore its dispatcher down: nothing is left to close. */
function unlessDestroyed(error: unknown): void {
    if (!(error instanceof errors.ClientDestroyedError)) {
        throw error;
    }
}
